import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AccountSetup from "./AccountSetup";

const { getMyPortfolio, updateMyPortfolio, educationAdd, educationUpdate, enableSharing } = vi.hoisted(() => ({
    getMyPortfolio: vi.fn(),
    updateMyPortfolio: vi.fn(),
    educationAdd: vi.fn(),
    educationUpdate: vi.fn(),
    enableSharing: vi.fn(),
}));

vi.mock("../lib/api", () => ({
    getMyPortfolio,
    updateMyPortfolio,
    enableSharing,
    getToken: () => "token",
    saveAuth: vi.fn(),
    education: { add: educationAdd, update: educationUpdate, remove: vi.fn() },
    experience: { add: vi.fn(), update: vi.fn(), remove: vi.fn() },
    skills: { add: vi.fn(), update: vi.fn(), remove: vi.fn() },
    certificates: { add: vi.fn(), update: vi.fn(), remove: vi.fn() },
    jobPreferences: { add: vi.fn(), update: vi.fn(), remove: vi.fn() },
}));

const portfolio = {
    id: 1,
    name: "Maya Chen",
    email: "maya@example.com",
    location: "San Francisco",
    headline: "Mechanical engineering student",
    bio: "Building things.",
    career_interests: ["Robotics"],
    is_public: false,
    share_url: null,
    links: [],
    skills: [],
    experiences: [],
    certificates: [],
    job_preferences: [],
    projects: [],
    updated_at: "2026-01-01T00:00:00Z",
    education: [
        {
            id: 7,
            school_name: "SFSU",
            degree: "B.S.",
            major: "Mechanical Engineering",
            graduation_date: "2027-05-01",
            coursework: ["Thermodynamics"],
            start_date: null,
            gpa: null,
            is_expected: true,
        },
    ],
};

function renderPage(entry = "/account/setup") {
    return render(
        <MemoryRouter initialEntries={[entry]}>
            <Routes>
                <Route path="/account/setup" element={<AccountSetup />} />
                <Route path="/portfolio" element={<div data-testid="portfolio-page">portfolio</div>} />
            </Routes>
        </MemoryRouter>
    );
}

describe("AccountSetup profile and education integrity", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getMyPortfolio.mockResolvedValue(portfolio);
        updateMyPortfolio.mockResolvedValue(portfolio);
    });

    it("keeps the editor open for a completed profile when edit=1 is requested", async () => {
        renderPage("/account/setup?edit=1");
        // The editor must stay mounted after the async profile load resolves —
        // the reported defect flipped to read-only view a moment after opening.
        await waitFor(() => expect(getMyPortfolio).toHaveBeenCalled());
        await waitFor(() => expect(screen.queryByRole("button", { name: "Edit Profile" })).not.toBeInTheDocument());
        expect(screen.getByRole("button", { name: /Save/ })).toBeInTheDocument();
    });

    it("returns to the portfolio after a successful save when opened from it", async () => {
        renderPage({ pathname: "/account/setup", search: "?edit=1", state: { from: "/portfolio" } });
        await waitFor(() => expect(getMyPortfolio).toHaveBeenCalled());
        await userEvent.click(await screen.findByRole("button", { name: /Save Profile/ }));
        expect(await screen.findByTestId("portfolio-page")).toBeInTheDocument();
    });

    it("returns to read-only view and clears the edit flag after saving from Account", async () => {
        renderPage("/account/setup?edit=1");
        await waitFor(() => expect(getMyPortfolio).toHaveBeenCalled());
        await userEvent.click(await screen.findByRole("button", { name: /Save Profile/ }));
        expect(await screen.findByRole("button", { name: "Edit Profile" })).toBeInTheDocument();
    });

    it("Cancel from a portfolio visit returns to the portfolio without saving", async () => {
        renderPage({ pathname: "/account/setup", search: "?edit=1", state: { from: "/portfolio" } });
        await waitFor(() => expect(getMyPortfolio).toHaveBeenCalled());
        await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
        expect(await screen.findByTestId("portfolio-page")).toBeInTheDocument();
        expect(updateMyPortfolio).not.toHaveBeenCalled();
    });

    it("stays in the editor with error feedback when saving fails", async () => {
        updateMyPortfolio.mockRejectedValueOnce(new Error("save failed"));
        renderPage("/account/setup?edit=1");
        await waitFor(() => expect(getMyPortfolio).toHaveBeenCalled());
        await userEvent.click(await screen.findByRole("button", { name: /Save Profile/ }));
        expect(await screen.findByRole("alert")).toHaveTextContent("save failed");
        expect(screen.getByRole("button", { name: /Save Profile/ })).toBeInTheDocument();
    });

    it("enters edit mode from the in-page Edit Profile action", async () => {
        renderPage();
        await userEvent.click(await screen.findByRole("button", { name: "Edit Profile" }));
        // The swap is deferred a tick so the click can't activate the newly
        // rendered submit button under the cursor.
        expect(await screen.findByRole("button", { name: /Save Profile/ })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    });

    it("shows read-only view for a completed profile without the edit flag", async () => {
        renderPage();
        expect(await screen.findByRole("button", { name: "Edit Profile" })).toBeInTheDocument();
    });

    it("shows degree and major as separate values, not flattened", async () => {
        renderPage();
        await waitFor(() => screen.getByRole("button", { name: "Edit Profile" }));
        expect(screen.getByText("B.S.")).toBeInTheDocument();
        expect(screen.getByText("Mechanical Engineering")).toBeInTheDocument();
        expect(screen.getByText("2027-05")).toBeInTheDocument();
        expect(screen.getByText("Mechanical engineering student")).toBeInTheDocument();
        expect(screen.getByText("Robotics")).toBeInTheDocument();
    });

    it("round-trips major and graduation month on update instead of nulling them", async () => {
        const user = userEvent.setup();
        renderPage();
        await waitFor(() => screen.getByRole("button", { name: "Edit Profile" }));
        await user.click(screen.getByRole("button", { name: "Edit Profile" }));

        const majorInput = screen.getByPlaceholderText("e.g. Computer Science");
        await user.clear(majorInput);
        await user.type(majorInput, "Aerospace Engineering");
        await user.click(screen.getByRole("button", { name: "Save Profile" }));

        await waitFor(() => expect(educationUpdate).toHaveBeenCalled());
        const payload = educationUpdate.mock.calls[0][1];
        expect(payload.degree).toBe("B.S.");
        expect(payload.major).toBe("Aerospace Engineering");
        expect(payload.graduation_date).toBe("2027-05-01");
        expect(payload.coursework).toEqual(["Thermodynamics"]);
    });

    it("saves headline, bio and career interests with the profile", async () => {
        const user = userEvent.setup();
        renderPage();
        await waitFor(() => screen.getByRole("button", { name: "Edit Profile" }));
        await user.click(screen.getByRole("button", { name: "Edit Profile" }));

        const interests = screen.getByPlaceholderText(/Robotics, Aerospace/);
        await user.clear(interests);
        await user.type(interests, "Undecided");
        await user.click(screen.getByRole("button", { name: "Save Profile" }));

        await waitFor(() => expect(updateMyPortfolio).toHaveBeenCalled());
        const payload = updateMyPortfolio.mock.calls[0][0];
        expect(payload.headline).toBe("Mechanical engineering student");
        expect(payload.bio).toBe("Building things.");
        expect(payload.career_interests).toEqual(["Undecided"]);
    });

    it("does not save an education row without an institution", async () => {
        const user = userEvent.setup();
        renderPage();
        await waitFor(() => screen.getByRole("button", { name: "Edit Profile" }));
        await user.click(screen.getByRole("button", { name: "Edit Profile" }));

        const institution = screen.getByPlaceholderText("e.g. Example University");
        await user.clear(institution);
        await user.click(screen.getByRole("button", { name: "Save Profile" }));

        expect(await screen.findByText("Each degree needs an institution.")).toBeInTheDocument();
        expect(updateMyPortfolio).not.toHaveBeenCalled();
    });
});
