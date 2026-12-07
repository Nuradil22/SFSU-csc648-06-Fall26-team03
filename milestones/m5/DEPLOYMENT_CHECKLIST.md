# M5 Integration, Progress, and Deployment Gates

Updated December 6, 2026. **Phases 1–3 are implemented and verified locally, pending review. No push, remote merge, deployment or production environment/data/storage change is authorized. Production security and actual remote CI remain unverified.** This existing checklist is the source of integration decisions, issue status, verification evidence and release gates.

## Authoritative development candidate

- Worktree: `/Users/rohitv/Documents/Projectory-m5-rc`.
- Branch: `m5/integration-rc`, starting at `origin/dev@fc9e2e5b0ab065da4859c690438b242b0a6c9771`.
- Local merge `60594f82fe6cc9f81378e7fc946bafe7c0254778` preserves the source ancestry listed below. Follow-up commits repair verification and documentation. Use `git log --oneline origin/dev..m5/integration-rc` to identify the final local review tip.
- Remote tips were fetched on December 3 and unchanged from the audit. Original M3/M4/test-fix/release-prep and temporary audit worktrees were preserved.

| Source | SHA | Contribution |
|---|---|---|
| `origin/dev` | `fc9e2e5b0ab065da4859c690438b242b0a6c9771` | M4 integrated application, including comparison, revisions, engagement, and secret guard |
| `origin/obaid-development` / PR #25 | `c2522ef5cbb052adc87cb8546910512a8e768590` | Outstanding educational safeguards, readiness, official-name checks, roadmap integrity, frontend status handling, backend/helper tests |
| `origin/m4/frontend-testing` / PR #31 | `1655627f146e0cb27c936b789b7fa4e81a1050ea` | Ian's component tests and Vitest setup; ancestor of the fix tip below |
| `origin/m4/frontend-testing-fix` / PR #32 | `4eccb7e09c70975b29916530efbfd83148504780` | Missing CI `run:` key, STL import correction, `undici@7.30.2` compatibility override; includes PR #31 |
| `origin/feature/m5-release-prep` | `b2205e6db76f65fdde2b3f67ebec1ee3c7133fe8` | Existing setup/release documentation and Render environment declarations |

**PR #25 is not superseded.** Its outstanding safeguard commit must not be discarded or closed as stale. Copying whole files from its older base could remove newer comparison work; the local three-way integration preserves both contributions.

## Phase 0 decisions

1. **One integrated candidate, no product rewrite.** Preserve source ancestry with a local merge; follow with focused test/config/documentation commits. No competing viewer, editor, or AI pipeline.
2. **One frontend test runner: Vitest.** Convert the educational helper's `node:test` import; keep its assertions and every test. STL already uses Vitest through PR #32. Do not exclude helpers or loosen educational approval gates.
3. **Node 24.22.3 LTS, one configuration source.** `app/frontend/package.json` → `engines.node`; setup-node reads that file. Its November 10 release satisfies current dependency engines and avoids adopting the November 30 release immediately. Root lockfile metadata mirrors the pin; no application dependency versions were upgraded. Local Node 20/22.12 is unsupported for this candidate.
4. **Explicit approval states.** The standard proposal fixture represents a backend-verified draft. Separate component tests cover false and missing educational flags, disabled approval, accessible explanations, and usable rejection. Existing helper tests retain strict true-versus-truthy checks.
5. **Full backend Ruff without exclusions.** Alias the imported shared `pages` fixture and explicitly retain its public fixture binding. This resolves imported-name shadowing without removing tests, disabling rules, or changing the fixture behavior.
6. **Keep production separate.** Phase 0 repairs release instructions but implements no private-storage migration and makes no deployment/configuration changes.

## Phase 1 implementation decisions

Starting commit: `57a26a083b4913aa58eaaa6405480212a138f14a`, on the same integration branch/worktree. Phase 1 local security implementation is approved; remote CI, push, deployment, production changes and Phase 2 remain unapproved.

1. Replace static `/uploads` with database-backed owner-or-public delivery. Uploaded images require authoritative `storage_path`; current/revision models can also use constrained configured legacy URLs because their rows are upload-only. User-supplied media URLs never establish storage ownership. Ambiguous URL-only images require verified backfill, not automatic trust. Bind encoded project IDs to the referencing project. Unknown, conflicting or unsafe references fail closed; no data/file rewriting or schema migration.
2. Extend existing local/Supabase storage reads. Supabase uploads/read delivery require a private bucket, never a redirect/public URL. Public buckets fail closed pending separately authorized operator changes. No generic remote proxy, signed bearer URL, or token in a query string.
3. Serialize managed references to the backend and reuse centralized frontend fetching. Keep the shared viewer; scope Blob URLs and GLTF cache cleanup to each mounted asset/session, cancel obsolete fetches, hide stale content immediately on session changes, and revalidate on focus/policy changes. Downloaded content cannot be recalled.
4. Reserve AI capacity using existing usage events and a short database write lock on the portfolio row. Commit reservations before provider work; count in-flight and failed attempts, allocate comparison calls individually, and record provider outcomes in the same reserved rows. Readiness/quota rejections do not create provider usage. No competing quota system or schema columns.
5. Add failing regression tests first, then run the full suite and two-account/anonymous browser checks with distinct synthetic geometry, images and STL inspection. Acceptance: owner/private and all/public work; other/private and anonymous/private fail, including old URLs after unpublishing; all provider paths reject over-limit work before calls and concurrent reservations cannot oversubscribe.

## Phase 1 local results and progress

- Baseline: `57a26a083b4913aa58eaaa6405480212a138f14a`; same approved branch/worktree. Focused local code commits: `625ec43` (secure file delivery) and `de71a3a` (AI reservations); documentation follows separately. No schema migration, automatic data rewrite, asset deletion, new dependency/framework or competing viewer/AI pipeline.
- SEC-001 root causes: static byte delivery and public storage origins bypassed correct metadata permissions. `/uploads` now resolves authoritative references and reuses owner-or-public policy; generic 404 for private/unknown files, 401 for invalid bearer auth, safe 503 for storage faults. Cache prevention also covers errors. Symlinks/traversal/project mismatches fail closed.
- Compatibility trust boundary: uploaded images need `storage_path`; URL-only external media never establishes ownership. Managed-looking image URLs cannot claim orphan objects or deny the real owner's public assets. Ambiguous existing image rows require verified path backfill. Null-path model/revision compatibility is limited to configured legacy origins/buckets and upload-only rows. Files/history are not rewritten. See the M4 migration plan for the tested classification and production procedure.
- SEC-002 root causes: completion-only counting raced concurrent requests; comparison and legacy guidance bypassed limits; automatic retries/fallback could add unreserved work. Existing `AIUsageEvent` rows now reserve slots under a short database portfolio-row write lock and commit before provider operations. Provider work holds no quota lock. The same rows record outcomes; no duplicate completion events.
- Accounting: chat = one rolling-hour unit; chat roadmap = one hourly + one rolling-day unit; auto roadmap = one daily unit; guidance = one hourly + one daily unit; comparison atomically reserves two hourly units before either call. Failed attempts count. Known `not_attempted` configuration failures do not; validation/readiness/quota/no-op paths create no usage. Crashed/unknown `reserved` allocations conservatively count until their window expires. Legacy NULL statuses count. SDK retries and requested server-side fallback are disabled; explicit retries need fresh slots. Counts are not provider invoices; unknown token counts stay unknown.

### Phase 1 automated verification

| Check | Final local result |
|---|---|
| Backend full suite / coverage | **414 passed / 94.35%** (Phase 0: 327 / 94.21%) |
| Managed-file security tests | **66 passed**, including 54 access-matrix cases and orphan-claim/project-binding/backfill regressions |
| AI quota regression tests | **13 passed**, including six simultaneous independent sessions at a two-unit limit, in-flight denial, partial failures, guidance parity and pre-call rejection |
| Full backend Ruff / Python dependencies | Passed / `pip check` passed |
| Full frontend Vitest | **170 passed across 18 suites** (Phase 0: 164 / 17) |
| Focused STL / educational helpers | **9 passed**, included in the full total |
| Frontend lint / production build / npm dependency tree | Passed; same 11 existing lint warnings; bundle warning remains (~1.33 MB / 369 kB gzip) |
| CI static validation / whitespace | actionlint 1.7.7 passed; `git diff --check` passed |

Node **24.22.3** and Python **3.13** were used. The original M3 checkout's `node --test src/lib/stl.test.js` command was also attempted and fails with Vitest's missing-suite error: Phase 0 had already migrated that unchanged test file to Vitest. The approved RC instructions use the passing Vitest command above; this is an inherited command incompatibility, not a Phase 1 STL regression. The final committed-range whitespace check caught an extra EOF blank line in the new asset test, removed in a verification follow-up. No tests were removed/skipped or educational gates weakened. Two old integration assertions assumed anonymous private-file delivery; they now assert authenticated owner success **and** anonymous denial. The research retry assertion now requires zero retries. Actual GitHub Actions remains pending; PostgreSQL, real providers and Supabase/CDN behavior are not represented as live-qualified.

### Phase 1 browser evidence

Disposable data only: `/private/tmp/projectory-m5-phase1-browser.3ub8YB`, backend `127.0.0.1:8299`. Owner (`127.0.0.1:5299`), other account (`localhost:5299`) and anonymous (`127.0.0.1:5300`) use isolated origin storage. Registration/project creation/image/model selection, save and new-revision submissions used actual browser forms/handlers and network requests. In-place cache/expiry challenges used the existing frontend auth helpers; they are not keyboard/accessibility certification.

- Owner uploaded a blue sphere assembly (104,752-byte GLB) and orange torus-knot revision (210,104 bytes); both rendered in WebGL with correct historical selection and an uploaded image.
- Selected v1 STL: **175,084 bytes / 3,500 triangles**. v2: **410,284 bytes / 8,204 triangles**. Actual export handler Blob bytes were inspected while suppressing the synthetic download; binary lengths matched `84 + 50 × triangles`.
- Other authenticated and anonymous requests to all three private image/current/history URLs returned 404. Public current/history/image rendering passed for both sessions. Unpublishing restored denial for known URLs and the old share token, with `private, no-store`; the owner retained 200 access.
- In-place account switching, logout and an expired-claim UI challenge removed private canvases/images and displayed safe failures; owner login restored access. A pending STL export was cancelled on logout. The final restarted backend also rejected managed-URL image claiming with 400 while normal private/public viewing worked.
- Session loading/cancellation/stale responses, rejected auth and persisted-page restoration are covered by frontend regression tests. Genuine signed expired/invalid JWTs, missing/orphaned objects and storage failures are automated API tests. Supabase HTTP/provider behavior is mocked, not production evidence.

These are synthetic engineering meshes, not large real scan/device qualification. Already delivered bytes cannot be recalled. Existing bearer-token revocation/account-abuse hardening remains SEC-003; this phase does not add server-side logout revocation. Private-origin/CDN migration and PostgreSQL/concurrent large-model qualification remain release gates. Recommended Phase 2 remains the design system/navigation/product experience, only after separate authorization; none was started here.

### Exact Phase 1 file manifest and responsibilities

| Paths relative to repository | Purpose |
|---|---|
| `app/backend/app/storage.py` | Private-origin I/O, constrained legacy normalization, provenance/project/path checks, bounded reads |
| `app/backend/app/routers/assets.py` (new), `app/backend/app/main.py` | Authorized delivery and no-store/error policy instead of static serving |
| `app/backend/app/deps.py` | Invalid JWT subject handling without a 500 |
| `app/backend/app/schemas.py`, `app/backend/app/routers/projects.py` | Normalize managed output, reject URL-based ownership claims, preserve correct null-path revision identity |
| `app/backend/app/routers/career_chat.py` | Existing quota ledger reservation/finalization, database serialization and single-attempt chat/roadmap calls |
| `app/backend/app/routers/model_compare.py`, `app/backend/app/routers/guidance.py` | Shared pre-call capacity, two-model/partial-failure accounting, guidance parity |
| `app/backend/app/ai.py`, `app/backend/app/models.py` | Non-attempted failure metadata, disable unreserved retry/fallback; document existing ledger statuses (no schema change) |
| `app/backend/tests/test_managed_assets.py` (new), `app/backend/tests/test_storage.py` | File access/provenance/path/private-origin regressions and disposable backfill checks |
| `app/backend/tests/test_api.py`, `app/backend/tests/test_collaboration.py` | Preserve owner/history assertions while requiring private-file authorization |
| `app/backend/tests/test_ai_limits.py` (new), `app/backend/tests/test_career_research.py` | Shared budgets, contention/failure/rejection tests; zero-retry contract |
| `app/frontend/src/lib/api.js`, `app/frontend/src/lib/useManagedAsset.js` (new), `app/frontend/src/lib/useManagedAsset.test.jsx` (new) | Central header-auth fetch, auth/policy/focus/expiry/restoration invalidation, cancellation and Blob lifecycle tests |
| `app/frontend/src/components/ModelViewer/ModelViewer.jsx`, `app/frontend/src/components/ModelViewer/AssetImage.jsx` (new) | Reuse viewer/STL with authorized bytes, cache/resource cleanup, managed images and safe failures |
| `app/frontend/src/components/Projects/project.jsx`, `app/frontend/src/components/Projects/ProjectGallery.jsx`, `app/frontend/src/pages/Dashboard.jsx` | Apply the shared image loader to every managed-image display |
| `README.md`, `app/backend/README.md`, `AGENTS.md`, `milestones/m4/PRIVATE_MODEL_MIGRATION_PLAN.md`, `milestones/m5/DEPLOYMENT_CHECKLIST.md` | Actual behavior, accounting, compatibility, issue/progress evidence and unexecuted production gates |

## Phase 2 visual design system — local decisions and results

Starting commit: `bd7948a82dc35de11f258643e5e403db4d960259`, same branch/worktree. Phase 2 (shared styling, navigation, landing/auth, application-wide visual consistency) was separately approved; push, deployment and production changes remain unauthorized. No backend or dependency changes were made.

1. **Centralized tokens, existing architecture.** `index.css` defines color/space/radius/shadow/typography/focus/status/width/dark-theme custom properties; `App.css` maps legacy shared classes (`.banner`, `.box`, `.toggle`, `.team`) onto tokens. No CSS framework, component library or competing design system was added.
2. **Top navigation retained and hardened.** Compact top bar with brand lockup, active-route indicators, theme toggle and account actions; an accessible `aria-expanded`/`aria-controls` mobile menu replaces fixed-position anchors. A sidebar was rejected — four primary destinations fit a top bar and existing NavLink tests depend on the established labels/routes.
3. **Theme persisted in `localStorage`** (`theme` key; `app light|dark` class contract unchanged); a themed NotFound route catches unmatched paths.
4. **Shared states.** Loading (`role="status"`), error (`role="alert"`), empty and success states reuse tokenized alert classes; destructive actions use `.btn-danger`.
5. **Landing leads with student value** (showcase projects, revision iteration, career roadmaps); team attribution stays secondary. Auth pages gained visible labels, autocomplete attributes, password requirements hint and mode toggle copy while preserving every test-visible contract.
6. **Verification.** Real Playwright screenshots at 390/768/1280/1440px, both themes, before/after; zero horizontal overflow; keyboard `:focus-visible` ring verified; interactive browser checks confirmed secure image/model loading, revision switching, STL export bytes, theme persistence across navigation and menu close-on-route-change.

| Phase 2 area | Files |
|---|---|
| Tokens/base styles | `src/index.css`, `src/App.css` |
| Shell/navigation/footer/404/theme | `src/App.jsx`, `src/components/NavBar/Navbar.*`, `src/components/Footer/*` |
| Landing/auth | `src/pages/About.*`, `src/pages/Login.*`, `src/components/Forms/*`, `src/components/Team/*` |
| Application pages | `src/pages/{Dashboard,Portfolio,SharedPortfolio,Explore,Certificates,AccountSetup,CreateProject,Roadmap}.*` and related component CSS |
| Viewer/projects/chat/roadmap components | `src/components/{ModelViewer,Projects,Chat,Roadmap}/*` |
| Tests | `src/App.test.jsx` (new; theme, menu, 404) |

## Phase 3 project workspace — local decisions and results

Starting commit: `f1f39a137d62c7f8c5433d32397b28b0effe587c`. Projects are now first-class destinations; the Bob collaboration workflow was verified end-to-end in a real browser.

1. **One workspace for owners and permitted viewers.** `GET /projects/{id}` moved from owner-only to `_get_viewable_project` (public portfolio or owner; 404 otherwise) and returns `ProjectDetailOut` (`owner_name`, `share_token`, `is_owner`). Writes stay owner-only; no independent project visibility was added.
2. **`/projects/:id` route** renders banner metadata (owner, subject, date, technology tags), breadcrumb back to Explore and the creator's portfolio, overview, gallery, links, sticky viewer + revision sidebar (stacks on mobile), and feedback. Conventional projects render the same page single-column.
3. **Cards are entry points.** Portfolio and Explore cards carry a secure preview thumbnail, technology tags and an Open project link; the expand-to-preview behavior is preserved. Server-side search/filter is unchanged.
4. **Editor saves in stages.** Each upload/removal is tracked; metadata success with partial media failures navigates to the edit page with the exact failed steps named and server state reloaded — never a false full success. Model removal confirms that the whole revision history is deleted. Saving lands on the workspace. `technologies` already existed in the schema and is now editable; no migration was needed.
5. **Viewer controls.** Pan enabled, fit-to-model Reset view, fullscreen Expand, usage hint, accessible labels, retry for failed loads. Revision selection drives the viewed model; the current revision is marked selected on first load so viewed vs current stays unambiguous. Session-scoped authorized loading, cancellation and cleanup are unchanged.
6. **Browser verification (28 checks passed).** Owner uploaded revision v3 via the real form with a change note; a second student discovered the project via Explore, liked and commented; both persisted across refresh; anonymous public view, unpublish denial, owner-only actions, conventional projects, dark theme and 390/768px layouts all verified. Editor create flow lands on the new workspace.

**REV-003 concurrency note:** `version_label` defaults to `len(revisions) + 1` computed before commit; two simultaneous uploads could produce duplicate labels (no unique constraint). SQLite single-writer behavior narrows but does not close the window; a unique constraint or conditional insert is the durable fix and remains open.

## Phase 4 student profile — local decisions and results

Starting commit: `0a91a2859d12c2fdb730b04485586ae4f3d65ec1`. The student profile is now the foundation of the dashboard and portfolio identity; no schema migration was needed — all fields used already exist in the backend.

1. **Education integrity (PORT-001).** Degree and major are separate AccountSetup fields round-tripping to `Education.degree`/`Education.major` — previously major was concatenated into the degree string then saved as `null`, losing it. Graduation is now a year+month input stored as first-of-month (a documented storage convention); the year-only → fabricated `YYYY-05-31` mapping is gone. `graduation_date` precision reaching `build_portfolio_payload` is now exact to the month the student entered.
2. **Profile editing (UX-002).** Headline, bio and career interests (comma-separated, "Undecided" explicitly accepted) are editable in AccountSetup; all were already supported by `PortfolioUpdate` and `build_portfolio_payload`. `hasProfile` includes the new fields so partial historical profiles don't falsely reset to edit mode.
3. **Photo deferred honestly.** The profile-photo control was a local `URL.createObjectURL` preview that never persisted — a misleading affordance. It is replaced with an initials avatar until a secure managed-asset upload path exists; no insecure upload was shipped.
4. **Dashboard essentials.** Profile completion now measures essentials only — education, skills, career interests — and names the next missing step ("Next step: add your skills"), so optional certificates/experience/projects no longer count against the student. The overview shows headline and interests; education rows render "degree in major" with month-precision graduation; project cards link to the Phase 3 workspace.
5. **Portfolio identity.** The owner portfolio banner shows headline and career interests; the shared portfolio already rendered these and is unchanged.
6. **AI context contract.** `build_portfolio_payload` already carries education (school/degree/major/graduation/coursework), skills, experience, certificates, job preferences (roles/types only), projects and career interests — with name/email/location/photo/salary deliberately excluded. No prompt or provider changes; fixing the PORT-001 data loss means persisted fields now reach the context builder intact.
7. **Onboarding path.** Signup already routes to `/account/setup`, which opens in edit mode for brand-new accounts; every section is optional, verified with a new student who completed only education, skills and an "Undecided" interest.
8. **Verification.** 4 new focused tests (`AccountSetup.test.jsx`): separate degree/major rendering, major+month update round-trip, headline/bio/interests save payload, institution validation. Browser: new-student onboarding through save and dashboard; Maya's headline/bio/interests persisted across refresh and re-login; essentials-complete state; mobile 390px no-overflow; dark theme; workspace regression.

## Phase 5 personalized AI guidance — local decisions and results

Starting commit: `c646ff722760115eac18aeff276faebc12b929ba`. The existing AI stack (mock/anthropic/openai providers, evidence validation, proposal gating, comparison, quota reservation) was already honest and complete; this phase closed the context-accuracy and editability gaps rather than rewriting anything.

1. **Month-precision graduation in AI context.** `build_portfolio_payload` now emits `YYYY-MM`; the first-of-month storage convention can no longer be read by the provider as a confirmed graduation day. Verified live: gpt-4o-mini read "2028-05" as "graduate in May 2028".
2. **Experience is now editable.** The backend schema, API helpers and AI payload all supported experience entries, but AccountSetup exposed no section — a student could never give the AI the experience context it consumes. Added an optional Experience section (org, role, type incl. research, month-range, ongoing flag, description) following the existing SECTIONS sync pattern. Coursework is likewise editable per degree row and feeds the payload.
3. **PDF placeholder hidden.** The disabled "Export roadmap as PDF" control and its promise copy are removed from the Saved Roadmaps panel.
4. **Existing honesty preserved, not weakened.** Evidence labels, validation badges, unverified-proposal gating, comparison disclaimers, disabled-while-loading, and per-request quota reservation were already correct and are unchanged; no streaming/cancellation was simulated.
5. **Real-provider verification (AI-003, bounded).** `gpt-5-mini` (default `OPENAI_MODEL`) is unavailable to this account — the org is unverified; the error surfaces cleanly as `AIServiceError`, already tested behavior. Using the configured fallback `gpt-4o-mini` with the existing env key: 2 bounded calls, both succeeded — populated engineering profile (11.8s) produced project/major/experience-specific guidance; minimal undecided profile (7.2s) gave major-appropriate suggestions without inventing qualifications. No paid web-search calls were made (`openai_web_search` stays off). Remaining real-provider gap: `gpt-5-mini` and comparison pairs still need org verification or a different configured model — recorded, not hidden.
6. **Verification.** New backend test asserts payload keeps `major` and month-precision `graduation_date`. Browser: experience + coursework saved through the real form, roadmap page renders without the dead control, mock-provider chat responds, 390px no-overflow. 416 backend + 185 frontend tests pass.

## Phase 6 release qualification — local results

Starting commit: `1604844c8e015e0c01961ea51a8b37ad023c271b`.

1. **REV-003 fixed.** Concurrent `PUT /projects/:id/model` uploads could compute duplicate auto `vN` labels — verified live (test produced `v2`,`v3` collisions). Fix: `SELECT ... FOR UPDATE` on the project row (serializes on PostgreSQL; no-op on SQLite) + `uq_revision_label` unique constraint on `(project_id, version_label)` + one retry on `IntegrityError`/`OperationalError`, then a retryable 409. Existing labels untouched; `create_all` applies the constraint to new DBs — production DBs need `ALTER TABLE project_model_revisions ADD CONSTRAINT uq_revision_label UNIQUE (project_id, version_label)` (documented in the runbook; safe because no duplicates exist — verify first with a group-by query). New test `test_concurrent_model_uploads_get_distinct_versions` passes 6/6 runs.
2. **SEC-003 audit.** bcrypt hashing, expiring JWTs (24h), production refuses dev `SECRET_KEY`, 404-not-403 ownership probing, honest logout (stateless tokens — client deletion only, no server-side revocation — documented). Gaps recorded, not blocking for the demo: no login rate limiting (recommend provider/CDN-level limits or a narrow per-IP limiter before real onboarding), no token revocation list.
3. **Real-provider qualification (bounded).** OpenAI-only comparison pair `gpt-4o-mini` vs `gpt-4o` via `MODEL_COMPARE_PAIR`: both returned valid structured recommendations in 9.4s — comparison is qualifiable without Anthropic. `gpt-5-mini` remains blocked (org unverified).
4. **Blocked gates (no local environment).** PostgreSQL qualification — no disposable Postgres instance available on this machine (no docker/postgres binaries verified); the FOR UPDATE + constraint path is written for Postgres but unexercised. Production storage (Supabase) privacy inspection requires dashboard access. Remote CI/dashboard configuration requires user retrieval.
5. **Remaining real-provider items** not exercised this session: paid web-search evidence retrieval (`openai_web_search` off), structured roadmap generation against the real provider, quota-exhaustion against real provider. Mock-path coverage for all of these exists in the suite.

## Phase 7A deployment preparation — procedures only, nothing executed against production

1. **PostgreSQL qualification.** No local Postgres/Docker exists on this machine, so a `backend-postgres` CI job was added to `.github/workflows/tests.yml`: a disposable `postgres:16` service container, `TEST_DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/careergps_test`, same 417-test suite (covers schema init, auth, profile, projects, revisions incl. `test_concurrent_model_uploads_get_distinct_versions`, engagement, roadmaps, AI quota reservation/concurrency, rollback). Gate passes only when that job is green on the pushed PR — not before.
2. **uq_revision_label migration (reviewed, not executed).** Pre-check: `SELECT project_id, version_label, count(*) FROM project_model_revisions GROUP BY 1,2 HAVING count(*)>1;` — must return empty (custom labels like "v3" are preserved; the constraint covers all labels). Backup: `pg_dump` first. Apply inside a transaction during low traffic: `BEGIN; ALTER TABLE project_model_revisions ADD CONSTRAINT uq_revision_label UNIQUE (project_id, version_label); COMMIT;` — takes an ACCESS EXCLUSIVE lock briefly; table is small. Verify: `\d project_model_revisions` shows the constraint; run two concurrent uploads and confirm the second retries/409s rather than duplicating. Rollback: `ALTER TABLE project_model_revisions DROP CONSTRAINT uq_revision_label;` — never needed for correctness. **Compatibility caveat:** the *old* deployed backend has no retry logic — under the new constraint, a concurrent upload on old code would fail with an unhandled 500. Mitigation: the constraint only errors under true concurrency (rare), and deployment order is new-backend-first; the safer sequence is deploy new backend → apply constraint → deploy frontend.
3. **Storage qualification procedure.** Inspect Supabase dashboard → Storage: confirm bucket (from `SUPABASE_BUCKET` config) is **private** (public toggle off), policies deny anon reads, list objects under `projects/*/models/` and `projects/*/images/` prefixes for inventory. Read-only check: try an unauthenticated `GET https://<project>.supabase.co/storage/v1/object/public/<bucket>/<path>` on one object — must 400/404. App-level checks already verified in the suite (unauthorized asset GET → 401/404, unpublish → denial). Backfill need: any DB rows with URL-only assets lacking `storage_path` — query `SELECT count(*) FROM project_images WHERE storage_path IS NULL` (and same on `project_model_revisions`); nonzero → run the documented backfill before flipping storage backends.
4. **Auth mitigation recommendation (SEC-003).** Accepted-with-mitigation: Render sits behind a proxy — add a per-IP login limit via the platform's rate limiting or a narrow dependency-free limiter keyed on `X-Forwarded-For` (trusted proxy) at `/auth/login` and `/auth/signup`, e.g. 10 attempts/5 min/IP with generic 429s (shared student networks tolerated, no lockouts). Recommended `ACCESS_TOKEN_EXPIRE_MINUTES=480` in production; server-side revocation remains a documented non-feature.
5. **Real-provider remaining items.** `OPENAI_MODEL=gpt-4o-mini` + `MODEL_COMPARE_PAIR=openai:gpt-4o-mini,openai:gpt-4o` verified against implementation (both legs produced valid structured output). Not run: paid `OPENAI_WEB_SEARCH` evidence calls and real roadmap generation — deferred to the authorized post-deploy smoke test; the Phase 6 robotics-course divergence (ME 450 vs ME 445) remains *unverified claims* until a web-search-qualified run validates them.
6. **Dashboard inspection checklist for the owner** (no secrets needed):
   - Render → service → Settings: runtime env, branch, auto-deploy on/off, `DATABASE_URL` host/engine version (PostgreSQL version), `ENVIRONMENT`, health-check path. Why: deploy ordering + PG version.
   - Vercel → project → Settings → Git: connected repo/branch, framework, env var names present (values never needed). Why: which project is authoritative.
   - Supabase → Storage: bucket name, public/private flag, policies; Database → table sizes. Why: storage gate.
   - GitHub → repo: open PRs + target branches, branch protection on `dev`/`main`, Actions secrets names present. Why: PR/CI plan.
   - OpenAI → Settings → Organization: verification status; Billing → limits. Why: unblocks `gpt-5-mini` or confirms `gpt-4o-mini` config.
7. **Prepared PR (description in the next section below)**: `m5/integration-rc` @ `d9b1616` → `dev`; do not push until dashboards confirm auto-deploy safety.
8. **Rollback rule:** never roll back to a backend predating Phase 1 managed-asset auth while student assets exist — maintenance-page pause is the secure fallback.
9. **Login-mitigation and shortened-token config noted above; no code change shipped** (platform-level rate limiting is the narrow fix).

### Prepared pull request description

Title: `M5 integration: project workspace, profiles, personalized AI, security hardening`

Body: 117-file integration of Phases 0–6 — managed-file authorization, private storage, design system, `/projects/:id` workspace, discovery/collaboration, profile/onboarding integrity, AI context accuracy + evidence honesty, revision concurrency fix. Tests: 417 backend (~94% cov) + 185 frontend + new Postgres CI job. Migration: `uq_revision_label` (procedure above). Config: `AI_PROVIDER=openai`, `OPENAI_MODEL=gpt-4o-mini`, `MODEL_COMPARE_PAIR=openai:gpt-4o-mini,openai:gpt-4o`, real `SECRET_KEY`, short token lifetime recommended. Gates still open before onboarding: Supabase privacy verification, Postgres CI green, real-provider smoke, login rate limiting decision.

## Reproducible verification

See root README and AGENTS.md for commands and environment safety. Use Python 3.13 in a fresh `.venv`; select the package-pinned Node before a clean `npm ci --engine-strict`.

From `app/backend`:

```bash
.venv/bin/python -m pip check
.venv/bin/python -m ruff check .
env -u TEST_DATABASE_URL .venv/bin/python -m pytest -q --cov=app --cov-report=term-missing --cov-fail-under=85
```

From `app/frontend`:

```bash
node --version
npm ci --engine-strict
npm ls --all
npm run test:run
npm run test:run -- src/lib/stl.test.js src/lib/educational.test.js
npm run lint
npm run build
```

The focused nine-test command is supplementary; it must never replace the complete suite. Backend tests drop/recreate tables only in their disposable database. Never supply a real/shared `TEST_DATABASE_URL`. `careergps.db` and existing uploads must be preserved.

### Local results

- Clean frontend dependency install with Node 24.22.3: passed; no dependency-engine warnings. Lockfile resolution unchanged apart from root engine metadata.
- Complete frontend: **17 suites, 164 tests passed** (the previous 162 cases plus two explicit component rejection-state cases). No skipped/excluded suites added.
- Focused STL/educational helpers: **2 suites, 9 tests passed**.
- Fresh Python 3.13 environment using existing development requirements: install and `pip check` passed.
- Backend: **327 passed; 94.21% coverage**, above the unchanged 85% threshold.
- Full backend Ruff, including tests/scripts: passed after the fixture import adjustment.
- Frontend lint: exit 0, 11 existing unused-import/parameter warnings retained rather than making unrelated product edits.
- Frontend production build: passed; existing large-bundle warning remains (about 1.33 MB minified / 368 KB gzip JS).
- CI static validation: actionlint 1.7.7, downloaded from its official release and checked against the published SHA-256, passed. This is not execution of GitHub Actions.
- **Actual remote Actions results remain pending** until a push/PR is separately approved.
- Browser/API verification used disposable local data and mock AI, never real students or provider inference; results below are targeted smoke checks, not full E2E certification.

### Targeted browser results

Services ran only on loopback ports 5199/8199, using a fresh synthetic SQLite database and upload directory outside every application checkout. Browser form handlers/network requests were exercised through DOM-driven interactions because the accessibility action provider failed; no full keyboard/accessibility or normal phone/tablet/desktop matrix is claimed.

| Check | Result / evidence type |
|---|---|
| Registration, logout, returning login | Passed through actual browser forms/navigation with one synthetic account |
| Dashboard/profile/project navigation | Passed; saved synthetic identity and edited project appeared |
| Project creation and editing | Passed through actual editor form submissions; edited title persisted |
| Profile/readiness data setup | API fixtures only, not a profile-editor usability test |
| First model upload | API fixture: self-contained synthetic glTF triangle |
| New revision | Passed through existing browser revision file input/form; v2 and its note appeared, v1 retained |
| Real model rendering and history | WebGL triangle visibly rendered; v1 selection showed selected state with canvas/export control intact; screenshot captured |
| Actual viewer STL export | Browser export handler produced a 134-byte binary STL with one triangle from selected v1; download intercepted only to inspect the Blob, with expected `84 + 50 * triangles` length |
| Likes/comments | Browser handlers saved a like and comment; both remained after navigating to Explore |
| Publishing and public sharing | Browser visibility switch saved Public; after logout the shared portfolio/project, model and both revisions rendered anonymously |
| Chat before readiness | Input enabled; actual send received mock reply before adding profile fields |
| Comparison | Existing control remained present; no real model inference performed |
| Unverified proposal | Explicitly seeded legacy synthetic draft, not generated verified output: Approve disabled, explanatory notice present, direct API approval returned 409, browser Reject saved Rejected |
| Progress | Owner API seeded an explicitly manual synthetic roadmap at 50%; browser checkbox saved 100%; 100% remained after logout/login |

The manual roadmap and legacy draft were controlled fixtures, not claims of successful AI generation/verified approval. Real-provider tests and approval of an actually researched roadmap remain outside Phase 0. No full upload/performance/device certification or cross-account browser authorization matrix is claimed. At the end of Phase 0, private-file exposure remained SEC-001; the subsequent Phase 1 implementation/results are recorded above.

Existing backend requirement ranges remain in place; this is not a new fully locked Python dependency graph. A clean install tests the resolved environment, not live-provider factual accuracy. `npm ls --all` may list absent optional platform/browser/coverage peers; no required dependency errors are acceptable.

## Phase 0 issue register / progress

Statuses below preserve the December 3 audit IDs. Implementation of deferred items requires the relevant phase approval.

| Issue | Priority | Status / acceptance |
|---|---|---|
| INT-001 integrated baseline | P0 | Locally integrated; pending final Phase 0 review and separately authorized GitHub integration |
| QA-001 runner/approval fixtures | P0 | Locally resolved: all 17 suites pass; verified/false/missing flags covered without weakening safeguards |
| QA-002 supported Node / CI | P0 | Local runtime/install/configuration resolved; remote Actions execution pending |
| SEC-001 private uploaded files/history | P0 | **Locally resolved/verified in Phase 1**; production closure blocked on private-origin/CDN, legacy inventory and deployed matrix verification |
| SEC-002 all billable routes limited | P0 | **Locally resolved/verified in Phase 1**; shared atomic reservations, two-slot comparison, guidance parity; PostgreSQL/real-provider operational qualification still pending |
| DEP-001 production behind development | P0 | Open; no deployment authorized; prove release SHA and frontend/backend compatibility later |
| DEP-002 unsafe release/storage advice | P1 | Documentation corrected in Phase 0; operational storage and rollback validation still required in Phase 1/release |
| DEP-003 canonical provider projects/settings | P1 | Open: confirm dashboards, deployment branches, existing URL, environment and permissions without exposing values |
| UX-001 auth mode; UX-004 not-found | P1 | **Locally resolved in Phase 2**: distinct login/signup modes with labels/hints; themed catch-all not-found route tested |
| UX-002 profile/context fields; PORT-001 education preservation | P1 | **Locally resolved in Phase 4**: degree/major separate fields, month-precision graduation, headline/bio/interests editable; persisted fields reach `build_portfolio_payload` intact. Profile photo upload deferred — needs a secure managed-asset path; initials avatar shown meanwhile |
| UX-003 actionable dashboard; UI-001 design consistency | P1 | **Locally resolved in Phases 2 and 4**: centralized tokens/shell across all pages; essentials-based completion with named next step, headline/interests overview, workspace links |
| PROJ-001 workspace; PROJ-002 metadata/previews | P1 | **Locally resolved in Phase 3**: /projects/:id workspace for owners and permitted viewers; card previews, tags, Open links; conventional projects supported |
| PROJ-003 partial saves | P1 | **Locally resolved in Phase 3**: staged saves report exact failed steps and route to the edit page with server state reloaded |
| REV-001 history deletion; REV-002 viewed revision | P1 | **Locally resolved in Phase 3**: remove-model confirms full history deletion; selected vs current indicators and accurate selection verified across upload/refresh |
| 3D-001 controls/states; 3D-002 format validation | P1 | **Locally resolved in Phase 3**: pan/reset/expand controls, retry, consistent .glb/.gltf handling; device/multi-touch breadth not qualified |
| AI-001 evidence labels; AI-002 approved-roadmap status | P1 | **Locally verified in Phase 5**: field-specific validation badges, unverified-proposal gating and honest roadmap statuses already implemented and preserved; PDF placeholder hidden |
| AI-003 real provider verification | P1 | **Partially resolved in Phase 5**: real `gpt-4o-mini` calls verified personalized context end-to-end; default `gpt-5-mini` blocked by unverified org — needs org verification or model change before release |
| QA-003 real-browser regression | P1 | Targeted smoke only in Phase 0; full multi-account/device/WebGL E2E qualification remains open |
| ARCH-001 large AI router | P2 | Deferred; selective extraction only with protected contracts, no broad restructuring |
| PERF-001 bundle/images | P2 | Open, measured build-size warning; runtime optimization deferred |
| REV-003 upload concurrency | P2 | **Locally resolved in Phase 6**: project-row FOR UPDATE + `uq_revision_label` constraint + retry/409; duplicate-label race reproduced then eliminated. Requires the documented `ALTER TABLE` on existing Postgres DBs |
| SEC-003 session/account abuse hardening | P2 | Audited in Phase 6: hashing/JWT/secret-guard/404-probing verified; login rate limiting and server-side revocation documented as the residual pre-onboarding items |
| AI-004 comparison persistence/presentation | P2 | Proposed/deferred, not a reason for another recommendation pipeline |
| COL-001 revision-scoped comments | P2 | Proposed/deferred; current comments remain project-wide |
| 3D-003 side-by-side/synchronized camera | P2 | Proposed/deferred; reuse viewer core if approved |

| 3D-004 geometric change detection | P3 | Deferred; not implemented and must not be claimed |

## Current production evidence and limitations

The December 3 audit observed the existing Vercel URL and a Render backend with 32 API paths and no newer career/engagement/revision endpoints. The frontend bundle referenced the expected Render address but lacked corresponding development feature markers. Health returned 200 after an earlier 503; no cause was established. Exact deployed SHAs, dashboard settings, database target, bucket policy, and live providers were not authenticated/verified. Do not treat this historical observation or a liveness response as release approval.

## Phase 1 local gates and remaining production gates

- [x] Protect managed images/current/history with authoritative references and owner-or-public delivery, including supported legacy forms; ambiguous URL-only images fail closed.
- [x] Preserve `Portfolio.is_public`; old tokens cannot override unpublishing.
- [x] Require private origins, header authentication and no-store responses; no static mount, JWT query strings or signed delivery URLs.
- [x] Verify the local access matrix, orphan/provenance/path/error regressions, browser viewing and STL compatibility.
- [x] Enforce shared pre-call quotas across chat, roadmaps, comparison and legacy guidance, including concurrency/partial failures.
- [ ] Qualify actual PostgreSQL, Supabase private-origin/CDN behavior, legacy production inventory, large-model concurrent load and deployed old URLs.
- [ ] Obtain separate push/deploy/production configuration or backfill approval; run actual remote CI and the deployed matrix before real onboarding.

UUIDs are not authorization. Backend delivery was selected instead of signed URLs to avoid a bearer-link revocation window. The [implemented storage/migration plan](../m4/PRIVATE_MODEL_MIGRATION_PLAN.md) describes actual local behavior and explicitly unexecuted production actions, not blanket migration authorization.

## GitHub integration steps — require separate approval

1. Review local `m5/integration-rc`, its provenance, focused follow-up commits, and the complete diff from `origin/dev`.
2. After explicit push approval, push only the candidate branch and open a PR targeting `dev`.
3. Run and inspect actual backend/frontend Actions jobs; local actionlint is not a substitute. Verify provenance of PR #25/#31/#32 through commit ancestry.
4. Request relevant teammate review, especially Obaidullah for safeguards and Ian for tests/runtime compatibility.
5. After explicit remote-merge approval, merge the reviewed candidate preserving source ancestry. Reconcile PR #25/#31/#32 based on included commits and GitHub base relationships; do not close #25 as stale or merge an input twice. PR #32 targets Ian's branch, so GitHub may require manual status reconciliation after all content is integrated into dev.
6. Continue subsequent approved M5 work from the integrated development baseline. Do not release Phase 0 directly to main/production while security gates remain open.

## Required production configuration verification — later approval

| Setting/control | Required check |
|---|---|
| Render/Vercel production branches and canonical projects | Confirm actual dashboard/project linkage; do not assume two preview projects are redundant |
| Node runtime | Use the frontend package pin for CI/local builds; verify Vercel build runtime satisfies it before promotion |
| `ENVIRONMENT=production`, `SECRET_KEY` | Guard enabled, strong server-side secret; do not disable the guard to fix startup |
| `DATABASE_URL` | Correct durable Supabase PostgreSQL target; compatibility and private backup checked |
| `ALLOWED_ORIGINS`, `FRONTEND_URL`, `PUBLIC_API_URL` | Correct canonical frontend/backend, no accidental test API |
| Supabase backend settings | Correct private managed storage and server-only key; source declarations do not prove live policy |
| AI provider/model/key/research settings | Verify capability, actual configured provider, quotas, latency/failure behavior; no secrets in logs |
| `VITE_API_URL` | Existing backend URL selected at frontend build time; never embed backend secrets |

## Safe release sequence — not authorized in Phase 0

1. Approve an immutable RC only after Phase 1 and later product/regression gates pass.
2. Test additive migrations/schema and semantic compatibility against disposable/staging PostgreSQL. Back up production privately before an authorized change.
3. Verify secure storage delivery and previously known URL denial on staging, including storage/CDN origin behavior.
4. Confirm actual auto-deploy settings before any branch merge. Coordinate backend-first compatible deployment and frontend promotion; independent auto-deploys are not a sequencing mechanism.
5. With separate approval, deploy the compatible backend, verify liveness plus database/storage/API behavior, then promote the frontend to the existing Vercel URL.
6. Verify deployed SHAs and required endpoint contracts rather than a brittle fixed path count or bundle substring alone.
7. Smoke-test signup/login, profile, project/edit/upload, old revisions, sharing/unpublishing, two-account feedback, chat/comparison, verified draft approval/rejection, and persistent progress.
8. Real AI evidence must include inspectable output/sources, not a provider label alone. A 503 is not proof that keys are missing; investigate the actual sanitized error.
9. Begin genuine six-person onboarding only after privacy and release acceptance.

## Secure rollback

- Record known-secure compatible Render/Vercel deployment IDs before release; get explicit rollback authorization.
- Keep storage private. Never flip a bucket public or restore unauthenticated private-file serving to recover availability.
- Prefer a known secure compatible version or temporary unavailable asset state over exposure.
- Additive schema changes are not automatic semantic rollback safety: account for storage URLs, verification flags, frontend/backend contracts, and progress semantics.
- Restore data only with explicit approval and a reviewed plan; no automatic drops, object deletion, or database rollback.

## Final demo polish (commit 3db4529)

### Schema change — revision-scoped feedback (second required migration)
`project_comments` gains two nullable columns:
- `revision_id INTEGER NULL REFERENCES project_model_revisions(id) ON DELETE SET NULL` (+ index)
- `component VARCHAR(120) NULL`

Nullable `revision_id` = general project discussion; populated = feedback on that revision.
Existing comments are unaffected — no data migration, no renaming.

**Production migration (additive, run AFTER new backend deploy):**
```sql
ALTER TABLE project_comments
  ADD COLUMN revision_id INTEGER
    REFERENCES project_model_revisions(id) ON DELETE SET NULL,
  ADD COLUMN component VARCHAR(120);
CREATE INDEX ix_project_comments_revision_id ON project_comments(revision_id);
```
Ordering: `uq_revision_label` and this ALTER are independent and both
old-code-safe (old code ignores the constraint and the new columns), but
new-backend-first remains the required order per the Phase 7A runbook.
Rollback: `DROP INDEX`, `ALTER TABLE ... DROP COLUMN` (loses only the metadata).

**Deletion semantics (verified by test):**
- Deleting model history (`DELETE /projects/{id}/model`) SET NULLs `revision_id`:
  revision feedback is preserved and falls back to general discussion. No
  foreign-key errors on SQLite or PostgreSQL (both enforce FKs).
- Deleting a project cascades comments via existing `project_id`/`portfolio_id`
  CASCADE FKs.
- Comment deletion unchanged: author or project owner only, 404 for others.

### AI loading states
`.chat-loading` indeterminate panel (spinner + operation-specific copy,
`role="status"`) for: roadmap generation, model comparison, ordinary chat.
Driven directly by existing request booleans — no fabricated stages/progress.

### Deployment handoff (Ali, Nuradil, Ian)
1. **Render (backend):** env vars per §7A.6 — `DATABASE_URL` (Postgres),
   `SECRET_KEY` (real), `STORAGE_BACKEND=supabase`, `PUBLIC_API_URL`,
   `allowed_origins`, `AI_PROVIDER=openai`, `OPENAI_MODEL=gpt-4o-mini`,
   `MODEL_COMPARE_PAIR=openai:gpt-4o-mini,openai:gpt-4o`, `OPENAI_API_KEY`.
   Deploy backend FIRST, then apply both migrations, then Vercel frontend.
2. **Migrations:** pg_dump → duplicate-check for `uq_revision_label` → apply
   constraint → apply comments ALTER → verify `\d` + API smoke.
3. **Vercel:** correct repo/branch, `VITE_API_URL`/equivalent env, SPA rewrites.
4. **Supabase:** bucket private (anon GET must fail), policy review, backfill
   legacy `storage_path IS NULL` records.
5. **Postgres CI:** `backend-postgres` job runs on push — must go green.
6. **AI smoke:** one real chat + comparison call post-deploy.
7. **Auth abuse:** rate-limit `/auth/login`+`/auth/signup` at platform level,
   `ACCESS_TOKEN_EXPIRE_MINUTES=480` — decision required before onboarding.
8. **Acceptance tests post-deploy:** login → portfolio → workspace → revision
   feedback → AI guidance → roadmap; private-asset denial probe.
