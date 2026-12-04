import httpx
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from .. import models, storage
from ..database import get_db
from ..deps import get_optional_portfolio, oauth2_optional
from .projects import _get_viewable_project

router = APIRouter(prefix="/uploads", tags=["managed files"])


@router.get("/{path:path}")
def managed_file(
    path: str,
    db: Session = Depends(get_db),
    viewer: models.Portfolio | None = Depends(get_optional_portfolio),
    token: str | None = Depends(oauth2_optional),
):
    if token and viewer is None:
        raise HTTPException(401, "Could not validate credentials", headers={"WWW-Authenticate": "Bearer"})
    if not storage.valid_path(path):
        raise HTTPException(404, "File not found")
    references = []
    for model in (models.ProjectMedia, models.ProjectModel, models.ProjectModelRevision):
        urls = storage.legacy_urls(path)
        legacy = or_(*[or_(model.url == url, model.url.startswith(url + "?", autoescape=True)) for url in urls])
        rows = db.scalars(select(model).where(or_(model.storage_path == path,
                                                 and_(model.storage_path.is_(None), legacy))))
        references.extend(row for row in rows if storage.reference_path(row) == path)
    if not references:
        raise HTTPException(404, "File not found")
    for reference in references:
        try:
            _get_viewable_project(db, reference.project_id, viewer)
        except HTTPException as exc:
            if exc.status_code == 404:
                raise HTTPException(404, "File not found") from None
            raise
    try:
        data = storage.get_storage().read(path)
    except FileNotFoundError:
        raise HTTPException(404, "File not found") from None
    except (storage.StorageError, httpx.HTTPError, OSError, ValueError):
        raise HTTPException(503, "File storage is unavailable. Try again later.") from None
    extension = path.rsplit(".", 1)[-1].lower()
    content_type = {**storage.IMAGE_CONTENT_TYPES, **storage.MODEL_CONTENT_TYPES, "jpeg": "image/jpeg"}[extension]
    return Response(data, media_type=content_type, headers={"X-Content-Type-Options": "nosniff"})
