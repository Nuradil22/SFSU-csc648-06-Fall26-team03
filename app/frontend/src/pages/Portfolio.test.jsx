import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Portfolio from "./Portfolio";

const api = vi.hoisted(() => ({
    getMyPortfolio: vi.fn(),
    getMyProjects: vi.fn(),
    getPortfolioVisibility: vi.fn(),
    setPortfolioVisibility: vi.fn(),
    deleteProject: vi.fn(),
    getToken: vi.fn(() => "tok"),
    enableSharing: vi.fn(() => Promise.resolve({ share_token: "tok123", share_url: "http://x/p/tok123" })),
    getCurrentUser: vi.fn(() => ({ id: 1, name: "Maya Chen" })),
}));

vi.mock("../lib/api", () => api);

vi.mock("../components/ModelViewer/AssetImage", () => ({
    default: ({ src, alt }) => <img src={src} alt={alt} />,
}));

const fullProfile = {
    id: 1,
    name: "Maya Chen",
    email: "maya@example.com",
    headline: "Mechanical engineering student",
    bio: "Building robots since 2019.",
    location: "San Francisco, CA",
    career_interests: ["Robotics"],
    is_public: true,
    share_url: null,
    links: [],
    education: [{
        id: 1, school_name: "San Francisco State University",
        degree: "BS", major: "Mechanical Engineering",
        start_date: null, graduation_date: "2030-05-01", gpa: null,
        coursework: [], is_expected: true,
    }],
    skills: [{ id: 1, name: "CAD Design", category: "technical", proficiency: null }],
    experiences: [], certificates: [], job_preferences: [], projects: [],
    updated_at: "2026-01-01T00:00:00Z",
};

function renderPortfolio() {
    return render(<MemoryRouter><Portfolio darkMode={false} /></MemoryRouter>);
}

describe("Portfolio profile header", () => {
    beforeEach(() => {
        api.getMyPortfolio.mockResolvedValue(fullProfile);
        api.getMyProjects.mockResolvedValue([]);
        api.getPortfolioVisibility.mockResolvedValue({ is_public: true });
    });

    it("shows a prominent owner-only Edit Profile link", async () => {
        renderPortfolio();
        const link = await screen.findByRole("link", { name: "Edit Profile" });
        expect(link).toHaveAttribute("href", "/account/setup?edit=1");
    });

    it("renders name, headline, education and skills", async () => {
        renderPortfolio();
        await screen.findByRole("link", { name: "Edit Profile" });
        expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Maya Chen");
        expect(screen.getByText("Mechanical engineering student")).toBeInTheDocument();
        expect(screen.getByText(/San Francisco State University/)).toHaveTextContent("BS, Mechanical Engineering");
        expect(screen.getByText(/Expected/)).toBeInTheDocument();
        expect(screen.getByText("CAD Design")).toBeInTheDocument();
    });

    it("copies the share link and shows accessible feedback", async () => {
        const writeText = vi.fn(() => Promise.resolve());
        Object.assign(navigator, { clipboard: { writeText } });
        renderPortfolio();
        const btn = await screen.findByRole("button", { name: "Share Portfolio" });
        await userEvent.click(btn);
        expect(writeText).toHaveBeenCalledWith(expect.stringContaining("/p/tok123"));
        expect(await screen.findByText("Link copied")).toBeInTheDocument();
    });

    it("does not publish a private portfolio without confirmation", async () => {
        api.getPortfolioVisibility.mockResolvedValue({ is_public: false });
        window.confirm = vi.fn(() => false);
        renderPortfolio();
        const btn = await screen.findByRole("button", { name: "Share Portfolio" });
        await userEvent.click(btn);
        expect(api.enableSharing).not.toHaveBeenCalled();
        expect(await screen.findByText(/stays private/)).toBeInTheDocument();
    });

    it("handles an incomplete profile without empty sections", async () => {
        api.getMyPortfolio.mockResolvedValue({ ...fullProfile, headline: null, bio: null, location: null, education: [], skills: [], career_interests: [] });
        renderPortfolio();
        await screen.findByRole("link", { name: "Edit Profile" });
        expect(screen.queryByText(/Expected/)).not.toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    });
});
