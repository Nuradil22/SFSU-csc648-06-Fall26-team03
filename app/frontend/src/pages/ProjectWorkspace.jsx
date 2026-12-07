import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";

import "./ProjectWorkspace.css";
import AssetImage from "../components/ModelViewer/AssetImage";
import ModelViewer from "../components/ModelViewer/ModelViewer";
import ModelRevisions from "../components/Projects/ModelRevisions";
import ProjectEngagement from "../components/Projects/ProjectEngagement";
import ProjectDescription from "../components/Projects/projectDescription";
import { getProject } from "../lib/api";

// Dedicated project workspace (/projects/:id). One shared implementation for
// the owner and permitted public viewers; the backend decides who can read it
// and reports is_owner for management actions.
function ProjectWorkspace({ darkMode }) {
    const { id } = useParams();
    const location = useLocation();
    const [project, setProject] = useState(null);
    const [selectedModelUrl, setSelectedModelUrl] = useState(null);
    const [selectedRevision, setSelectedRevision] = useState(null);
    const [loadedId, setLoadedId] = useState(null);
    const [error, setError] = useState("");

    // Derived, not stored: a new project id shows the loading state until its
    // fetch resolves (avoids resetting state synchronously inside the effect).
    const loading = loadedId !== id;

    useEffect(() => {
        let cancelled = false;
        getProject(id)
            .then((data) => !cancelled && setProject(data))
            .catch((err) => !cancelled && setError(err.status === 404
                ? "This project is unavailable. It may be private or may have been removed."
                : err.message))
            .finally(() => !cancelled && setLoadedId(id));
        return () => { cancelled = true; };
    }, [id]);

    if (loading) {
        return (
            <main>
                <div className="workspace-body">
                    <p className="loading-state" role="status">Loading project...</p>
                </div>
            </main>
        );
    }

    if (error || !project) {
        return (
            <main>
                <div className="workspace-body">
                    <div className="empty-state" role="alert">
                        <h1>Project unavailable</h1>
                        <p>{error || "This project could not be found."}</p>
                        <p><Link className="btn btn-primary" to="/explore">Explore projects</Link></p>
                    </div>
                </div>
            </main>
        );
    }

    const blocks = project.content_blocks?.length
        ? project.content_blocks
        : project.description
            ? [{ id: "summary", type: "paragraph", content: project.description }]
            : [];
    const modelUrl = selectedModelUrl || project.model_3d?.url || null;
    const portfolioLink = project.is_owner
        ? { to: "/portfolio", label: "Back to your portfolio" }
        : project.share_token
            ? { to: `/p/${project.share_token}`, label: `View ${project.owner_name}'s portfolio` }
            : null;

    // Contextual back control: only validated internal paths set by our own
    // navigation may override the safe Explore fallback.
    const from = location.state?.from;
    const isInternalReturn = typeof from === "string" && from.startsWith("/") && !from.startsWith("//");
    const backTarget = isInternalReturn ? from : "/explore";
    const backLabel = !isInternalReturn || from.startsWith("/explore")
        ? "Back to Explore"
        : from.startsWith("/portfolio")
            ? "Back to My Portfolio"
            : from.startsWith("/p/")
                ? "Back to Portfolio"
                : "Back";

    return (
        <main>
            <div className="banner">
                <Link className="workspace-back" to={backTarget}>← {backLabel}</Link>
                <div className="workspace-banner">
                    <p className="workspace-breadcrumb">
                        <Link to="/explore">Explore</Link>
                        {portfolioLink && <>{" / "}<Link to={portfolioLink.to}>{project.is_owner ? "Your portfolio" : `${project.owner_name}'s portfolio`}</Link></>}
                    </p>
                    <h1 className="banner-title">{project.title}</h1>
                    <div className="workspace-meta">
                        {project.owner_name && <span className="workspace-owner">by {project.owner_name}</span>}
                        {project.subject && <span className="tag">{project.subject}</span>}
                        {project.project_date && <span className="workspace-date">{project.project_date}</span>}
                        {project.technologies?.map((tech) => <span key={tech} className="tag">{tech}</span>)}
                    </div>
                </div>
            </div>

            <div className="workspace-body">
                <div className="workspace-actions">
                    {portfolioLink && (
                        <Link className="btn btn-secondary btn-small" to={portfolioLink.to}>
                            {portfolioLink.label}
                        </Link>
                    )}
                    {project.is_owner && (
                        <Link className="btn btn-primary btn-small" to={`/projects/${project.id}/edit`}>
                            Edit project
                        </Link>
                    )}
                </div>

                <div className={modelUrl ? "workspace-grid" : "workspace-grid workspace-single"}>
                    <div className="workspace-main">
                        <section className="workspace-section">
                            <h2 className="section-title">Overview</h2>
                            <ProjectDescription blocks={blocks} darkMode={darkMode} />
                            {blocks.length === 0 && <p className="engagement-hint">No description yet.</p>}
                        </section>

                        {project.images.length > 0 && (
                            <section className="workspace-section">
                                <h2 className="section-title">Gallery</h2>
                                <div className="project-gallery-track">
                                    {project.images.map((image) => (
                                        <AssetImage key={image.id || image.url} src={image.url}
                                            alt={image.label || "project image"} className="project-gallery-image"
                                            linked anchorClassName="project-gallery-image-link" />
                                    ))}
                                </div>
                            </section>
                        )}

                        {project.links.length > 0 && (
                            <section className="workspace-section">
                                <h2 className="section-title">Links</h2>
                                {project.links.map((link) => (
                                    <p key={link.id || link.url}>
                                        <a href={link.url} target="_blank" rel="noopener noreferrer" className="project-link">
                                            {link.label || link.url}
                                        </a>
                                        {link.link_type && <span className="tag">{link.link_type}</span>}
                                    </p>
                                ))}
                            </section>
                        )}

                        <section className="workspace-section">
                            <h2 className="section-title">Feedback</h2>
                            <ProjectEngagement projectId={project.id} selectedRevision={selectedRevision} />
                        </section>
                    </div>

                    {modelUrl && (
                        <aside className="workspace-side">
                            <section className="workspace-section workspace-model">
                                <h2 className="section-title">3D Model</h2>
                                <ModelViewer modelUrl={modelUrl} />
                                <ModelRevisions
                                    projectId={project.id}
                                    canEdit={project.is_owner}
                                    onSelectRevision={(url, revision) => {
                                        setSelectedModelUrl(url);
                                        setSelectedRevision(revision || null);
                                    }}
                                />
                            </section>
                        </aside>
                    )}
                </div>
            </div>
        </main>
    );
}

export default ProjectWorkspace;
