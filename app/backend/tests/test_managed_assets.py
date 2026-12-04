import io

import pytest
from sqlalchemy import select

from app import models, storage
from app.config import settings
from app.database import SessionLocal

from .conftest import signup


@pytest.fixture
def assets(client, auth):
    other = signup(client, email="asset-other@example.com")
    project = client.post("/projects", headers=auth, json={"title": "Private asset matrix"}).json()
    urls = []
    for version in (1, 2):
        response = client.put(f"/projects/{project['id']}/model", headers=auth,
                              files={"file": (f"v{version}.glb", io.BytesIO(b"glTF-test"), "model/gltf-binary")})
        assert response.status_code == 200
        urls.append(response.json()["url"])
    image = client.post(f"/projects/{project['id']}/images", headers=auth,
                        files={"file": ("test.png", io.BytesIO(b"\x89PNG\r\n\x1a\n-test"), "image/png")})
    assert image.status_code == 201
    urls.append(image.json()["url"])
    return project["id"], urls, other


@pytest.mark.parametrize("legacy", [False, True])
@pytest.mark.parametrize("state", ["private", "public", "unpublished"])
@pytest.mark.parametrize("viewer", ["owner", "other", "anonymous"])
@pytest.mark.parametrize("asset_index", [0, 1, 2], ids=["historical", "current", "image"])
def test_asset_access_matrix(client, auth, assets, state, viewer, asset_index, legacy, monkeypatch):
    project_id, urls, other = assets
    if legacy:
        monkeypatch.setattr(settings, 'supabase_url', 'https://owned.supabase.co')
        with SessionLocal() as db:
            for model in (models.ProjectModel, models.ProjectModelRevision, models.ProjectMedia):
                for row in db.scalars(select(model).where(model.project_id == project_id)):
                    row.url = f'{settings.supabase_url}/storage/v1/object/public/{settings.supabase_bucket}/{row.storage_path}'
                    if model is not models.ProjectMedia:
                        row.storage_path = None
            db.commit()
    if state != "private":
        assert client.post("/portfolio/me/share", headers=auth).status_code == 200
    if state == "unpublished":
        assert client.delete("/portfolio/me/share", headers=auth).status_code == 200
    headers = auth if viewer == "owner" else other if viewer == "other" else {}
    response = client.get(urls[asset_index], headers=headers)
    assert response.status_code == (200 if viewer == "owner" or state == "public" else 404)
    if response.status_code == 404:
        assert response.json() == {'detail': 'File not found'}
    assert "no-store" in response.headers["cache-control"]
    assert "authorization" in response.headers["vary"].lower()
    assert "etag" not in response.headers


def test_old_token_and_unknown_paths_fail_closed(client, auth, assets):
    _, urls, other = assets
    shared = client.post("/portfolio/me/share", headers=auth).json()
    client.delete("/portfolio/me/share", headers=auth)
    assert client.get(urls[0], params={"token": shared["share_token"]}).status_code == 404
    for path in ("missing.glb", "models/orphan.glb", "../careergps.db", "%2e%2e%2fcareergps.db",
                 "projects/1/models/%252e%252e%252fsecret.glb", "projects/1/models/a.svg"):
        for headers in (auth, other, {}):
            assert client.get(f"/uploads/{path}", headers=headers).status_code == 404


def test_expired_and_invalid_credentials_are_not_owner_access(client, auth, assets):
    from datetime import datetime, timedelta, timezone

    import jwt

    _, urls, _ = assets
    expired = jwt.encode({"sub": "1", "exp": datetime.now(timezone.utc) - timedelta(seconds=1)},
                         settings.secret_key, algorithm=settings.algorithm)
    malformed_subject = jwt.encode({"sub": "not-an-integer"}, settings.secret_key, algorithm=settings.algorithm)
    for token in (expired, malformed_subject, "invalid"):
        assert client.get(urls[0], headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_missing_object_and_storage_failure(client, auth, assets, monkeypatch):
    _, urls, _ = assets
    with SessionLocal() as db:
        path = db.scalar(select(models.ProjectModelRevision.storage_path).order_by(models.ProjectModelRevision.id))
    (storage.Path(settings.upload_dir) / path).unlink()
    assert client.get(urls[0], headers=auth).status_code == 404

    def broken():
        raise storage.StorageError("internal details must not be exposed")

    monkeypatch.setattr(storage, "get_storage", broken)
    response = client.get(urls[1], headers=auth)
    assert response.status_code == 503
    assert "internal details" not in response.text


@pytest.mark.parametrize('inside', [False, True])
def test_orphan_and_symlink_cannot_serve_arbitrary_files(client, auth, assets, tmp_path, inside):
    _, urls, _ = assets
    root = storage.Path(settings.upload_dir)
    (root / "models").mkdir(exist_ok=True)
    (root / "models/orphan.glb").write_bytes(b"private orphan")
    assert client.get("/uploads/models/orphan.glb", headers=auth).status_code == 404
    with SessionLocal() as db:
        path = db.scalar(select(models.ProjectModelRevision.storage_path).order_by(models.ProjectModelRevision.id))
    outside = root / "models/other-private.glb" if inside else tmp_path / "outside.glb"
    outside.write_bytes(b"not a managed upload")
    target = root / path
    target.unlink()
    target.symlink_to(outside)
    assert client.get(urls[0], headers=auth).status_code == 404


def test_legacy_supabase_serialization_and_external_links(client, auth, assets, monkeypatch):
    project_id, _, _ = assets
    monkeypatch.setattr(settings, "supabase_url", "https://owned.supabase.co")
    with SessionLocal() as db:
        model = db.scalar(select(models.ProjectModel).where(models.ProjectModel.project_id == project_id))
        model.url = f"https://owned.supabase.co/storage/v1/object/public/{settings.supabase_bucket}/{model.storage_path}"
        model.storage_path = None
        db.commit()
    result = client.get(f"/projects/{project_id}", headers=auth).json()
    assert "/uploads/" in result["model_3d"]["url"]
    assert "supabase.co" not in result["model_3d"]["url"]
    external = "https://example.com/external.png"
    assert client.post(f"/projects/{project_id}/images/url", headers=auth,
                       json={"url": external}).json()["url"] == external


def test_null_paths_keep_exact_current_revision_and_history_on_upload(client, auth, assets):
    project_id, _, _ = assets
    with SessionLocal() as db:
        for model in (models.ProjectModel, models.ProjectModelRevision):
            for row in db.scalars(select(model).where(model.project_id == project_id)):
                row.storage_path = None
        db.commit()
    revisions = client.get(f'/projects/{project_id}/model/revisions', headers=auth).json()
    assert [r['is_current'] for r in revisions] == [True, False]
    assert client.put(f'/projects/{project_id}/model', headers=auth,
                      files={'file': ('v3.glb', b'glTF-test', 'model/gltf-binary')}).status_code == 200
    revisions = client.get(f'/projects/{project_id}/model/revisions', headers=auth).json()
    assert [r['version_label'] for r in revisions] == ['v3', 'v2', 'v1']
    assert [r['is_current'] for r in revisions] == [True, False, False]


def test_unknown_legacy_origin_and_malformed_reference_fail_closed(client, auth, assets):
    project_id, _, _ = assets
    for legacy_url in ('https://unconfigured.example/model.glb', 'https://[malformed/model.glb'):
        with SessionLocal() as db:
            model = db.scalar(select(models.ProjectModel).where(models.ProjectModel.project_id == project_id))
            model.url, model.storage_path = legacy_url, None
            db.commit()
        response = client.get(f'/projects/{project_id}', headers=auth)
        assert response.status_code == 200
        url = response.json()['model_3d']['url']
        assert url.endswith('/uploads/unavailable')
        assert client.get(url, headers=auth).status_code == 404


def test_external_image_url_cannot_claim_orphaned_managed_object(client, auth):
    project = client.post('/projects', headers=auth, json={'title': 'Cannot claim an orphan'}).json()
    path = f"projects/{project['id']}/images/orphan.png"
    file = storage.Path(settings.upload_dir) / path
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(b'private orphan bytes')
    url = f'{settings.public_api_url}/uploads/{path}'
    assert client.get(url, headers=auth).status_code == 404
    response = client.post(f"/projects/{project['id']}/images/url", headers=auth, json={'url': url})
    assert response.status_code == 400
    with SessionLocal() as db:
        db.add(models.ProjectMedia(project_id=project['id'], media_type='image', url=url))
        db.commit()
    assert client.get(url, headers=auth).status_code == 404
    client.post('/portfolio/me/share', headers=auth)
    assert client.get(url).status_code == 404


def test_untrusted_legacy_image_reference_cannot_block_real_public_asset(client, auth, assets):
    _, urls, other = assets
    project = client.post('/projects', headers=other, json={'title': 'Untrusted reference'}).json()
    with SessionLocal() as db:
        db.add(models.ProjectMedia(project_id=project['id'], media_type='image', url=urls[2]))
        db.commit()
    assert client.get(urls[2], headers=other).status_code == 404
    client.post('/portfolio/me/share', headers=auth)
    assert client.get(urls[2]).status_code == 200


def test_url_only_image_requires_verified_storage_path_backfill(client, auth, assets):
    project_id, urls, _ = assets
    with SessionLocal() as db:
        image = db.scalar(select(models.ProjectMedia).where(models.ProjectMedia.project_id == project_id))
        path, image.storage_path = image.storage_path, None
        db.commit()
    assert client.get(urls[2], headers=auth).status_code == 404
    assert client.get(f'/projects/{project_id}', headers=auth).json()['images'][0]['url'].endswith('/uploads/unavailable')
    with SessionLocal() as db:
        image = db.scalar(select(models.ProjectMedia).where(models.ProjectMedia.project_id == project_id))
        image.storage_path = path
        db.commit()
    assert client.get(urls[2], headers=auth).status_code == 200


def test_project_mismatched_storage_reference_cannot_claim_another_model(client, auth, assets):
    _, urls, other = assets
    project = client.post('/projects', headers=other, json={'title': 'Mismatched model'}).json()
    with SessionLocal() as db:
        db.add(models.ProjectModel(project_id=project['id'], url=urls[0], file_format='glb',
                                   storage_path=urls[0].split('/uploads/')[1]))
        db.commit()
    assert client.get(urls[0], headers=other).status_code == 404
    assert client.get(f"/projects/{project['id']}", headers=other).json()['model_3d']['url'].endswith('/uploads/unavailable')
    client.post('/portfolio/me/share', headers=auth)
    assert client.get(urls[0]).status_code == 200

