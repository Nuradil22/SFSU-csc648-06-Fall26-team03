import { useState } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import './project.css';
import ProjectDescription from "./projectDescription";
import ModelViewer from "../ModelViewer/ModelViewer";
import ModelRevisions from "./ModelRevisions";
import ProjectEngagement from "./ProjectEngagement";
import AssetImage from '../ModelViewer/AssetImage';

function Project({name, date, type, description, images = [], links = [], model, owner, darkMode, children, projectId, canEdit = false, technologies = []}) {

    // this will be used to track if each project box is collapsed or expanded
    const [expanded, setExpanded] = useState(false);
    // The revision the viewer is currently showing (defaults to the current model)
    const [selectedModelUrl, setSelectedModelUrl] = useState(null);
    const inRouter = useInRouterContext();
    const workspaceHref = projectId ? `/projects/${projectId}` : null;

    return (

        <article className={`box project-box project-card ${expanded ? "expanded" : ""}`}>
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
            <div className="project-card-head">
                <button className="project-header" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
                    <div className="project-metadata">
                        <h3>{date}</h3>
                        <h2>{name}</h2>
                        <h3>{type}</h3>
                        {owner && <p className="project-owner">by {owner}</p>}
                        {technologies.length > 0 && (
                            <div className="project-tags">
                                {technologies.map((tech) => <span key={tech} className="tag">{tech}</span>)}
                            </div>
                        )}
                    </div>
                    <span>{expanded ? "-" : "+"}</span>
                </button>
                {workspaceHref && (inRouter
                    ? <Link className="project-open-link" to={workspaceHref}>Open project</Link>
                    : <a className="project-open-link" href={workspaceHref}>Open project</a>)}
            </div>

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
