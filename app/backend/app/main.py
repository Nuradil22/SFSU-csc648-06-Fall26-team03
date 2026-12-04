import logging
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import ensure_production_secret, settings
from .database import Base, engine
from .migrations import run_additive_migrations
from .routers import (
    assets,
    auth,
    career_chat,
    certificates,
    education,
    experience,
    guidance,
    job_preferences,
    model_compare,
    portfolio,
    projects,
    public,
    skills,
)

ensure_production_secret(settings)

logging.basicConfig(level=logging.INFO)
for noisy in ("httpx", "httpx2"):
    logging.getLogger(noisy).setLevel(logging.WARNING)

# Creates any tables that don't exist yet. It never alters existing tables, so
# column changes to an existing table need a migration (see README).
Base.metadata.create_all(bind=engine)
# Adds new nullable columns to existing tables; never drops or rewrites data.
run_additive_migrations(engine)

app = FastAPI(title="Projectory API", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_origin_regex=settings.allowed_origin_regex or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for module in (
    assets, auth, portfolio, education, skills, experience, certificates, job_preferences, projects, guidance, career_chat, model_compare, public,
):
    app.include_router(module.router)

if settings.storage_backend == "local":
    Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)


@app.middleware("http")
async def private_asset_cache_policy(request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/uploads"):
        response.headers["Cache-Control"] = "private, no-store"
        response.headers["Vary"] = ", ".join(sorted(set(response.headers.get("Vary", "").split(", ")) - {""} | {"Authorization"}))
        response.headers["Pragma"] = "no-cache"
    return response


@app.get("/health")
def health():
    return {"status": "ok"}
