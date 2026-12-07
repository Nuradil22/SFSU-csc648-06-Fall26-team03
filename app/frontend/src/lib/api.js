const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

// --- Auth state (token + user are saved by the login/signup forms) ---

export function getToken() {
    return localStorage.getItem('token');
}

export function getCurrentUser() {
    try {
        return JSON.parse(localStorage.getItem('user'));
    } catch {
        return null;
    }
}

export function saveAuth(data) {
    localStorage.setItem('token', data.access_token);
    localStorage.setItem('user', JSON.stringify(data.user));
    invalidateAssets();
}

export function clearAuth() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    invalidateAssets();
}

// --- Request helper ---

// FastAPI errors come back as {detail: "..."} or, for validation errors,
// {detail: [{loc, msg}, ...]}.
function errorMessage(data) {
    if (typeof data?.detail === 'string') return data.detail;
    if (Array.isArray(data?.detail)) {
        return data.detail
            .map((err) => `${err.loc?.slice(1).join('.') || 'field'}: ${err.msg.replace(/^Value error, /, '')}`)
            .join('; ');
    }
    return 'Something went wrong. Please try again.';
}

async function request(path, { method = 'GET', body, formData, auth = false } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth) {
        const token = getToken();
        if (token) headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`${API_URL}${path}`, {
        method,
        headers,
        body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });

    if (res.status === 401 && auth) {
        clearAuth();
    }

    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) {
        const error = new Error(errorMessage(data));
        error.status = res.status;
        throw error;
    }
    return data;
}

// --- Auth ---

export function signup({ name, email, password }) {
    return request('/auth/signup', { method: 'POST', body: { name, email, password } });
}

export function login({ email, password }) {
    return request('/auth/login', { method: 'POST', body: { email, password } });
}

export async function logout() {
    try {
        await request('/auth/logout', { method: 'POST', auth: true });
    } finally {
        clearAuth();
    }
}

// --- Portfolio ---

export function getMyPortfolio() {
    return request('/portfolio/me', { auth: true });
}

export function updateMyPortfolio(fields) {
    return request('/portfolio/me', { method: 'PATCH', body: fields, auth: true });
}

export function enableSharing() {
    return request('/portfolio/me/share', { method: 'POST', auth: true });
}

export function getPortfolioVisibility() {
    return request('/portfolio/me/share', { auth: true });
}

export async function setPortfolioVisibility(isPublic) {
    const result = await request('/portfolio/me/share', { method: isPublic ? 'POST' : 'DELETE', auth: true });
    invalidateAssets();
    localStorage.setItem('asset-policy-version', `${Date.now()}-${Math.random()}`);
    return result;
}

export function getSharedPortfolio(shareToken) {
    return request(`/public/portfolios/${encodeURIComponent(shareToken)}`);
}

// Education, skills, and experience share the same add/update/delete shape.
function sectionApi(section) {
    return {
        add: (fields) => request(`/portfolio/me/${section}`, { method: 'POST', body: fields, auth: true }),
        update: (id, fields) => request(`/portfolio/me/${section}/${id}`, { method: 'PATCH', body: fields, auth: true }),
        remove: (id) => request(`/portfolio/me/${section}/${id}`, { method: 'DELETE', auth: true }),
    };
}

export const education = sectionApi('education');
export const skills = sectionApi('skills');
export const experience = sectionApi('experience');
export const certificates = sectionApi('certificates');
export const jobPreferences = sectionApi('job-preferences');

// --- Projects ---

export function searchProjects({ search = '', category = '', limit = 20, offset = 0 } = {}) {
    const params = new URLSearchParams({ limit, offset });
    if (search.trim()) params.set('search', search.trim());
    if (category.trim()) params.set('category', category.trim());
    return request(`/projects?${params}`);
}

export function getMyProjects() {
    return request('/projects/mine', { auth: true });
}

export function getProject(id) {
    return request(`/projects/${id}`, { auth: true });
}

export function createProject(fields) {
    return request('/projects', { method: 'POST', body: fields, auth: true });
}

export function updateProject(id, fields) {
    return request(`/projects/${id}`, { method: 'PATCH', body: fields, auth: true });
}

export function deleteProject(id) {
    return request(`/projects/${id}`, { method: 'DELETE', auth: true });
}

export function uploadProjectImage(projectId, file, label) {
    const formData = new FormData();
    formData.append('file', file);
    if (label) formData.append('label', label);
    return request(`/projects/${projectId}/images`, { method: 'POST', formData, auth: true });
}

export function addProjectLink(projectId, { label, url, link_type }) {
    return request(`/projects/${projectId}/links`, {
        method: 'POST',
        body: { label, url, link_type: link_type || null },
        auth: true,
    });
}

export function removeProjectMedia(projectId, mediaId) {
    return request(`/projects/${projectId}/media/${mediaId}`, { method: 'DELETE', auth: true });
}

export function uploadProjectModel(projectId, file) {
    const formData = new FormData();
    formData.append('file', file);

    return request(`/projects/${projectId}/model`, {
        method: 'PUT',
        formData,
        auth: true,
    });
}

export function removeProjectModel(projectId) {
    return request(`/projects/${projectId}/model`, {
        method: 'DELETE',
        auth: true,
    });
}

// --- Career chatbot (OpenAI via the authenticated FastAPI /career/* routes) ---

// Returns {reply, provider, proposal_id, proposal, resources, web_search}.
// resources: [{title, url, provider?, description?, type?}], verified links only.
export function sendCareerMessage(message) {
    return request('/career/chat', { method: 'POST', body: { message }, auth: true });
}

// Called when the Roadmap page opens. Generates a first roadmap draft only if
// the student has nothing appropriate yet. Returns {status, generated, ...}:
// "generated" (+ message_id, reply, resources, proposal_id, proposal),
// "pending" (+ proposal_id, proposal), "approved" (+ portfolio_changed), or
// "up_to_date".
export function generateAutoRoadmap() {
    return request('/career/roadmap/auto', { method: 'POST', auth: true });
}

// Whether the saved portfolio is complete enough for the assistant:
// {ready, missing: [{key, label}], optional_missing: [{key, label}]}.
export function getCareerReadiness() {
    return request('/career/readiness', { auth: true });
}

// Saved conversation, oldest first: [{id, role, content, resources}].
export function getCareerChatHistory() {
    return request('/career/chat/history', { auth: true });
}

// The student's approved roadmap ({id, title, goals, portfolio_changed}) or null.
export function getCareerRoadmap() {
    return request('/career/roadmap', { auth: true });
}

// Owner edits (e.g. ticking off milestones). Body is {title, goals}.
export function updateCareerRoadmap(roadmap) {
    return request('/career/roadmap', {
        method: 'PUT',
        body: { title: roadmap.title, goals: roadmap.goals },
        auth: true,
    });
}

// Pending AI-generated proposals, newest first: [{id, title, goals, origin}].
export function getRoadmapProposals() {
    return request('/career/proposals', { auth: true });
}

// decision is 'approve' or 'reject'.
export function decideRoadmapProposal(proposalId, decision) {
    return request(`/career/proposals/${proposalId}/${decision}`, { method: 'POST', auth: true });
}

// --- M4 collaboration: likes, comments, 3D model revisions ---

// {like_count, comment_count, liked_by_me} for a viewable project.
// Sends the token when logged in so liked_by_me/can_delete are correct.
export function getEngagement(projectId) {
    return request(`/projects/${projectId}/engagement`, { auth: true });
}

export function likeProject(projectId) {
    return request(`/projects/${projectId}/like`, { method: 'PUT', auth: true });
}

export function unlikeProject(projectId) {
    return request(`/projects/${projectId}/like`, { method: 'DELETE', auth: true });
}

// [{id, author_name, body, created_at, can_delete}], oldest first.
export function getComments(projectId) {
    return request(`/projects/${projectId}/comments`, { auth: true });
}

export function addComment(projectId, body, revisionId = null, component = null) {
    return request(`/projects/${projectId}/comments`, {
        method: 'POST', body: { body, revision_id: revisionId, component }, auth: true,
    });
}

export function deleteComment(projectId, commentId) {
    return request(`/projects/${projectId}/comments/${commentId}`, {
        method: 'DELETE', auth: true,
    });
}

// [{id, version_label, change_note, url, file_format, original_filename,
//   file_size_bytes, created_at, is_current}], newest first.
export function getModelRevisions(projectId) {
    return request(`/projects/${projectId}/model/revisions`, { auth: true });
}

// Upload a new revision; the old file is kept and listed in the history.
// changeNote is the student-written description of what changed.
export function uploadModelRevision(projectId, file, changeNote, versionLabel) {
    const formData = new FormData();
    formData.append('file', file);
    if (changeNote) formData.append('change_note', changeNote);
    if (versionLabel) formData.append('version_label', versionLabel);
    return request(`/projects/${projectId}/model`, {
        method: 'PUT', formData, auth: true,
    });
}

// Two-model comparison: asks the configured pair of models the same question
// with the same portfolio and curated SFSU course records. Returns
// {question, models: [{label, provider, model, status, error,
// recommendations: [{course_code, title, category, rationale,
// prerequisites_claimed, validation}]}], comparison, disclaimer}. A failed
// provider is reported in that model's status, never fabricated.
export function compareCareerModels(question) {
    return request('/career/compare', { method: 'POST', body: { question }, auth: true });
}

let assetVersion = 0;
const assetListeners = new Set();

let assetExpiry;

function watchAssetExpiry() {
    clearTimeout(assetExpiry);
    const token = getToken();
    try {
        const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        if (Number.isFinite(payload.exp)) {
            assetExpiry = setTimeout(() => { if (getToken() === token) clearAuth(); }, Math.max(0, Math.min(payload.exp * 1000 - Date.now(), 2147483647)));
        }
    } catch {}
}

export function invalidateAssets() {
    watchAssetExpiry();
    assetVersion += 1;
    assetListeners.forEach(listener => listener());
}

export function assetSession() {
    return `${assetVersion}:${getToken() || ''}`;
}

export function subscribeAssets(listener) {
    assetListeners.add(listener);
    watchAssetExpiry();
    return () => assetListeners.delete(listener);
}

if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
        if (!event.key || ['token', 'asset-policy-version'].includes(event.key)) invalidateAssets();
    });
    window.addEventListener('focus', invalidateAssets);
    window.addEventListener('pageshow', event => { if (event.persisted) invalidateAssets(); });
}

export function isManagedAssetUrl(url) {
    if (!url) return false;
    try {
        const parsed = new URL(url, API_URL);
        return parsed.origin === new URL(API_URL).origin && parsed.pathname.startsWith('/uploads/');
    } catch { return false; }
}

export async function fetchManagedAsset(url, { signal } = {}) {
    if (!isManagedAssetUrl(url)) throw new Error('Not a managed asset URL.');
    const target = new URL(url, API_URL);
    target.search = '';
    target.hash = '';
    const token = getToken();
    const response = await fetch(target.href, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        signal, cache: 'no-store', credentials: 'omit', redirect: 'error'
    });
    if (response.status === 401) clearAuth();
    if (!response.ok) {
        throw new Error(response.status === 503 ? 'File storage is unavailable. Try again later.' :
            'File unavailable or private. Sign in again if your session expired.');
    }
    return response.blob();
}
