
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import "./AccountSetup.css";
import { copyPortfolioLink } from "../lib/share";
import {
    certificates as certificatesApi,
    education as educationApi,
    getMyPortfolio,
    getToken,
    jobPreferences as jobPreferencesApi,
    saveAuth,
    experience as experienceApi,
    skills as skillsApi,
    updateMyPortfolio,
} from "../lib/api";

const toText = (value) => (value === null || value === undefined ? "" : String(value));
const toNumber = (value) => (toText(value).trim() === "" ? null : Number(value));
const validYear = (year) => Number.isInteger(Number(year)) && Number(year) >= 1950 && Number(year) <= 2100;

// How each list on this page maps to the API: which portfolio field it loads
// from, how a server record becomes form fields (and back), and when a row is
// blank (blank new rows are skipped; blanked-out saved rows are deleted).
const SECTIONS = {
    skills: {
        api: skillsApi,
        portfolioKey: "skills",
        fromApi: (skill) => ({ name: skill.name }),
        toApi: (entry) => ({ name: entry.name.trim() }),
        isBlank: (entry) => !entry.name.trim(),
    },
    degrees: {
        api: educationApi,
        portfolioKey: "education",
        // Degree and major are separate fields so both round-trip intact.
        // Graduation uses year+month; the stored day's first-of-month is a
        // storage convention, never shown to the student.
        fromApi: (edu) => ({
            degree: edu.degree || "",
            major: edu.major || "",
            institution: edu.school_name,
            month: edu.graduation_date ? edu.graduation_date.slice(0, 7) : "",
            coursework: (edu.coursework || []).join(", "),
        }),
        toApi: (entry) => ({
            school_name: entry.institution.trim(),
            degree: entry.degree.trim() || null,
            major: entry.major.trim() || null,
            graduation_date: entry.month ? `${entry.month}-01` : null,
            coursework: entry.coursework.split(",").map((item) => item.trim()).filter(Boolean),
        }),
        isBlank: (entry) => !entry.degree.trim() && !entry.major.trim() && !entry.institution.trim(),
        validate: (entry) =>
            (!entry.institution.trim() && "Each degree needs an institution.") ||
            (entry.month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(entry.month) && "Graduation must be a valid year and month."),
    },
    certificates: {
        api: certificatesApi,
        portfolioKey: "certificates",
        fromApi: (cert) => ({ name: cert.name, issuer: toText(cert.issuer), year: toText(cert.issue_year) }),
        toApi: (entry) => ({ name: entry.name.trim(), issuer: entry.issuer.trim() || null, issue_year: toNumber(entry.year) }),
        isBlank: (entry) => !entry.name.trim() && !entry.issuer.trim(),
        validate: (entry) =>
            (!entry.name.trim() && "Each certificate needs a name.") ||
            (entry.year && !validYear(entry.year) && "Certificate year must be between 1950 and 2100."),
    },
    experiences: {
        api: experienceApi,
        portfolioKey: "experiences",
        // Dates use year+month like education; is_current means no end date.
        fromApi: (exp) => ({
            type: exp.experience_type || "work",
            organization: exp.organization,
            position: exp.position,
            startMonth: exp.start_date ? exp.start_date.slice(0, 7) : "",
            endMonth: exp.end_date ? exp.end_date.slice(0, 7) : "",
            current: exp.is_current,
            description: exp.description || "",
        }),
        toApi: (entry) => ({
            experience_type: entry.type || "work",
            organization: entry.organization.trim(),
            position: entry.position.trim(),
            start_date: entry.startMonth ? `${entry.startMonth}-01` : null,
            end_date: entry.current ? null : (entry.endMonth ? `${entry.endMonth}-01` : null),
            is_current: entry.current,
            description: entry.description.trim() || null,
        }),
        isBlank: (entry) => !entry.organization.trim() && !entry.position.trim(),
        validate: (entry) =>
            (!entry.organization.trim() && "Each experience needs an organization.") ||
            (!entry.position.trim() && "Each experience needs a role or position."),
    },
    jobPreferences: {
        api: jobPreferencesApi,
        portfolioKey: "job_preferences",
        fromApi: (job) => ({
            role: job.role,
            location: toText(job.location),
            employmentType: toText(job.employment_type),
            salary: toText(job.min_salary),
        }),
        toApi: (entry) => ({
            role: entry.role.trim(),
            location: entry.location.trim() || null,
            employment_type: entry.employmentType || null,
            min_salary: toNumber(entry.salary),
        }),
        isBlank: (entry) => !entry.role.trim() && !entry.location.trim() && !entry.employmentType && !toText(entry.salary).trim(),
        validate: (entry) =>
            (!entry.role.trim() && "Each job preference needs a desired role.") ||
            (toText(entry.salary).trim() && !(Number(entry.salary) >= 0 && Number(entry.salary) <= 10_000_000) &&
                "Minimum salary must be between $0 and $10,000,000."),
    },
};

// Saves one list: deletes removed rows, adds new ones, updates changed ones.
async function syncSection(section, entries, savedEntries) {
    const remaining = new Map(savedEntries.map((entry) => [entry.id, entry]));
    for (const entry of entries) {
        const old = entry.saved ? savedEntries.find((savedEntry) => savedEntry.id === entry.id) : null;
        if (section.isBlank(entry)) continue;
        if (old) remaining.delete(entry.id);
        const fields = section.toApi(entry);
        if (!old) await section.api.add(fields);
        else if (JSON.stringify(fields) !== JSON.stringify(section.toApi(old))) await section.api.update(entry.id, fields);
    }
    for (const id of remaining.keys()) {
        await section.api.remove(id);
    }
}

function AccountSetup({ darkMode }) {
    // ?edit=1 marks an intentional Edit Profile visit: keep the editor open
    // after the profile loads instead of snapping to read-only view.
    const navigate = useNavigate();
    const routeState = useLocation().state;
    const [searchParams, setSearchParams] = useSearchParams();
    const wantsEdit = searchParams.get("edit") === "1";
    // Validated return target: only the portfolio page may pull the user back.
    const returnTo = routeState?.from === "/portfolio" ? "/portfolio" : null;
    const [isEditing, setIsEditing] = useState(wantsEdit);

    // Profile photos aren't stored by the backend yet; initials are shown
    // instead of a misleading local-only preview.

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [location, setLocation] = useState("");
    const [headline, setHeadline] = useState("");
    const [bio, setBio] = useState("");
    const [careerInterests, setCareerInterests] = useState("");

    const [skills, setSkills] = useState([]);

    const [degrees, setDegrees] = useState([]);
    const [certificates, setCertificates] = useState([]);
    const [experiences, setExperiences] = useState([]);
    const [jobPreferences, setJobPreferences] = useState([]);

    const [newSkill, setNewSkill] = useState("");

    // Each list as last loaded from the server (rows have `saved: true`), used to
    // work out what to add, change, or delete on save.
    const [saved, setSaved] = useState({ skills: [], degrees: [], certificates: [], experiences: [], jobPreferences: [] });
    const [status, setStatus] = useState("");
    const [error, setError] = useState("");
    const [shareUrl, setShareUrl] = useState("");
    const isLoggedIn = Boolean(getToken());

    const applyPortfolio = useCallback((portfolio) => {
        setName(portfolio.name);
        setEmail(portfolio.email);
        setLocation(portfolio.location || "");
        setHeadline(portfolio.headline || "");
        setBio(portfolio.bio || "");
        setCareerInterests((portfolio.career_interests || []).join(", "));

        const loaded = {};
        for (const [key, section] of Object.entries(SECTIONS)) {
            loaded[key] = portfolio[section.portfolioKey].map((record) => ({ id: record.id, ...section.fromApi(record), saved: true }));
        }
        setSkills(loaded.skills);
        setDegrees(loaded.degrees);
        setCertificates(loaded.certificates);
        setExperiences(loaded.experiences);
        setJobPreferences(loaded.jobPreferences);
        setSaved(loaded);

        setShareUrl(portfolio.share_url ? `${window.location.origin}${new URL(portfolio.share_url).pathname}` : "");
        // Brand-new accounts (straight from sign-up) start in edit mode.
        const hasProfile = portfolio.location || portfolio.headline || portfolio.bio || portfolio.career_interests?.length
            || Object.values(SECTIONS).some((section) => portfolio[section.portfolioKey].length);
        setIsEditing(wantsEdit || !hasProfile);
    }, [wantsEdit]);

    const loadPortfolio = useCallback(
        () => getMyPortfolio().then(applyPortfolio).catch((err) => setError(err.message)),
        [applyPortfolio]
    );

    useEffect(() => {
        if (!isLoggedIn) return;
        getMyPortfolio().then(applyPortfolio).catch((err) => setError(err.message));
    }, [isLoggedIn, applyPortfolio]);

    async function saveProfile() {
        setError("");
        const current = { skills, degrees, certificates, experiences, jobPreferences };

        for (const [key, section] of Object.entries(SECTIONS)) {
            const problem = current[key].map((entry) => !section.isBlank(entry) && section.validate?.(entry)).find(Boolean);
            if (problem) {
                setError(problem);
                return;
            }
        }

        setStatus("Saving...");
        try {
            const interests = careerInterests.split(",").map((item) => item.trim()).filter(Boolean);
            const portfolio = await updateMyPortfolio({
                name: name.trim(),
                location: location.trim() || null,
                headline: headline.trim() || null,
                bio: bio.trim() || null,
                career_interests: interests,
            });
            saveAuth({ access_token: getToken(), user: { ...JSON.parse(localStorage.getItem("user") || "{}"), name: portfolio.name } });

            for (const [key, section] of Object.entries(SECTIONS)) {
                await syncSection(section, current[key], saved[key]);
            }

            await loadPortfolio();
            setStatus("Profile saved.");
            // Completed the intent: portfolio visits return to the portfolio;
            // account visits return to read-only view without the edit flag.
            if (returnTo) {
                navigate(returnTo);
            } else {
                setIsEditing(false);
                if (wantsEdit) setSearchParams({}, { replace: true });
            }
        } catch (err) {
            setStatus("");
            setError(err.message);
            // Some rows may have saved before the error; reload so the next save
            // doesn't add them twice. Keep the form open with the error showing.
            await getMyPortfolio().then((portfolio) => { applyPortfolio(portfolio); setIsEditing(true); }).catch(() => {});
        }
    }

    function enterEditMode() {
        // Defer one tick: swapping this button for the Save submit button
        // mid-click lets the browser activate the new button under the cursor,
        // which fires a stray submit that immediately saves and exits edit mode.
        setTimeout(() => setIsEditing(true), 0);
    }

    async function shareProfile() {
        setError("");
        try {
            const url = await copyPortfolioLink();
            if (!url) {
                setStatus("Sharing not enabled — your portfolio stays private.");
                return;
            }
            setShareUrl(url);
            setStatus("Link copied — share it with recruiters, employers and your network.");
        } catch (err) {
            setError(err.message);
        }
    }

    function addEntry(setter, newEntry) {
        setter((currentEntries) => [
            ...currentEntries,
            {
                id: crypto.randomUUID(),
                ...newEntry,
            },
        ]);
    }

    function updateEntry(setter, id, field, value) {
        setter((currentEntries) =>
            currentEntries.map((entry) =>
                entry.id === id
                    ? { ...entry, [field]: value }
                    : entry
            )
        );
    }

    function removeEntry(setter, id) {
        setter((currentEntries) =>
            currentEntries.filter((entry) => entry.id !== id)
        );
    }


    if (!isLoggedIn) {
        return (
            <main>
                <p className="box account-setup-form"><Link to="/login">Log in</Link> to set up your profile.</p>
            </main>
        );
    }

    return (
        <main>
            <div className="banner">
                <h1 className="banner-title">Account Setup</h1>
                <p>Your public profile, education, skills and career preferences</p>
            </div>
            <form
                className="box account-setup-form"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (isEditing) saveProfile();
                }}
            >
                <div className="account-form-header">
                    <div className="account-header-fields">
                        <div className="account-form-field account-header-field">
                            <label className="header-label" htmlFor="user-name">
                                Name
                            </label>
                            {isEditing ? (
                                <input id="user-name" className="header-input" name="name" type="text" placeholder="Enter name" value={name} onChange={(event) => setName(event.target.value)} required />
                            ) : (
                                <p className="header-value">{name || "No name provided"}</p>
                            )}
                        </div>

                        <div className="account-form-field account-header-field">
                            <label className="header-label" htmlFor="user-email">
                                Email
                            </label>
                            {isEditing ? (
                                <input id="user-email" className="header-input" name="email" type="email" placeholder="e.g. username@mail.com" value={email} readOnly title="Your login email can't be changed here" />
                            ) : (
                                <p className="header-value">{email || "No email provided"}</p>
                            )}
                        </div>

                        <div className="account-form-field account-header-field">
                            <label className="header-label" htmlFor="user-location">
                                Location
                            </label>
                            {isEditing ? (
                                <input id="user-location" className="header-input" name="location" type="text" placeholder="e.g. San Francisco, CA" value={location} onChange={(event) => setLocation(event.target.value)} />
                            ) : (
                                <p className="header-value">{location || "No location provided"}</p>
                            )}
                        </div>

                        <div className="account-form-field account-header-field">
                            <label className="header-label" htmlFor="user-headline">
                                Headline
                            </label>
                            {isEditing ? (
                                <input id="user-headline" className="header-input" name="headline" type="text" placeholder="e.g. Mechanical engineering student" value={headline} onChange={(event) => setHeadline(event.target.value)} />
                            ) : (
                                <p className="header-value">{headline || "No headline provided"}</p>
                            )}
                        </div>

                        <div className="account-form-field account-header-field">
                            <label className="header-label" htmlFor="user-interests">
                                Career interests
                            </label>
                            {isEditing ? (
                                <>
                                    <input id="user-interests" className="header-input" name="career_interests" type="text" placeholder="e.g. Robotics, Aerospace, or leave as Undecided" value={careerInterests} onChange={(event) => setCareerInterests(event.target.value)} />
                                    <p className="field-hint">Comma-separated. "Undecided" is a valid answer.</p>
                                </>
                            ) : (
                                <p className="header-value">{careerInterests || "No career interests provided"}</p>
                            )}
                        </div>
                    </div>

                    <div className="account-form-field account-bio-field">
                        <label className="header-label" htmlFor="user-bio">
                            About you <span className="field-optional">(optional)</span>
                        </label>
                        {isEditing ? (
                            <textarea id="user-bio" className="header-input" name="bio" rows={3} placeholder="A short introduction shown on your public portfolio." value={bio} onChange={(event) => setBio(event.target.value)} />
                        ) : (
                            <p className="header-value">{bio || "No bio provided"}</p>
                        )}
                    </div>


                    <div className="pfp-holder">
                        <div className="profile-pic profile-initials" aria-hidden="true">
                            {(name || "?").trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}
                        </div>
                    </div>

                    <div className="header-btns">
                        {isEditing ? (
                            <>
                                <button type="submit" className="header-btn">
                                    Save Profile
                                </button>

                                <button type="button" className="header-btn" onClick={() => { setStatus(""); setError(""); loadPortfolio(); }}>
                                    Discard Changes
                                </button>

                                <button type="button" className="header-btn" onClick={() => {
                                    if (returnTo) {
                                        navigate(returnTo);
                                    } else {
                                        setIsEditing(false);
                                        if (wantsEdit) setSearchParams({}, { replace: true });
                                    }
                                }}>
                                    Cancel
                                </button>
                            </>
                        ) : (
                            <>
                                <button type="button" className="header-btn" onClick={enterEditMode}>
                                    Edit Profile
                                </button>

                                <button type="button" className="header-btn" onClick={shareProfile}>
                                    Share Profile
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {(status || error || shareUrl) && (
                    <div className="account-status" role="status">
                        {status && <p className="alert alert-success">{status}</p>}
                        {error && <p className="alert alert-error" role="alert">{error}</p>}
                                                {shareUrl && (
                            <div className="share-section">
                                <h3 className="share-title">Share your portfolio</h3>
                                <p className="share-hint">Showcase your work to recruiters, employers and your network.</p>
                                <div className="share-actions">
                                    <button type="button" className="btn btn-secondary btn-small" onClick={shareProfile}>
                                        Copy portfolio link
                                    </button>
                                    <Link className="btn btn-secondary btn-small" to={new URL(shareUrl).pathname}>
                                        View public portfolio
                                    </Link>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <div className="form-body">

                    <div className="user-details">

                        <section className="account-section">
                            <h2>Education & Degrees</h2>

                            {degrees.map((degree) => (
                                <div className="entry-card" key={degree.id}>
                                    <label>
                                        Institution
                                        {isEditing ? (
                                            <input type="text" value={degree.institution} placeholder="e.g. Example University" onChange={(event) => updateEntry(setDegrees, degree.id, "institution", event.target.value)} />
                                        ) : (
                                            <p className="entry-value">{degree.institution || "Institution not provided"}</p>
                                        )}
                                    </label>

                                    <label>
                                        Degree
                                        {isEditing ? (
                                            <input type="text" value={degree.degree} placeholder="e.g. B.S." onChange={(event) => updateEntry(setDegrees, degree.id, "degree", event.target.value)} />
                                        ) : (
                                            <p className="entry-value">{degree.degree || "Degree not provided"}</p>
                                        )}
                                    </label>

                                    <label>
                                        Major / field of study
                                        {isEditing ? (
                                            <input type="text" value={degree.major} placeholder="e.g. Computer Science" onChange={(event) => updateEntry(setDegrees, degree.id, "major", event.target.value)} />
                                        ) : (
                                            <p className="entry-value">{degree.major || "Major not provided"}</p>
                                        )}
                                    </label>

                                    <label>
                                        Expected graduation
                                        {isEditing ? (
                                            <input type="month" value={degree.month} onChange={(event) => updateEntry(setDegrees, degree.id, "month", event.target.value)} />
                                        ) : (
                                            <p className="entry-value">{degree.month || "Graduation not provided"}</p>
                                        )}
                                    </label>

                                    <label>
                                        Relevant coursework <span className="field-optional">(optional)</span>
                                        {isEditing ? (
                                            <>
                                                <input type="text" value={degree.coursework} placeholder="e.g. CSC 648, Thermodynamics" onChange={(event) => updateEntry(setDegrees, degree.id, "coursework", event.target.value)} />
                                                <p className="field-hint">Comma-separated; included in your AI guidance context.</p>
                                            </>
                                        ) : (
                                            <p className="entry-value">{degree.coursework || "No coursework provided"}</p>
                                        )}
                                    </label>

                                    {isEditing && (
                                        <button type="button" onClick={() => removeEntry(setDegrees, degree.id)}>
                                            Remove degree
                                        </button>
                                    )}
                                </div>
                            ))}

                            {!isEditing && degrees.length === 0 && (
                                <p className="entry-value">No degrees added yet.</p>
                            )}

                            {isEditing && (
                                <button type="button" onClick={() => addEntry(setDegrees, { degree: "", major: "", institution: "", month: "", coursework: "" })}>
                                    + Add degree
                                </button>
                            )}
                        </section>

                        <section className="account-section">
                            <h2>Certificates</h2>

                            {certificates.map((certificate) => (
                                <div className="entry-card" key={certificate.id}>
                                    <label>
                                        Certificate name
                                        {isEditing ? (
                                            <input type="text" value={certificate.name} placeholder="e.g. AWS Cloud Practitioner" onChange={(event) => updateEntry(setCertificates, certificate.id, "name", event.target.value)} />
                                        ) : (
                                            <p className="entry-value">{certificate.name || "Certificate name not provided"}</p>
                                        )}
                                    </label>

                                    <label>
                                        Issuing organization
                                        {isEditing ? (
                                            <input type="text" value={certificate.issuer} placeholder="e.g. Amazon Web Services" onChange={(event) => updateEntry(setCertificates, certificate.id, "issuer", event.target.value)} />
                                        ) : (
                                            <p className="entry-value">{certificate.issuer || "Issuing organization not provided"}</p>
                                        )}
                                    </label>

                                    <label>
                                        Year earned
                                        {isEditing ? (
                                            <input type="number" value={certificate.year} placeholder="e.g. 2025" onChange={(event) => updateEntry(setCertificates, certificate.id, "year", event.target.value)} />
                                        ) : (
                                            <p className="entry-value">{certificate.year || "Year not provided"}</p>
                                        )}
                                    </label>

                                    {isEditing && (
                                        <button type="button" onClick={() => removeEntry(setCertificates, certificate.id)}>
                                            Remove certificate
                                        </button>
                                    )}
                                </div>
                            ))}

                            {!isEditing && certificates.length === 0 && (
                                <p className="entry-value">No certificates added yet.</p>
                            )}

                            {isEditing && (
                                <button type="button" onClick={() => addEntry(setCertificates, { name: "", issuer: "", year: "" })}>
                                    + Add certificate
                                </button>
                            )}
                        </section>

                        <section className="account-section">
                            <h2>Skills</h2>

                            <div className="entry-card">
                                {skills.map((skill) => (
                                    <div className="skill-item" key={skill.id}>
                                        {isEditing ? (
                                            <>
                                                <input type="text" value={skill.name} aria-label="Skill name" onChange={(event) => updateEntry(setSkills, skill.id, "name", event.target.value)} />

                                                <button type="button" onClick={() => removeEntry(setSkills, skill.id)} aria-label={`Remove ${skill.name}`}>
                                                    Remove
                                                </button>
                                            </>
                                        ) : (
                                            <span>{skill.name}</span>
                                        )}
                                    </div>
                                ))}
                            </div>

                            {isEditing && (
                                <div className="add-skill-form">
                                    <input type="text" value={newSkill} onChange={(event) => setNewSkill(event.target.value)} placeholder="Enter a skill" aria-label="New skill" />

                                    <button type="button" onClick={() => {
                                        const name = newSkill.trim();

                                        if (!name) return;

                                        addEntry(setSkills, { name });
                                        setNewSkill("");
                                    }}>
                                        Add skill
                                    </button>
                                </div>
                            )}

                            {!isEditing && skills.length === 0 && (
                                <p className="entry-value">No skills added yet.</p>
                            )}
                        </section>

                        <section className="account-section">
                            <h2>Experience <span className="field-optional">(optional)</span></h2>
                            {!isEditing && experiences.length === 0 && (
                                <p className="entry-value">No experience added yet — that's fine, you can add it any time.</p>
                            )}

                            {experiences.map((exp) => (
                                <div className="entry-card" key={exp.id}>
                                    <label>
                                        Organization
                                        {isEditing ? (
                                            <input type="text" value={exp.organization} placeholder="e.g. Robotics Club" onChange={(event) => updateEntry(setExperiences, exp.id, "organization", event.target.value)} />
                                        ) : (
                                            <p className="entry-value">{exp.organization || "Organization not provided"}</p>
                                        )}
                                    </label>

                                    <label>
                                        Role or position
                                        {isEditing ? (
                                            <input type="text" value={exp.position} placeholder="e.g. Workshop Lead" onChange={(event) => updateEntry(setExperiences, exp.id, "position", event.target.value)} />
                                        ) : (
                                            <p className="entry-value">{exp.position || "Role not provided"}</p>
                                        )}
                                    </label>

                                    <label>
                                        Type
                                        {isEditing ? (
                                            <select value={exp.type} onChange={(event) => updateEntry(setExperiences, exp.id, "type", event.target.value)}>
                                                <option value="work">Work</option>
                                                <option value="internship">Internship</option>
                                                <option value="volunteer">Volunteer</option>
                                                <option value="academic">Academic</option>
                                                <option value="research">Research</option>
                                                <option value="other">Other</option>
                                            </select>
                                        ) : (
                                            <p className="entry-value">{exp.type}</p>
                                        )}
                                    </label>

                                    <label>
                                        Started
                                        {isEditing ? (
                                            <input type="month" value={exp.startMonth} onChange={(event) => updateEntry(setExperiences, exp.id, "startMonth", event.target.value)} />
                                        ) : (
                                            <p className="entry-value">{exp.startMonth || "Not provided"}</p>
                                        )}
                                    </label>

                                    <label>
                                        Ended
                                        {isEditing ? (
                                            <>
                                                <input type="month" value={exp.endMonth} disabled={exp.current} onChange={(event) => updateEntry(setExperiences, exp.id, "endMonth", event.target.value)} />
                                                <span className="entry-current">
                                                    <input type="checkbox" checked={exp.current} aria-label="This is ongoing" onChange={(event) => updateEntry(setExperiences, exp.id, "current", event.target.checked)} />
                                                    {" "}This is ongoing
                                                </span>
                                            </>
                                        ) : (
                                            <p className="entry-value">{exp.current ? "Ongoing" : exp.endMonth || "Not provided"}</p>
                                        )}
                                    </label>

                                    <label>
                                        Description <span className="field-optional">(optional)</span>
                                        {isEditing ? (
                                            <textarea rows={2} value={exp.description} placeholder="What you did or learned." onChange={(event) => updateEntry(setExperiences, exp.id, "description", event.target.value)} />
                                        ) : (
                                            <p className="entry-value">{exp.description || "No description provided"}</p>
                                        )}
                                    </label>

                                    {isEditing && (
                                        <button type="button" onClick={() => removeEntry(setExperiences, exp.id)}>
                                            Remove experience
                                        </button>
                                    )}
                                </div>
                            ))}

                            {isEditing && (
                                <button type="button" onClick={() => addEntry(setExperiences, { type: "work", organization: "", position: "", startMonth: "", endMonth: "", current: false, description: "" })}>
                                    + Add experience
                                </button>
                            )}
                        </section>

                        <section className="account-section">
                            <h2>Job Preferences <span className="field-optional">(optional)</span></h2>

                            {jobPreferences.map((job) => (
                                <div className="entry-card" key={job.id}>
                                    <label>
                                        Desired role
                                        {isEditing ? (
                                            <input type="text" value={job.role} placeholder="e.g. Frontend Developer" onChange={(event) => updateEntry(setJobPreferences, job.id, "role", event.target.value)} />
                                        ) : (
                                            <p className="entry-value">{job.role || "Role not provided"}</p>
                                        )}
                                    </label>

                                    <label>
                                        Preferred location
                                        {isEditing ? (
                                            <input type="text" value={job.location} placeholder="e.g. San Francisco or Remote" onChange={(event) => updateEntry(setJobPreferences, job.id, "location", event.target.value)} />
                                        ) : (
                                            <p className="entry-value">{job.location || "Location not provided"}</p>
                                        )}
                                    </label>

                                    <label>
                                        Employment type
                                        {isEditing ? (
                                            <select value={job.employmentType} onChange={(event) => updateEntry(setJobPreferences, job.id, "employmentType", event.target.value)}>
                                                <option value="">Select type</option>
                                                <option value="Full-time">Full-time</option>
                                                <option value="Part-time">Part-time</option>
                                                <option value="Internship">Internship</option>
                                                <option value="Contract">Contract</option>
                                                <option value="Temporary">Temporary</option>
                                            </select>
                                        ) : (
                                            <p className="entry-value">{job.employmentType || "Employment type not provided"}</p>
                                        )}
                                    </label>

                                    <label>
                                        Minimum desired annual salary ($)
                                        {isEditing ? (
                                            <input type="number" min="0" value={job.salary} placeholder="e.g. 70000" onChange={(event) => updateEntry(setJobPreferences, job.id, "salary", event.target.value)} />
                                        ) : (
                                            <p className="entry-value">{job.salary ? `$${Number(job.salary).toLocaleString()}` : "Salary not provided"}</p>
                                        )}
                                    </label>

                                    {isEditing && (
                                        <button type="button" onClick={() => removeEntry(setJobPreferences, job.id)}>
                                            Remove preference
                                        </button>
                                    )}
                                </div>
                            ))}

                            {!isEditing && jobPreferences.length === 0 && (
                                <p className="entry-value">No job preferences added yet.</p>
                            )}

                            {isEditing && (
                                <button type="button" onClick={() => addEntry(setJobPreferences, { role: "", location: "", employmentType: "", salary: "" })}>
                                    + Add job preference
                                </button>
                            )}
                        </section>

                    </div>

                    <div className="user-work" />
                </div>
            </form>
        </main>
    );
}

export default AccountSetup;
