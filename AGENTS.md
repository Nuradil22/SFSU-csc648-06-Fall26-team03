# Local verification

- Phase 0 candidate: `m5/integration-rc`, based on `origin/dev@fc9e2e5`; provenance and progress are recorded in `milestones/m5/DEPLOYMENT_CHECKLIST.md`. Use the approved integration checkout, not the outdated M3 branch. Preserve other worktrees and their uncommitted changes. No push, remote merge, deployment, or Phase 1 implementation without approval.
- Frontend runtime: Node `24.22.3` LTS, pinned in `app/frontend/package.json` (`engines.node`); CI reads that same value. Use this runtime before `npm ci`.
- Frontend: from `app/frontend`, run `npm run test:run`, `npm run test:run -- src/lib/stl.test.js src/lib/educational.test.js`, `npm run lint`, and `npm run build`. All frontend tests use Vitest; do not invoke these files with `node --test`. Do not exclude suites or weaken educational gates to fix integration tests.
- Backend lint/dependencies: from `app/backend`, run `.venv/bin/python -m ruff check .` and `.venv/bin/python -m pip check`. Ruff covers application code, tests, and scripts; preserve imported pytest fixture registration when adjusting test imports.
- Backend: use `app/backend/.venv`; install the pinned `requirements-dev.txt` before running tests. From `app/backend`, run `env -u TEST_DATABASE_URL .venv/bin/python -m pytest -q` to use the disposable test SQLite database. The test suite drops/recreates tables: never point `TEST_DATABASE_URL` at an existing database.
- Local application database: `app/backend/careergps.db`. Preserve existing data.
- Portfolio-wide visibility already uses authenticated GET/POST/DELETE `/portfolio/me/share`; public `/projects` filters `Portfolio.is_public`. Do not introduce independent project visibility state.
- Uploaded models are displayed by the shared `ModelViewer` component. STL export uses the loaded GLTF scene, not the viewer's lights or controls. STL is a unitless triangle mesh, not parametric CAD.
- Local `/uploads` is currently static file serving; hiding a portfolio does not revoke previously known uploaded-file URLs.
