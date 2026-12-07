import { Link } from 'react-router-dom';
import TeamMember from "../components/TeamMember/TeamMember";
import team from '../data/team';
import { getToken } from '../lib/api';
import './About.css';

const FEATURES = [
    {
        title: 'Showcase real projects',
        body: 'Publish rich project pages with images, links, and interactive 3D models — not just a résumé bullet.',
    },
    {
        title: 'Iterate with revisions',
        body: 'Upload new versions of your models and keep the full history. Viewers can browse earlier revisions and export CAD-ready STL files.',
    },
    {
        title: 'Plan your path',
        body: 'Turn your portfolio into an actionable career roadmap with guided milestones, vetted resources, and progress tracking.',
    },
];

function About() {
    const isLoggedIn = Boolean(getToken());
    const primaryCta = isLoggedIn
        ? { to: '/portfolio', label: 'Open your portfolio' }
        : { to: '/login', label: 'Create your portfolio' };

    return (
        <main className="landing">
            <section className="hero">
                <div className="hero-inner">
                    <p className="hero-eyebrow">Projectory</p>
                    <h1 className="hero-title">
                        Your projects deserve more than a résumé line.
                    </h1>
                    <p className="hero-subtitle">
                        Build a portfolio that shows what you actually made — interactive 3D models,
                        project revisions, and a career roadmap that turns coursework into a plan.
                    </p>
                    <div className="hero-actions">
                        <Link className="btn btn-primary btn-large" to={primaryCta.to}>
                            {primaryCta.label}
                        </Link>
                        <Link className="btn btn-secondary btn-large" to="/explore">
                            Explore student work
                        </Link>
                    </div>
                </div>
            </section>

            <section className="features" aria-label="What Projectory does">
                {FEATURES.map(({ title, body }) => (
                    <article key={title} className="card feature-card">
                        <h2 className="feature-title">{title}</h2>
                        <p className="feature-body">{body}</p>
                    </article>
                ))}
            </section>

            <section className="landing-section" aria-labelledby="team-heading">
                <div className="landing-section-head">
                    <h2 id="team-heading">Built by students, for students</h2>
                    <p>
                        Projectory is a senior capstone project from a team of computer science
                        students at San Francisco State University. We built the tool we wanted
                        for our own college-to-career transition.
                    </p>
                </div>
                <div className="team">
                    {team.map(member => (
                        <TeamMember
                            key={member.name}
                            photo={member.photo}
                            name={member.name}
                            role={member.role}
                            bio={member.bio}
                            github={member.github}
                        />
                    ))}
                </div>
            </section>
        </main>
    );
}

export default About;
