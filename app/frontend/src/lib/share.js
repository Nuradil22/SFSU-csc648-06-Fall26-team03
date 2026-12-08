import { enableSharing } from "./api";

// Enables sharing (idempotent) and copies the public portfolio link to the
// clipboard using the current origin — correct for localhost dev and the
// deployed frontend without extra config. Throws on clipboard failure so the
// caller can show its own fallback.
export async function copyPortfolioLink() {
    const share = await enableSharing();
    const url = `${window.location.origin}/p/${share.share_token}`;
    await navigator.clipboard.writeText(url);
    return url;
}
