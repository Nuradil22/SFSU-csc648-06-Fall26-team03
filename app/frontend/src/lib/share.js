import { enableSharing, getPortfolioVisibility } from "./api";

// Copies the public portfolio link using the current origin — correct for
// localhost dev and the deployed frontend without extra config.
//
// Privacy: enabling sharing makes the portfolio (and all its projects)
// publicly discoverable. If it is not already public, the user must confirm
// before this publishes anything. Returns the copied URL, or null when the
// user declines to make a private portfolio public. Throws on clipboard or
// API failure so the caller can show its own fallback.
export async function copyPortfolioLink() {
    const current = await getPortfolioVisibility();
    if (!current.is_public) {
        const confirmed = window.confirm(
            "Sharing makes your portfolio public — anyone with the link can view it and it will appear in Explore. Continue?"
        );
        if (!confirmed) return null;
    }
    const share = await enableSharing();
    const url = `${window.location.origin}/p/${share.share_token}`;
    await navigator.clipboard.writeText(url);
    return url;
}
