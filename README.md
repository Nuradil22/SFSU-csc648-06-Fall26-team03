# CSC 648 Section 06 Team 03

## Project Overview

This repository contains Team 03's CSC 648 Software Engineering project. Milestone 0 establishes the team's GitHub workflow, software stack, remote deployment, database connection, About page, and documentation. The specific Career Path application concept has not been finalized; product-specific and AI features are planned for later milestones.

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

- **Frontend:** React with Vite
- **Backend:** Python with FastAPI
- **Database:** PostgreSQL hosted through Supabase
- **Frontend Hosting:** Vercel
- **Backend Hosting:** Render
- **Version Control:** Git and GitHub
- **AI:** OpenAI / Anthropic LLMs (career chatbot, roadmap generation, two-model comparison); `mock` provider for local dev

## Repository Structure

```text
SFSU-csc648-06-Fall26-team03/
├── app/
│   ├── frontend/       # React/Vite frontend
│   └── backend/        # Python/FastAPI backend
├── milestones/
│   └── m0/             # Milestone 0 documentation
├── README.md
├── render.yaml
└── .gitignore
```

## Deployment

- **Frontend:** https://sfsu-csc648-06-fall26-team03.vercel.app/
- **Backend:** https://careergps-backend-n1uj.onrender.com/
- **API documentation:** https://careergps-backend-n1uj.onrender.com/docs
- **Health endpoint:** https://careergps-backend-n1uj.onrender.com/health

## Local Setup

Requirements: **Python 3.11+** and **Node 20+** (Vite 8 will not start on older Node).

You must run **two processes at once**: the backend on port 8000 and the frontend on port 5173. Start the backend first — every frontend page calls it.

### 1. Backend (port 8000)

macOS / Linux:

```bash
cd app/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Windows (PowerShell):

```powershell
cd app\backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

No `.env` file is needed to boot. Defaults: local SQLite (`app/backend/careergps.db`), local file storage (`app/backend/uploads/`), and mock AI.

Health checks (should all return data):

- `http://localhost:8000/health` → `{"status":"ok"}`
- `http://localhost:8000/docs` → interactive API docs (45 endpoints)
- `http://localhost:8000/projects` → public project list

### 2. Frontend (port 5173)

Same on macOS and Windows:

```bash
cd app/frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. The app calls `http://localhost:8000` by default; to use a different API, copy `app/frontend/.env.example` to `app/frontend/.env` and set `VITE_API_URL`. Do **not** point `VITE_API_URL` at the deployed Render API for M4/M5 work — production is older than `dev` and lacks the `/career/*`, likes, comments, and revisions endpoints.

Other commands: `npm run lint`, `npm run build`, `npm run preview`, `node --test src/lib/stl.test.js`.

### Mock AI vs real AI

- **Mock (default):** no keys needed. `POST /career/chat`, `/career/compare`, and roadmap generation return deterministic rule-based content instantly. Right choice for UI work and demos that don't need live answers.
- **Real AI:** copy `app/backend/.env.example` to `app/backend/.env` and set:
  - `AI_PROVIDER=openai`, `OPENAI_API_KEY=<key>`, `OPENAI_MODEL=gpt-5.1`
  - `OPENAI_WEB_SEARCH=true` for source-verified recommendations (billed per search)
  - `MODEL_COMPARE_PAIR=openai:gpt-5.1,openai:gpt-4o-mini` for the two-model comparison
- Note: `/career/*` endpoints return **409 until the portfolio is complete** (school+degree, ≥3 skills, ≥1 job preference or career interest, ≥1 project or experience). Check `GET /career/readiness` for what's missing.

### Troubleshooting "Failed to fetch" / network errors

1. **Backend not running** — the most common cause. `curl http://localhost:8000/health`; if it fails, start the backend (step 1).
2. **Wrong URL/port** — the frontend must call the same port the backend bound to. Check `.env` for a stale `VITE_API_URL`.
3. **Wrong branch** — run `git branch --show-current`. M4 features only exist on `dev` / `feature/m4-integration`. `main` and old feature branches are missing whole endpoints (404s, not crashes).
4. **Don't use the production API locally** — it is pre-M4; `/career/*` returns 404 there.
5. **Dependencies** — rerun `npm ci` (frontend) and `pip install -r requirements.txt` after pulling; `openai` was added in M4.
6. **Port in use** — pick another backend port and set `VITE_API_URL` to match. Any localhost port passes CORS; LAN IPs do not.
7. **Versions** — `node --version` ≥ 20, `python3 --version` ≥ 3.11.

## Environment Variables

Frontend (Vite build-time):

- `VITE_API_URL` — backend base URL (default `http://localhost:8000`)

Backend (`app/backend/.env`, see `.env.example` for the full annotated list):

- Core: `ENVIRONMENT`, `DATABASE_URL`, `SECRET_KEY`, `ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `ALLOWED_ORIGINS`, `FRONTEND_URL`, `PUBLIC_API_URL`
- Storage: `STORAGE_BACKEND` (`local`|`supabase`), `UPLOAD_DIR`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET`
- AI: `AI_PROVIDER` (`mock`|`openai`|`anthropic`), `OPENAI_API_KEY`, `OPENAI_MODEL`, `ANTHROPIC_API_KEY`, `AI_MODEL`, `OPENAI_WEB_SEARCH`, `OPENAI_WEB_SEARCH_DOMAINS`, `OPENAI_WEB_SEARCH_BLOCKED_DOMAINS`, `OPENAI_MAX_WEB_SEARCHES`, `RESOURCE_LINK_CHECK`, `MODEL_COMPARE_PAIR`, `COMPARE_FALLBACK_MODEL`, `AI_ROADMAP_GENERATIONS_PER_DAY`, `AI_CHAT_MESSAGES_PER_HOUR`

Environment-specific values and secrets must be configured outside source control. Do not commit API keys, database credentials, JWT secrets, tokens, or populated `.env` files.
