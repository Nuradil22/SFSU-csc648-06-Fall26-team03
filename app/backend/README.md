# CareerGPS Backend

FastAPI backend for CareerGPS. It covers the M2 functional requirements R1–R17:
accounts, the portfolio (personal info, education, skills, experience, projects),
project media and 3D models, AI career guidance, and public sharing.

## Stack

- FastAPI + Uvicorn
- SQLAlchemy (SQLite for local dev, Postgres/Supabase in deployment via `DATABASE_URL`)
- JWT auth (PyJWT) with bcrypt password hashing
- File storage: local disk (dev) or Supabase Storage (deployment)
- AI: `mock`, OpenAI, and Anthropic integrations; educational approval safeguards remain authoritative
- Supported verification runtime: Python 3.13; frontend Node is pinned in `../frontend/package.json`
- M5 source SHAs, progress, issues, and release gates: [deployment checklist](../../milestones/m5/DEPLOYMENT_CHECKLIST.md)

## Setup

```bash
cd app/backend
python3.13 -m venv .venv
source .venv/bin/activate      # Windows: .venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
```

## Run

```bash
uvicorn app.main:app --reload --port 8000
```

- API docs: http://localhost:8000/docs. Click **Authorize** and enter your email as
  the "username" to try authenticated endpoints.
- Health check: http://localhost:8000/health

## Demo data

```bash
python scripts/seed_demo.py                     # against the local API
```

Creates 4 synthetic demo students (emails `@example.com`) with 12 projects. Use only an explicitly isolated local/staging API and disposable data. Do not seed production without separate approval; never use teammates' personal data for verification. Local defaults require no `.env`: SQLite, local uploads, and mock AI. Preserve any existing `careergps.db`; use separate `DATABASE_URL` and `UPLOAD_DIR` values for browser verification.

For the frontend team: see [FRONTEND_HANDOFF.md](FRONTEND_HANDOFF.md) for sample
responses, and [schema.sql](schema.sql) for the database schema.

## Test

```bash
python -m pip check
python -m ruff check .
env -u TEST_DATABASE_URL python -m pytest -q --cov=app --cov-report=term-missing --cov-fail-under=85
```

Run from `app/backend` with its activated Python 3.13 `.venv`. On PowerShell, unset `TEST_DATABASE_URL` before the pytest command instead of using `env -u`. Ruff checks the complete backend, including tests and scripts. The imported `pages` pytest fixture retains explicit registration without triggering import-shadowing warnings. The complete frontend verification commands live in the root README and use Vitest, including STL and educational helpers.

Tests use a throwaway SQLite database. To run them against Postgres, set
`TEST_DATABASE_URL` to a **scratch** database. The tests drop all tables, so never
point it at the shared Supabase database.

## Authentication

`POST /auth/signup` and `POST /auth/login` return `{ access_token, user, message }`.
Send the token on every other request:

```
Authorization: Bearer <access_token>
```

Passwords must be 8+ characters with at least one letter and one number (R1.4).
Logout (R2.4) is client-side: delete the stored token. `POST /auth/logout` exists
so the frontend has an endpoint to call.

## Endpoints

Portfolio mutations, owner project reads/writes, guidance, and career APIs require authentication. Public project listing, shared portfolio/project reads, and public-project engagement/revision reads have explicit visibility rules. Comment authors and project owners have different moderation permissions; do not assume every project route is owner-only. `GET /uploads/{path}` now resolves authoritative database references and applies the same owner-or-public project policy to file bytes. Private/unknown file requests share a generic 404; invalid bearer credentials return 401. All file responses/errors prohibit caching.
PATCH bodies are partial: send only the fields you want to change. The table below covers the original API; the running `/docs` and `/openapi.json` are the full route inventory, including `/career/*`, likes/comments, and `/projects/{id}/model/revisions`.

| Method | Path | Req. | Description |
|--------|------|------|-------------|
| POST | `/auth/signup` | R1 | Register (name, email, password) |
| POST | `/auth/login` | R2 | Log in (JSON) |
| POST | `/auth/token` | R2 | Log in (form data; used by Swagger "Authorize") |
| POST | `/auth/logout` | R2.4 | Log out |
| GET | `/auth/me` | | Current user |
| GET | `/portfolio/me` | R3.2, R9 | Whole portfolio with all sections and projects |
| PATCH | `/portfolio/me` | R3.1, R3.3, R3.4 | Name, headline, bio, location, photo URL, career interests |
| GET/POST | `/portfolio/me/links` | R3.5 | External profile links |
| PATCH/DELETE | `/portfolio/me/links/{id}` | R3.5 | |
| GET/POST | `/portfolio/me/education` | R4 | Education records (incl. coursework) |
| PATCH/DELETE | `/portfolio/me/education/{id}` | R4.3, R4.4 | |
| GET/POST | `/portfolio/me/skills` | R5 | Skills, with category |
| PATCH/DELETE | `/portfolio/me/skills/{id}` | R5.2, R5.3 | |
| GET/POST | `/portfolio/me/experience` | R6 | Work / internship / volunteer / academic / research / other |
| PATCH/DELETE | `/portfolio/me/experience/{id}` | R6.3, R6.4 | |
| GET/POST | `/portfolio/me/certificates` | | Certificates (name, issuer, year, credential URL) |
| PATCH/DELETE | `/portfolio/me/certificates/{id}` | | |
| GET/POST | `/portfolio/me/job-preferences` | | Desired role, location, employment type, min salary (**private**) |
| PATCH/DELETE | `/portfolio/me/job-preferences/{id}` | | |
| GET | `/projects` | | **Public** browse/search: `?search=`, `?category=`, `?limit=`, `?offset=` |
| GET | `/projects/mine` | R7.5 | My projects |
| POST | `/projects` | R7.1–R7.3 | Create a project |
| GET/PATCH/DELETE | `/projects/{id}` | R7.4 | |
| POST | `/projects/{id}/images` | R8.1 | Upload image (multipart: `file`, optional `label`) |
| POST | `/projects/{id}/images/url` | R8.1 | Attach an image by URL |
| POST | `/projects/{id}/links` | R8.2 | Repo / demo / resource link |
| DELETE | `/projects/{id}/media/{media_id}` | R8.4 | Remove an image or link |
| PUT | `/projects/{id}/model` | R15.1–R15.3, R15.5 | Upload a new revision (multipart: `file`, optional `version_label`, `change_note`) |
| GET | `/projects/{id}/model/revisions` | | Revision history for owner/public viewers |
| DELETE | `/projects/{id}/model` | R15.4 | Remove model and all its revisions |
| POST | `/guidance` | R10–R13, R14 | Run a new AI analysis of the saved portfolio |
| GET | `/guidance/latest` | R10.4 | Most recent analysis |
| GET | `/guidance` | | Past analyses, newest first |
| GET | `/portfolio/me/share` | R17.1 | Current share status / link |
| POST | `/portfolio/me/share` | R17.1 | Turn sharing on (`?regenerate=true` for a new link) |
| DELETE | `/portfolio/me/share` | | Turn sharing off |
| GET | `/public/portfolios/{token}` | R17.2–R17.4 | Shared portfolio, no login needed |
| GET | `/public/portfolios/{token}/projects/{id}` | R16.1 | Single shared project |
| GET | `/health` | | Liveness check |

### Response shape notes for the frontend

- **Projects** have `description` (plain text) and `content_blocks` (the
  DescriptionEditor's blocks, stored as-is), plus `project_date` ("Fall 2025"),
  `subject`, `technologies[]`, and separate `images[]`, `links[]` lists, and
  `model_3d` (or `null`).
- **Share links** look like `<FRONTEND_URL>/p/<token>`. The frontend needs a `/p/:token`
  route that calls `GET /public/portfolios/:token`. Public responses never include
  the owner's email.
- **3D models**: `.glb` files, or `.gltf` files with everything embedded. `model_3d.url`
  can be passed straight to a Three.js `GLTFLoader` / React Three Fiber `useGLTF`.
  Rotate, zoom, and reset (R16.2–R16.5) are viewer features on the frontend.
- **Errors** come back as `{ "detail": "..." }`. For 422 validation errors,
  `detail` is a list of `{ loc, msg }`.
- **AI guidance**: `POST /guidance` can take several seconds with Claude, so show
  a loading state (NFR2). Errors: 400 = portfolio is empty, 502/503 = AI failed.
  The previous result stays available from `/guidance/latest` either way (R10.5, R14.4).

## Database

| Table | Holds | Relationship |
|-------|-------|--------------|
| `users` | name, email, password hash | 1 → 1 `portfolios` |
| `portfolios` | headline, bio, location, photo URL, career interests, sharing | 1 → many of each table below |
| `portfolio_links` | external profile links | |
| `education` | school, degree, major, dates, GPA, coursework | |
| `skills` | name, category, proficiency | |
| `experiences` | type, organization, position, dates, description | |
| `certificates` | name, issuer, year, credential URL | |
| `job_preferences` | role, location, employment type, min salary (private) | |
| `projects` | title, description, editor blocks, date, subject, technologies | 1 → many `project_media`, 1 → 0..1 `project_models` |
| `project_media` | images and links (`media_type`) | |
| `project_models` | 3D model URL, format, size | |
| `career_guidance` | summary, career paths, strengths, improvements, next steps | one row per analysis |

Deleting a user cascades to everything they own. List-like fields (career
interests, coursework, technologies, AI results) are JSON (JSONB on Postgres).

Tables are created automatically on startup with `Base.metadata.create_all()`.
That creates **missing tables only** and never changes existing ones. Adding a
new table is fine. New **nullable** columns on existing tables are added at
startup by `app/migrations.py` (`ALTER TABLE ... ADD COLUMN` only, skipped when
already present, never drops or rewrites data); list them in
`ADDITIVE_COLUMNS`. Anything else (renames, type changes, NOT NULL columns)
needs a real migration tool such as Alembic.

## Configuration

See `.env.example` for every setting. For deployment (Render):

- `STORAGE_BACKEND=supabase` plus backend-only Supabase URL/key/bucket settings provide durable storage. Reads/uploads require HTTP-verified `public=false` bucket metadata; missing buckets are created privately on upload. Existing public/unverifiable buckets fail closed with 503 and are never automatically changed. Local Render disk is not durable.
- `AI_PROVIDER=openai` or `anthropic` selects real inference with the matching backend key/model. `mock` is for explicitly labelled synthetic checks, not real AI demonstrations.
- `FRONTEND_URL` configures share links; `ENVIRONMENT=production` enables the non-default JWT-secret guard.
- Verify actual dashboard values and provider/model capability separately. Source declarations and `/health` do not prove configuration or provider readiness.

### Phase 1 managed files — locally implemented, production gate remains

`/uploads` is no longer a static mount. The route resolves `ProjectMedia.storage_path`, current model and revision references before calling storage. It reuses the project's owner-or-public policy, binds project IDs encoded in paths to the referencing project, rejects traversal/symlinks, and returns `Cache-Control: private, no-store` plus `Vary: Authorization`, including on errors. Missing/unauthorized objects use generic 404; storage faults use safe 503. MIME types are allowlisted and successful delivery sets `nosniff`. No signed URLs or user JWT query parameters.

Uploaded images need an authoritative storage path. Null-path model/revision rows can recover exact configured legacy URLs because those rows are created only by uploads. URL-only media rows cannot prove storage ownership: managed-looking image URLs are rejected by the external-image endpoint, and ambiguous existing rows fail closed until a separately approved verified backfill. Other external image URLs/project links remain external, not privacy-controlled uploads. No automatic data rewrite or schema migration. See the [implemented compatibility/migration plan](../../milestones/m4/PRIVATE_MODEL_MIGRATION_PLAN.md).

The existing viewer/image components use the centralized API layer for authorized fetches, cancel stale requests, and release per-session Blob URLs/GLTF resources. New unauthorized requests are denied after unpublishing; already delivered/downloaded content cannot be recalled. Delivery buffers at most the configured larger image/model limit (50 MiB by default) per request: large-model/concurrent-load qualification remains necessary.

Production Supabase policy, old public-origin/CDN URLs, PostgreSQL and deployed behavior remain unverified. Deployment/configuration needs separate approval and compatible backend/frontend sequencing. Rollback must fail closed, never restore public buckets or an unauthenticated private-file mount.

### Career assistant: automatic roadmaps and live research

- The Roadmap page calls `POST /career/roadmap/auto` once the portfolio is
  ready. It generates a first draft only when the student has no pending
  draft, no approved roadmap, and no automatic draft from the same portfolio
  data (a SHA-256 fingerprint of the AI payload), so refreshing never
  regenerates. Approved roadmaps are never replaced automatically.
- Chat messages asking to make/update/regenerate a roadmap always produce a
  fresh draft from the latest saved portfolio; older pending drafts become
  `superseded`.
- `OPENAI_WEB_SEARCH=true` (with `AI_PROVIDER=openai`) enables OpenAI's
  `web_search` tool for roadmap generation and for questions about courses,
  programs, certificates, or resources. `OPENAI_WEB_SEARCH_DOMAINS` optionally
  restricts it to a domain allowlist (empty = open web, SFSU preferred).
  Only links returned by that request's search (or already on the student's
  roadmap) are kept; everything else is dropped server-side.
- Readiness gates personalized roadmap generation and comparison, not ordinary chat. Education level/field, a career direction, and three skills are required; projects, experience, and certificates are optional. `GET /career/readiness` is authoritative.
- Educational approval gates reject unverified drafts. A source URL being reachable or two models agreeing is not complete factual verification.
- All billable routes share the existing `AIUsageEvent` ledger, keyed by portfolio ID, with rolling-hour/day limits (`AI_CHAT_MESSAGES_PER_HOUR`, `AI_ROADMAP_GENERATIONS_PER_DAY`). `OPENAI_MAX_WEB_SEARCHES`, search context and output caps remain enforced inside the enclosing provider operation.
  - Ordinary chat: one hourly unit. Chat-requested roadmap: one hourly plus one daily unit in the same event. Automatic roadmap: one daily unit. Legacy guidance: one hourly plus one daily unit, kind `guidance`. Comparison: two hourly units reserved atomically before either provider runs.
  - A short no-op update of the portfolio row serializes reservation/counting on the database, including separate workers; it preserves `updated_at`. Each event is flushed under that lock and all slots commit before provider work. Lock/database errors fail closed with 503. No new table/column or process-only quota lock.
  - Validation, readiness, cached/no-op roadmap and quota rejections invoke no provider and add no usage. `reserved` allocations count immediately. Responses update the same rows to `completed`, `incomplete`, `invalid` or `failed`; failures may be billed and still count. Known unconfigured/unsupported adapters use `not_attempted`, excluded from limits. Legacy NULL statuses still count.
  - A partial comparison counts each attempted provider, including a failed one; a known unconfigured provider releases its slot. Unknown/crashed allocations remain `reserved` and consume their full rolling window, with no automatic refund/retry. This favors bounded spending over availability. Token/search counts are recorded when supplied; unknown counts remain NULL/zero, not invented billing estimates.
  - SDK automatic retries and the legacy server-side fallback request are disabled so one reserved attempt cannot silently produce additional API requests/models. User retries reserve fresh capacity. Mock operations follow the same limits without real billing. Educational verification/approval and existing readiness gates are unchanged.
- Answers use `responses.create` with a strict JSON schema, low reasoning
  effort (`OPENAI_REASONING_EFFORT`), and output caps
  (`OPENAI_MAX_OUTPUT_TOKENS_CHAT` / `OPENAI_MAX_OUTPUT_TOKENS_ROADMAP`,
  reasoning tokens included). A response cut off at the cap (`incomplete`) is
  rejected with a clear 502 and nothing is saved.
  Note: `reasoning` and `web_search` domain `filters` require a GPT-5-family
  model (verified with `gpt-5.1`); `gpt-4.x` models reject those parameters.
- `POST /career/compare` asks two models the same question with the same
  portfolio and the curated SFSU course records in `app/academic_catalog.py`,
  then validates every recommended course code/title against those records and
  reports what the models agree and disagree on. Set `MODEL_COMPARE_PAIR` to
  choose the pair (e.g. `openai:gpt-5.1,anthropic:claude-opus-5-5`); the
  default is the OpenAI model plus Anthropic when its key is set, otherwise
  `COMPARE_FALLBACK_MODEL` on OpenAI. A failed provider is reported in that
  model's `status`, never fabricated. Agreement between models is not proof of
  accuracy — verify against the official Bulletin.
- The duplicate-generation lock is per server process; with several workers
  two near-simultaneous page loads could each create a draft.

### Swapping the AI provider

`app/ai.py` has one function per provider, registered in `PROVIDERS`. To add
another LLM, write a function that takes the portfolio payload dict and returns
`(GuidanceContent, model_name)`, register it, and set `AI_PROVIDER` to its key.
Only the fields in `build_portfolio_payload` are sent to the provider: never the
student's name, email, location, or links (NFR4).
