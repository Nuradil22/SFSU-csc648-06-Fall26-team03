import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";

function renderApp(route = "/") {
    window.history.pushState({}, "", route);
    return render(<App />);
}

describe("App shell", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        localStorage.clear();
    });

    it("defaults to light theme and applies the app class", () => {
        const { container } = renderApp();
        expect(container.querySelector(".app")).toBeInTheDocument();
        expect(container.querySelector(".app.dark")).not.toBeInTheDocument();
    });

    it("restores the saved dark theme", () => {
        localStorage.setItem("theme", "dark");
        const { container } = renderApp();
        expect(container.querySelector(".app.dark")).toBeInTheDocument();
    });

    it("persists theme changes to localStorage", async () => {
        const user = userEvent.setup();
        const { container } = renderApp();
        await user.click(screen.getByRole("button", { name: /dark mode/i }));
        expect(localStorage.getItem("theme")).toBe("dark");
        expect(container.querySelector(".app.dark")).toBeInTheDocument();
    });

    it("toggles the mobile navigation menu", async () => {
        const user = userEvent.setup();
        renderApp();
        const menuButton = screen.getByRole("button", { name: /open menu/i });
        expect(menuButton).toHaveAttribute("aria-expanded", "false");
        await user.click(menuButton);
        expect(menuButton).toHaveAttribute("aria-expanded", "true");
    });

    it("shows a not-found page for unknown routes", () => {
        renderApp("/definitely-not-a-route");
        expect(
            screen.getByRole("heading", { name: "Page not found" })
        ).toBeInTheDocument();
    });
});
