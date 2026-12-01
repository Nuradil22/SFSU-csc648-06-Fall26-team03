# M5 Deployment Checklist — dev → main → production

Prepared 2026-12-01. No merges, pushes, or deploys have been performed.

## Current state (verified live)

- `origin/dev` @ `fc9e2e5`: complete M4 app (45 API paths), 158 backend tests pass, 94% coverage, frontend build/lint clean.
- `origin/main`: app code is M2-era (no `career_chat`, `model_compare`, likes/comments/revisions). Production serves it:
  - Render `careergps-backend-n1uj.onrender.com`: 32 paths, no `/career/*`.
  - Vercel bundle contains no M4 endpoints. `VITE_API_URL` is configured on Vercel (bundle references the Render URL).
- Ian's test suite is on branch `m4/frontend-testing` (PR #31 → dev). A local fix branch `m4/frontend-testing-fix` adds a CI `run:` key fix, an `undici@7.30.2` override (undici 8.x breaks vitest workers), and a deduplicated import. 156 frontend tests pass on it. Not pushed.

## Pre-merge checklist

- [ ] Merge `m4/frontend-testing-fix` (or apply its 4-file diff) into `m4/frontend-testing`, then merge PR #31 → `dev`.
- [ ] Close stale PR #25 (`obaid-development` → `dev`; its commits are already in dev via PR #24).
- [ ] Open release PR `dev` → `main`. Expected: clean merge (main's unique commits are doc uploads under `milestones/`; `git merge-tree` shows 0 conflicts).

## Required production environment variables

Render (`careergps-backend`) — verified against `app/config.py` and updated `render.yaml`:

| Variable | Source | Required for |
|---|---|---|
| `ENVIRONMENT` | `render.yaml` = `production` (added) | SECRET_KEY startup guard |
| `DATABASE_URL` | dashboard (Supabase Postgres session pooler) | persistence across deploys |
| `SECRET_KEY` | `generateValue: true` in render.yaml | JWT signing |
| `ALLOWED_ORIGINS` | dashboard | must include `https://sfsu-csc648-06-fall26-team03.vercel.app` |
| `FRONTEND_URL`, `PUBLIC_API_URL` | render.yaml | share links, upload URLs |
| `STORAGE_BACKEND=supabase`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET` | dashboard | uploads survive Render disk wipes |
| `AI_PROVIDER` | dashboard (`openai` or `anthropic`) | all `/career/*`, `/guidance` |
| `OPENAI_API_KEY` + `OPENAI_MODEL` | dashboard / render.yaml | chat, compare, roadmaps |
| `OPENAI_WEB_SEARCH`, `OPENAI_MAX_WEB_SEARCHES` | render.yaml | source-verified recommendations |
| `MODEL_COMPARE_PAIR` | render.yaml (`openai:gpt-5.1,openai:gpt-4o-mini`) — switch to `openai:gpt-5.1,anthropic:claude-opus-5-5` if `ANTHROPIC_API_KEY` is set | two-model comparison |
| `RESOURCE_LINK_CHECK` | render.yaml | drops dead/unverified links |

Vercel (frontend, project root `app/frontend`):

| Variable | Value |
|---|---|
| `VITE_API_URL` | `https://careergps-backend-n1uj.onrender.com` (already set — confirmed in deployed bundle) |

## Deploy + verification steps

1. Merge `dev` → `main`. Render auto-deploys backend; Vercel auto-deploys frontend.
2. Wait for backend health: `curl https://careergps-backend-n1uj.onrender.com/health` → `{"status":"ok"}`.
3. Verify new code: `curl -s .../openapi.json | jq '.paths | keys'` must show **45 paths** including `/career/chat`, `/career/compare`, `/career/roadmap/auto`, `/projects/{id}/like`, `/projects/{id}/comments`, `/projects/{id}/model/revisions`.
4. Verify deployed JS bundle contains `career/compare` (fetch `index-*.js` asset, grep).
5. Full smoke test against prod: signup → complete portfolio → project + GLB upload → like/comment → `/career/readiness` → `/career/chat` → `/career/compare` → `/career/roadmap/auto` → approve proposal → `GET /career/roadmap`.
6. Confirm AI actually ran: responses should include `"provider":"openai"`; if 503/AI errors, the API key env vars are missing.

## Rollback plan

- Render: Dashboard → service → Manual Deploy → previous commit. Safe because the schema is additive-only (`app/migrations.py`); old code ignores new tables/columns.
- Vercel: Deployments → previous deployment → "Instant Rollback".
- DB: no rollback needed — `create_all` + nullable `ADD COLUMN` only; nothing is dropped or rewritten.

## Known security note (do not publicize casually)

`/uploads` static serving and the Supabase bucket (`public: true`) expose uploaded files to anyone who has the URL — including private projects' models. Mitigation exists in `milestones/m4/UPLOADS_SECURITY_ISSUE.md`. **Verdict: does not block the M5 class demo** (urls are unguessable UUIDs; no real user data), but must be fixed before any real users/onboarding — move file serving behind auth or signed URLs.
