import { useState } from "react";
import { Link, useInRouterContext, useLocation } from "react-router-dom";
import './project.css';
import ProjectDescription from "./projectDescription";
import ModelViewer from "../ModelViewer/ModelViewer";
import ModelRevisions from "./ModelRevisions";
import ProjectEngagement from "./ProjectEngagement";
import AssetImage from '../ModelViewer/AssetImage';

// Card-wide navigation link. Captures the current internal path as validated
// return context for the workspace back control.
function CardLink({ workspaceHref, name, children }) {
    const location = useLocation();
    const fromPath = `${location.pathname}${location.search}`;
    return (
        <Link className="project-card-link" to={workspaceHref}
            state={{ from: fromPath }} aria-label={`Open project: ${name}`}>
            {children}
        </Link>
    );
}

function Project({name, date, type, description, images = [], links = [], model, owner, darkMode, children, projectId, canEdit = false, technologies = []}) {

    // this will be used to track if each project box is collapsed or expanded
    const [expanded, setExpanded] = useState(false);
    // The revision the viewer is currently showing (defaults to the current model)
    const [selectedModelUrl, setSelectedModelUrl] = useState(null);
    const inRouter = useInRouterContext();
    const workspaceHref = projectId ? `/projects/${projectId}` : null;
    // First text block, shown clamped under the card metadata.
    const snippet = (description || []).find((block) => block?.content)?.content || "";
    const meta = [type, owner && `by ${owner}`, date].filter(Boolean).join(" · ");

    const cover = (
        <div className="project-cover">
            {images[0] ? (
                <AssetImage src={images[0].src} alt={`${name} preview`}
                    className="project-card-thumb" />
            ) : (
                <div className="project-cover-fallback" aria-hidden="true">
                    <span className="project-cover-initial">{(type || name || "?")[0].toUpperCase()}</span>
                </div>
            )}
            {model && <span className="project-3d-badge" title="Includes an interactive 3D model">3D</span>}
        </div>
    );

    const body = (
        <div className="project-card-body">
            <h2 className="project-title">{name}</h2>
            {meta && <p className="project-meta">{meta}</p>}
            {snippet && <p className="project-snippet">{snippet}</p>}
            {technologies.length > 0 && (
                <div className="project-tags">
                    {technologies.map((tech) => <span key={tech} className="tag">{tech}</span>)}
                </div>
            )}
        </div>
    );

    return (

        <article className={`box project-box project-card ${expanded ? "expanded" : ""}`}>
            {workspaceHref ? (
                inRouter ? (
                    <CardLink workspaceHref={workspaceHref} name={name}>
                        {cover}
                        {body}
                    </CardLink>
                ) : (
                    <a className="project-card-link" href={workspaceHref} aria-label={`Open project: ${name}`}>
                        {cover}
                        {body}
                    </a>
                )
            ) : (
                <>
                    {cover}
                    {body}
                </>
            )}

            <button type="button" className="project-details-toggle"
                onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
                {expanded ? "Hide details" : "Details"}
            </button>


            {expanded && (
                <div className="project-details">

                    <section className="project-overview">
                        <h3>Project Overview</h3>
                        <ProjectDescription blocks={description} darkMode={darkMode}/>
                    </section>

                    {images.length > 0 && (
                    <section className="project-gallery">
                        <h3>Project Gallery</h3>

                        {/* This will allow all horizontally displayed images to be scrolled through (they will overflow width) */}
                        <div className="project-gallery-track">
                            {images.map((image, index) => (
                                // gracefully handle not being able to find an image
                                <AssetImage key={image.src || index} src={image.src} alt={image.alt || "project image"}
                                    className="project-gallery-image" linked anchorClassName="project-gallery-image-link" />
                            ))}
                        </div>
                    </section>
                    )}

                    {/* Optional interactive 3D model, shown only when the project has one */}
                    {model && (
                    <section className="project-model">
                        <h3>3D Model</h3>
                        <ModelViewer modelUrl={selectedModelUrl || model} />
                        {projectId && (
                            <ModelRevisions
                                projectId={projectId}
                                canEdit={canEdit}
                                onSelectRevision={setSelectedModelUrl}
                            />
                        )}
                    </section>
                    )}

                    {/* List all external links associated with a project */}
                    {links.length > 0 && (
                    <section>
                        <h3>Project Links</h3>
                        {links.map((link, index) => (
                            <p key={link.url || index}><a href={link.url} target="_blank" rel="noopener noreferrer" className="project-link">{link.label}</a></p>
                        ))}
                    </section>
                    )}

                    {children && <div className="project-actions">{children}</div>}

                    {/* Likes and comments (M4): visible to anyone who can see
                        the project; interactions require login */}
                    {projectId && <ProjectEngagement projectId={projectId} />}

                </div>
            )}
        </article>

    );
}

export default Project;
