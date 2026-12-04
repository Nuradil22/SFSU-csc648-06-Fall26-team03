# M5 Integration, Progress, and Deployment Gates

Updated December 3, 2026. **Phase 0 is implemented and verified locally, pending review. No push, remote merge, deployment, production environment/data/storage change, or Phase 1 implementation is authorized.** This existing checklist is the lightweight source of integration decisions, issue status, verification evidence, and future release gates.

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

The manual roadmap and legacy draft were controlled fixtures, not claims of successful AI generation/verified approval. Real-provider tests and approval of an actually researched roadmap remain outside Phase 0. No full upload/performance/device certification or cross-account browser authorization matrix is claimed. Known private-file exposure remains SEC-001, unchanged.

Existing backend requirement ranges remain in place; this is not a new fully locked Python dependency graph. A clean install tests the resolved environment, not live-provider factual accuracy. `npm ls --all` may list absent optional platform/browser/coverage peers; no required dependency errors are acceptable.

## Phase 0 issue register / progress

Statuses below preserve the December 3 audit IDs. Implementation of deferred items requires the relevant phase approval.

| Issue | Priority | Status / acceptance |
|---|---|---|
| INT-001 integrated baseline | P0 | Locally integrated; pending final Phase 0 review and separately authorized GitHub integration |
| QA-001 runner/approval fixtures | P0 | Locally resolved: all 17 suites pass; verified/false/missing flags covered without weakening safeguards |
| QA-002 supported Node / CI | P0 | Local runtime/install/configuration resolved; remote Actions execution pending |
| SEC-001 private uploaded files/history | P0 | **Open, Phase 1 gate**: known private image/current/history URLs must fail for anonymous/non-owner; owner/public viewer must work |
| SEC-002 all billable routes limited | P0 | **Open, Phase 1 gate**: apply consistent pre-call quotas to comparison and legacy guidance as well as chat/roadmaps |
| DEP-001 production behind development | P0 | Open; no deployment authorized; prove release SHA and frontend/backend compatibility later |
| DEP-002 unsafe release/storage advice | P1 | Documentation corrected in Phase 0; operational storage and rollback validation still required in Phase 1/release |
| DEP-003 canonical provider projects/settings | P1 | Open: confirm dashboards, deployment branches, existing URL, environment and permissions without exposing values |
| UX-001 auth mode; UX-004 not-found | P1 | Deferred to shared navigation phase; no cosmetic/product change in Phase 0 |
| UX-002 profile/context fields; PORT-001 education preservation | P1 | Open for profile phase; preserve major/coursework/dates and remove false persistence affordances |
| UX-003 actionable dashboard; UI-001 design consistency | P1 | Deferred; reuse readiness and shared styling, no rewrite |
| PROJ-001 workspace; PROJ-002 metadata/previews | P1 | Deferred; compose existing project features and preserve conventional projects |
| PROJ-003 partial saves | P1 | Open: failure/retry must not duplicate or silently discard saved data |
| REV-001 history deletion; REV-002 viewed revision | P1 | Open: explicit destructive scope and accurate selection after upload/reopen/refresh |
| 3D-001 controls/states; 3D-002 format validation | P1 | Open: consistent supported formats, safe validation, loading/retry/reset and device checks |
| AI-001 evidence labels; AI-002 approved-roadmap status | P1 | Open: field-specific evidence/limits and honest legacy roadmap status without lost progress |
| AI-003 real provider verification | P1 | Pending, intentionally outside Phase 0; inspect actual artifacts after budget/configuration approval |
| QA-003 real-browser regression | P1 | Targeted smoke only in Phase 0; full multi-account/device/WebGL E2E qualification remains open |
| ARCH-001 large AI router | P2 | Deferred; selective extraction only with protected contracts, no broad restructuring |
| PERF-001 bundle/images | P2 | Open, measured build-size warning; runtime optimization deferred |
| REV-003 upload concurrency | P2 | Open risk; verify version/current-pointer behavior before changing worker topology |
| AI-004 comparison persistence/presentation | P2 | Proposed/deferred, not a reason for another recommendation pipeline |
| COL-001 revision-scoped comments | P2 | Proposed/deferred; current comments remain project-wide |
| 3D-003 side-by-side/synchronized camera | P2 | Proposed/deferred; reuse viewer core if approved |
| SEC-003 session/account abuse hardening | P2 | Open; deliberate review, no Phase 0 auth rewrite |
| 3D-004 geometric change detection | P3 | Deferred; not implemented and must not be claimed |

## Current production evidence and limitations

The December 3 audit observed the existing Vercel URL and a Render backend with 32 API paths and no newer career/engagement/revision endpoints. The frontend bundle referenced the expected Render address but lacked corresponding development feature markers. Health returned 200 after an earlier 503; no cause was established. Exact deployed SHAs, dashboard settings, database target, bucket policy, and live providers were not authenticated/verified. Do not treat this historical observation or a liveness response as release approval.

## Mandatory Phase 1 gates — not implemented here

- [ ] Protect managed images, current models, and every historical revision, including known/legacy object URLs.
- [ ] Keep `Portfolio.is_public` authoritative; old share tokens cannot override unpublishing.
- [ ] Use a private storage origin and authorized delivery; do not put JWTs in URLs.
- [ ] Validate owner/private, anonymous/non-owner denial, public sharing, traversal/orphans, cache/CDN behavior, viewer and STL compatibility.
- [ ] Close quota gaps for comparison and legacy guidance before real-provider use.
- [ ] Obtain approval for implementation and any production storage/configuration action separately.

UUIDs are not a mitigation. Short-lived signed URLs have a revocation window, not immediate revocation. The [corrected storage plan](../m4/PRIVATE_MODEL_MIGRATION_PLAN.md) is a design proposal, not executed migration instructions.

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
