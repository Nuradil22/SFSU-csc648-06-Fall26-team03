import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ProjectWorkspace from "./ProjectWorkspace";

const { getProject } = vi.hoisted(() => ({ getProject: vi.fn() }));

vi.mock("../lib/api", () => ({
    getProject,
    getToken: () => null,
}));

vi.mock("../components/ModelViewer/ModelViewer", () => ({
    default: ({ modelUrl }) => <div data-testid="model-viewer">{modelUrl}</div>,
}));

vi.mock("../components/ModelViewer/AssetImage", () => ({
    default: ({ src, alt }) => <img src={src} alt={alt} />,
}));

vi.mock("../components/Projects/ModelRevisions", () => ({
    default: ({ projectId, canEdit, onSelectRevision }) => (
        <div data-testid="model-revisions">
            <span data-testid="revision-project-id">{projectId}</span>
            <span data-testid="revision-can-edit">{String(canEdit)}</span>
            <button type="button" onClick={() => onSelectRevision("/uploads/rev1.glb")}>Select revision</button>
        </div>
    ),
}));

vi.mock("../components/Projects/ProjectEngagement", () => ({
    default: ({ projectId }) => <div data-testid="project-engagement">engagement:{projectId}</div>,
}));

vi.mock("../components/Projects/projectDescription", () => ({
    default: ({ blocks }) => <div data-testid="project-description">{JSON.stringify(blocks)}</div>,
}));

const project = {
    id: 7,
    title: "Planetary Gearbox",
    description: "",
    content_blocks: [{ id: "b1", type: "paragraph", content: "Two-stage gearbox." }],
    project_date: "Fall 2026",
    subject: "Mechanical Engineering",
    technologies: ["CAD", "3D Printing"],
    display_order: 0,
    images: [{ id: 1, url: "/uploads/img.png", label: "Render" }],
    links: [{ id: 2, url: "https://github.com/x/gear", label: "Repo", link_type: "github" }],
    model_3d: { url: "/uploads/gear-v2.glb" },
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    owner_name: "Sam Wu",
    share_token: "tok123",
    is_owner: false,
};

function renderWorkspace(entry) {
    return render(
        <MemoryRouter initialEntries={[entry || "/projects/7"]}>
            <Routes>
                <Route path="/projects/:id" element={<ProjectWorkspace darkMode={false} />} />
            </Routes>
        </MemoryRouter>
    );
}

describe("ProjectWorkspace", () => {
    beforeEach(() => {
        getProject.mockReset();
    });

    it("loads and renders a public project workspace", async () => {
        getProject.mockResolvedValue(project);
        renderWorkspace();

        expect(screen.getByRole("status")).toHaveTextContent("Loading project");
        expect(await screen.findByRole("heading", { name: "Planetary Gearbox" })).toBeInTheDocument();
        expect(screen.getByText("by Sam Wu")).toBeInTheDocument();
        expect(screen.getByText("Mechanical Engineering")).toBeInTheDocument();
        expect(screen.getByText("Fall 2026")).toBeInTheDocument();
        expect(screen.getByText("CAD")).toBeInTheDocument();
        expect(screen.getByText("3D Printing")).toBeInTheDocument();
        expect(screen.getByTestId("model-viewer")).toHaveTextContent("/uploads/gear-v2.glb");
        expect(screen.getByTestId("revision-project-id")).toHaveTextContent("7");
        expect(screen.getByTestId("revision-can-edit")).toHaveTextContent("false");
        expect(screen.getByTestId("project-engagement")).toHaveTextContent("engagement:7");
        expect(screen.getByRole("img", { name: "Render" })).toHaveAttribute("src", "/uploads/img.png");
        expect(screen.getByRole("link", { name: "Repo" })).toHaveAttribute("href", "https://github.com/x/gear");
    });

    it("links back to the creator's public portfolio", async () => {
        getProject.mockResolvedValue(project);
        renderWorkspace();
        expect(await screen.findByRole("link", { name: "View Sam Wu's portfolio" }))
            .toHaveAttribute("href", "/p/tok123");
    });

    it("shows owner actions and own-portfolio link for the owner", async () => {
        getProject.mockResolvedValue({ ...project, is_owner: true });
        renderWorkspace();
        expect(await screen.findByRole("link", { name: "Edit project" }))
            .toHaveAttribute("href", "/projects/7/edit");
        expect(screen.getByTestId("revision-can-edit")).toHaveTextContent("true");
        expect(screen.getAllByRole("link", { name: /Your portfolio/i })[0])
            .toHaveAttribute("href", "/portfolio");
    });

    it("switches the viewer to the selected revision", async () => {
        getProject.mockResolvedValue(project);
        const user = userEvent.setup();
        renderWorkspace();
        await user.click(await screen.findByRole("button", { name: "Select revision" }));
        await waitFor(() =>
            expect(screen.getByTestId("model-viewer")).toHaveTextContent("/uploads/rev1.glb"));
    });

    it("shows a contextual back link to the explore search it came from", async () => {
        getProject.mockResolvedValue(project);
        renderWorkspace({ pathname: "/projects/7", state: { from: "/explore?search=gear&category=ME" } });
        const back = await screen.findByRole("link", { name: /Back to Explore/ });
        expect(back).toHaveAttribute("href", "/explore?search=gear&category=ME");
    });

    it("shows Back to My Portfolio when opened from the owner portfolio", async () => {
        getProject.mockResolvedValue({ ...project, is_owner: true });
        renderWorkspace({ pathname: "/projects/7", state: { from: "/portfolio" } });
        expect(await screen.findByRole("link", { name: /Back to My Portfolio/ })).toHaveAttribute("href", "/portfolio");
    });

    it("shows Back to Portfolio when opened from a shared portfolio", async () => {
        getProject.mockResolvedValue(project);
        renderWorkspace({ pathname: "/projects/7", state: { from: "/p/tok123" } });
        expect(await screen.findByRole("link", { name: /Back to Portfolio/ })).toHaveAttribute("href", "/p/tok123");
    });

    it("falls back to Explore for direct entry or external return paths", async () => {
        getProject.mockResolvedValue(project);
        renderWorkspace();
        expect(await screen.findByRole("link", { name: /Back to Explore/ })).toHaveAttribute("href", "/explore");
    });

    it("rejects external return destinations", async () => {
        getProject.mockResolvedValue(project);
        renderWorkspace({ pathname: "/projects/7", state: { from: "https://evil.example" } });
        expect(await screen.findByRole("link", { name: /Back to Explore/ })).toHaveAttribute("href", "/explore");
    });

    it("rejects unsupported internal return paths", async () => {
        getProject.mockResolvedValue(project);
        renderWorkspace({ pathname: "/projects/7", state: { from: "/account/setup" } });
        expect(await screen.findByRole("link", { name: /Back to Explore/ })).toHaveAttribute("href", "/explore");
    });

    it("renders a conventional project without a model", async () => {
        getProject.mockResolvedValue({ ...project, model_3d: null });
        renderWorkspace();
        expect(await screen.findByRole("heading", { name: "Planetary Gearbox" })).toBeInTheDocument();
        expect(screen.queryByTestId("model-viewer")).not.toBeInTheDocument();
        expect(screen.queryByTestId("model-revisions")).not.toBeInTheDocument();
    });

    it("shows a clear unavailable state for private or missing projects", async () => {
        const err = new Error("Project not found");
        err.status = 404;
        getProject.mockRejectedValue(err);
        renderWorkspace();
        expect(await screen.findByRole("alert")).toHaveTextContent(/private|unavailable/i);
        expect(screen.getByRole("link", { name: "Explore projects" })).toHaveAttribute("href", "/explore");
    });
});
