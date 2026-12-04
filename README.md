# CSC 648 Section 06 Team 03 — Projectory

## Project Overview

Projectory combines student portfolios, interactive 3D projects and revision history, student feedback, and AI-assisted career development. M5 work builds on the existing React/FastAPI application rather than replacing teammate implementations.

## Team

| Member | Role |
|---|---|
| Rohit Vennelakanti | Team Lead |
| Fanta Phommachith | Scrum Master |
| Nuradil Kumarov | GitHub Master |
| Obaidullah Darwishi | AI Master |
| Ali Coklu | Backend |
| Ian Ayala | Frontend |

## Software Stack

- **Frontend:** React, Vite, React Three Fiber/Three.js; Vitest and Testing Library
- **Backend:** Python, FastAPI, SQLAlchemy; pytest and Ruff
- **Database:** SQLite locally; PostgreSQL/Supabase for deployment
- **Storage:** local development files or Supabase Storage; private-file authorization is an unresolved release gate
- **Hosting:** Vercel frontend and Render backend
- **AI:** OpenAI / Anthropic integrations; explicit `mock` provider for isolated development

## Repository Structure and Responsibilities

- `app/frontend/src/pages`: routes and workflow composition.
- `app/frontend/src/components`: shared and feature UI; the existing `ModelViewer` owns rendering, not revision persistence.
- `app/frontend/src/lib`: central API/authentication helpers, project adapters, STL and educational-state utilities.
- `app/backend/app/routers`: APIs for profile/project management, sharing, engagement, revisions, AI chat, comparison, and roadmaps.
- `app/backend/app/deps.py`: authentication and ownership dependencies.
- `app/backend/app/models.py`, `schemas.py`, `migrations.py`: persistence, API contracts, additive migrations.
- `app/backend/app/storage.py`: local/Supabase file operations; currently does not authorize raw file reads.
- `milestones`: milestone evidence and the existing [M5 release/progress checklist](milestones/m5/DEPLOYMENT_CHECKLIST.md).

Browser pages use the centralized API helper, FastAPI dependencies enforce ownership, and SQLAlchemy persists portfolios/projects/AI state. The shared viewer fetches managed models through the authorized API, loads a per-session Blob URL and exports the loaded GLTF scene as STL. Portfolio-wide `is_public` remains the only visibility authority. `/uploads` is a database-backed delivery route, not a static directory; managed images and all model revisions receive the same owner-or-public checks.

## Development Baseline

Use **`m5/integration-rc`**, based on `origin/dev@fc9e2e5`, for subsequent M5 work after Phase 0 review. Do not develop M5 on the older M3 checkout. Source SHAs, integration decisions, issue status, and verification evidence are recorded in the [existing M5 checklist](milestones/m5/DEPLOYMENT_CHECKLIST.md).

Phase 0 integrates PR #25's outstanding educational safeguards, Ian's PR #31 tests, PR #32 compatibility fixes, and M5 release preparation. Phase 1 adds local managed-file authorization and shared pre-call AI reservations. Remote pushes/merges, deployment, production changes and Phase 2 still require separate approval.

## Deployment

- **Frontend:** https://sfsu-csc648-06-fall26-team03.vercel.app/
- **Backend:** https://careergps-backend-n1uj.onrender.com/
- **API documentation:** https://careergps-backend-n1uj.onrender.com/docs
- **Health endpoint:** https://careergps-backend-n1uj.onrender.com/health

These are existing deployment addresses, not proof that the RC is deployed. The December 3 audit found production behind development. Dashboard configuration, deployed SHAs, and live providers require separate verification.

## Local Setup

Supported verification runtimes: **Python 3.13** and **Node 24.22.3 LTS**. `app/frontend/package.json` → `engines.node` is the authoritative Node pin; CI reads it directly. Select that version with your existing version manager (for example `nvm install 24.22.3` and `nvm use 24.22.3`) or install that official runtime. Confirm `node --version` before `npm ci`; old Node 20/22.12 environments do not satisfy the current dependency engines.

Run the backend and frontend simultaneously, on separate unused ports. Start the backend first.

### 1. Backend (port 8000)

macOS / Linux, from the repository root:

```bash
cd app/backend
python3.13 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m uvicorn app.main:app --reload --port 8000
```

Windows (PowerShell):

```powershell
cd app\backend
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
python -m uvicorn app.main:app --reload --port 8000
```

Reuse an existing compatible virtual environment rather than overwriting it. No `.env` file is required for local defaults: SQLite at `app/backend/careergps.db`, files under `app/backend/uploads/`, and mock AI. Preserve existing local data. For isolated verification use a separate worktree, a synthetic SQLite database, and a separate upload directory configured through `DATABASE_URL` and `UPLOAD_DIR`.

- `http://localhost:8000/health` returns `{"status":"ok"}`; this is liveness, not a storage/database/provider readiness guarantee.
- `http://localhost:8000/docs` shows the APIs for the source actually running.
- `http://localhost:8000/projects` lists public projects.

### 2. Frontend (port 5173)

With Node 24.22.3 selected, in another terminal:

```bash
cd app/frontend
node --version
npm ci --engine-strict
npm run dev
```

Open `http://localhost:5173`. The default API is `http://localhost:8000`. For a different local API, set `VITE_API_URL` using the existing frontend `.env.example` as a reference. Never put backend keys into Vite variables. Do not point local M5 verification at production.

### Complete local verification

From `app/backend`, with Python 3.13 and the development requirements installed:

```bash
python -m pip check
python -m ruff check .
env -u TEST_DATABASE_URL python -m pytest -q --cov=app --cov-report=term-missing --cov-fail-under=85
```

On PowerShell, remove `TEST_DATABASE_URL` from that terminal's environment before `python -m pytest`; do not supply an existing database. Tests drop/recreate tables in their disposable database. Never target `careergps.db` or shared Supabase.

From `app/frontend`, with the pinned Node selected:

```bash
npm ci --engine-strict
npm ls --all
npm run test:run
npm run test:run -- src/lib/stl.test.js src/lib/educational.test.js
npm run lint
npm run build
```

All frontend tests use **Vitest**, including STL and educational helpers. The focused command is an additional diagnostic, not a substitute for the full suite. `node --test` is not a valid runner for these files. Frontend tests use mocked boundaries; a passing build/component suite does not certify WebGL, browser workflows, or AI factual accuracy. Actual remote Actions runs remain pending until a push/PR is separately authorized.

### Mock AI versus real AI

- **Mock:** no provider keys or inference cost; suitable for synthetic integration checks. Always identify mock output as mock. Generic mock drafts can be unverified and intentionally cannot be approved.
- **Real AI:** backend-only `.env`/deployment settings select `AI_PROVIDER`, model IDs, and provider keys. Research requires `AI_PROVIDER=openai` and `OPENAI_WEB_SEARCH=true`; model/account capability and costs must be verified separately.
- Ordinary chat is available before roadmap readiness. Personalized roadmap generation and comparison consult `GET /career/readiness`: education level and field (including Undecided), career direction, and at least three skills. Projects, work experience, and certificates are optional.
- Only educational drafts accepted by the backend safeguards may be approved. Rejection remains available for pending unverified or unchecked drafts. A reachable URL or agreement between models is not factual proof.
- All provider routes reserve capacity before calls using the existing per-portfolio usage ledger. Chat uses one hourly unit; chat-requested roadmaps use one hourly and one daily unit; automatic roadmaps use one daily unit; comparison reserves two hourly units atomically; legacy guidance uses one hourly and one daily unit. In-flight/failed attempts count; validation/readiness/quota rejections do not. SDK retries and automatic fallback calls are disabled. See backend documentation for failure and crash semantics.

### Troubleshooting

1. Check the backend with `curl http://localhost:8000/health`.
2. Check local API URL/port and `VITE_API_URL`; a previous build can point to another backend.
3. Check `git branch --show-current`; use the reviewed M5 RC, not an old M3/main checkout.
4. Check `node --version` matches `engines.node`, and Python is 3.13; run `npm ci` after pulling lockfile changes.
5. If a port is in use, select a free local port rather than stopping someone else's server. Adjust the frontend API URL accordingly.
6. A 409 readiness response is not an API outage. An unverified roadmap with disabled approval is intentional.

## Phase 1 Security / Production Gate

**Phase 1 is implemented and verified locally, not deployed or production-qualified. Do not onboard real students or upload private material to production until its storage origin and deployed behavior are verified.** The local broker checks database ownership/public visibility on every new file request and returns `private, no-store`; old share tokens cannot override unpublishing. Supabase reads/uploads reject public or unverifiable buckets and never redirect clients to storage. No production bucket or database was changed.

Existing uploaded-image paths and current/historical model references are preserved. URL-only model rows can resolve constrained legacy URLs; URL-only images in managed-storage namespaces are ambiguous and fail closed until an operator verifies/backfills `storage_path`. External image URLs outside those namespaces and ordinary external project links are not private managed files. No schema migration, automatic record rewrite, or file deletion was introduced. See the [implemented design and migration gates](milestones/m4/PRIVATE_MODEL_MIGRATION_PLAN.md).

The shared viewer and image loader use header-authenticated fetches with cancellation, stale-result suppression, per-session Blob URLs and cleanup. Login/logout, account changes, visibility updates, focus and token expiry invalidate managed asset state. Already downloaded content cannot be recalled; unpublishing denies subsequent unauthorized requests, not bytes already in a viewer/download.

Deployment requires separate approval, secure storage and AI-budget gates, disposable PostgreSQL compatibility checks, dashboard/environment verification, and deliberate backend/frontend sequencing. Rollback must remain fail-closed: never restore public buckets/static private-file delivery to make a broken release appear functional.

## Environment Variables

Frontend: `VITE_API_URL` only for the API base URL; Vite settings are public build-time values.

Backend: use `app/backend/.env.example` for the full setting list. Core settings cover environment/JWT/database/CORS; storage settings select local/Supabase; AI settings select providers/models/research/limits. `ENVIRONMENT=production` enables the non-default-secret guard. Declarations in `render.yaml` do not prove deployed dashboard values.

Never commit populated environment files, database credentials, service-role keys, provider keys, or bearer tokens.
