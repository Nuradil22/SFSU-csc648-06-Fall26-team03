"""File storage for project images and 3D models.

Two backends, picked with STORAGE_BACKEND:
- "local": files go in UPLOAD_DIR; /uploads authorizes database-backed reads.
  Render's ephemeral disk is not suitable for durable uploads.
- "supabase": reads/uploads require a verified private bucket (created privately
  if missing on upload). SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY stay server-side.
"""

import json
import re
import uuid
from pathlib import Path
from urllib.parse import urlsplit

import httpx
from fastapi import HTTPException, UploadFile, status

from .config import settings


class StorageError(Exception):
    pass


def valid_path(path: str) -> bool:
    return bool(re.fullmatch(r"(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.(?:glb|gltf|png|jpe?g|gif|webp)", path, re.IGNORECASE))


def legacy_urls(path: str) -> list[str]:
    urls = [f"/uploads/{path}", f"{settings.public_api_url.rstrip('/')}/uploads/{path}"]
    if settings.supabase_url:
        base = f"{settings.supabase_url.rstrip('/')}/storage/v1/object"
        urls += [f"{base}/{prefix}{settings.supabase_bucket}/{path}" for prefix in ("public/", "authenticated/", "")]
    return urls


def reference_path(record) -> str | None:
    path = record.storage_path
    if path is None:
        if hasattr(record, 'media_type'):
            return None
        try:
            value = urlsplit(record.url)
        except ValueError:
            return None
        for base in legacy_urls(""):
            prefix = urlsplit(base)
            if (value.scheme, value.netloc) == (prefix.scheme, prefix.netloc) and value.path.startswith(prefix.path):
                path = value.path[len(prefix.path):]
                break
    if path is None or not valid_path(path):
        return None
    project_id = getattr(record, 'project_id', None)
    if project_id is not None and path.startswith('projects/') and not path.startswith(f'projects/{project_id}/'):
        return None
    return path


def looks_managed_url(url: str) -> bool:
    try:
        value = urlsplit(url)
    except ValueError:
        return True
    if value.path.startswith('/storage/v1/object/') or re.match(r'^/uploads/(?:projects/[0-9]+/|images/|models/)', value.path):
        return True
    return any(
        (value.scheme, value.netloc) == (urlsplit(base).scheme, urlsplit(base).netloc)
        and value.path.startswith(urlsplit(base).path) for base in legacy_urls('')
    )


def delivery_url(record, external: bool = False) -> str:
    path = reference_path(record)
    if path:
        return f"{settings.public_api_url.rstrip('/')}/uploads/{path}"
    return record.url if external and record.storage_path is None and not looks_managed_url(record.url) else f"{settings.public_api_url.rstrip('/')}/uploads/unavailable"


def _local_path(root: Path, path: str) -> Path:
    if not valid_path(path):
        raise FileNotFoundError
    target = root
    for part in path.split('/'):
        target = target / part
        if target.is_symlink():
            raise FileNotFoundError
    target = target.resolve()
    if not target.is_relative_to(root.resolve()):
        raise FileNotFoundError
    return target


# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------

IMAGE_SIGNATURES = {
    "jpg": (b"\xff\xd8\xff",),
    "png": (b"\x89PNG\r\n\x1a\n",),
    "gif": (b"GIF87a", b"GIF89a"),
}
IMAGE_CONTENT_TYPES = {"jpg": "image/jpeg", "png": "image/png", "gif": "image/gif", "webp": "image/webp"}

MODEL_CONTENT_TYPES = {"glb": "model/gltf-binary", "gltf": "model/gltf+json"}
SUPPORTED_MODEL_FORMATS = ", ".join(f".{ext}" for ext in MODEL_CONTENT_TYPES)


def _bad_request(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)


def read_upload(upload: UploadFile, max_mb: int) -> bytes:
    limit = max_mb * 1024 * 1024
    data = upload.file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(status_code=413, detail=f"File is larger than {max_mb} MB")
    if not data:
        raise _bad_request("Uploaded file is empty")
    return data


def detect_image_format(data: bytes) -> str:
    """Return the image extension based on file contents, or raise 400 (R8.1)."""
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    for ext, signatures in IMAGE_SIGNATURES.items():
        if any(data.startswith(sig) for sig in signatures):
            return ext
    raise _bad_request("Unsupported image. Upload a JPEG, PNG, GIF, or WebP file.")


def detect_model_format(data: bytes, filename: str | None) -> str:
    """Return "glb" or "gltf" if the file is a model the Three.js viewer can load
    from a single URL, otherwise raise 400 (R15.2, R15.5)."""
    if data[:4] == b"glTF":
        return "glb"

    if (filename or "").lower().endswith(".gltf"):
        try:
            doc = json.loads(data)
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise _bad_request("This .gltf file is not valid JSON.")
        if not isinstance(doc, dict) or "asset" not in doc:
            raise _bad_request("This .gltf file is missing its 'asset' section.")
        # A .gltf that points at separate .bin / texture files would break once
        # uploaded on its own, so only self-contained (embedded) ones are accepted.
        uris = [item.get("uri", "") for key in ("buffers", "images") for item in doc.get(key, []) or []]
        if any(uri and not uri.startswith("data:") for uri in uris):
            raise _bad_request(
                "This .gltf file references external files. Export it as a single .glb file instead."
            )
        return "gltf"

    raise _bad_request(f"Unsupported 3D model. Supported formats: {SUPPORTED_MODEL_FORMATS}.")


def new_object_path(folder: str, ext: str) -> str:
    return f"{folder}/{uuid.uuid4().hex}.{ext}"


# ---------------------------------------------------------------------------
# Backends
# ---------------------------------------------------------------------------

class LocalStorage:
    def __init__(self, root: str, base_url: str):
        self.root = Path(root)
        self.base_url = base_url.rstrip("/")

    def save(self, path: str, data: bytes, content_type: str) -> str:
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return f"{self.base_url}/uploads/{path}"

    def read(self, path: str) -> bytes:
        target = _local_path(self.root, path)
        with target.open('rb') as file:
            data = file.read(max(settings.max_image_mb, settings.max_model_mb) * 1024 * 1024 + 1)
        if len(data) > max(settings.max_image_mb, settings.max_model_mb) * 1024 * 1024:
            raise StorageError("Stored object exceeds the delivery limit")
        return data

    def delete(self, path: str) -> None:
        _local_path(self.root, path).unlink(missing_ok=True)


class SupabaseStorage:
    def __init__(self, url: str, service_key: str, bucket: str):
        if not url or not service_key:
            raise StorageError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set for Supabase storage")
        self.api = f"{url.rstrip('/')}/storage/v1"
        self.bucket = bucket
        self.headers = {"apikey": service_key}
        # Legacy service_role keys are JWTs and also go in Authorization. Newer
        # sb_secret_... keys are not JWTs and must only be sent as `apikey`.
        if service_key.startswith("eyJ"):
            self.headers["Authorization"] = f"Bearer {service_key}"

    def _upload(self, client: httpx.Client, path: str, data: bytes, content_type: str) -> httpx.Response:
        return client.post(
            f"{self.api}/object/{self.bucket}/{path}",
            content=data,
            headers={**self.headers, "Content-Type": content_type, "x-upsert": "true"},
        )

    def _private_bucket(self, client: httpx.Client, create: bool = False) -> None:
        response = client.get(f"{self.api}/bucket/{self.bucket}", headers=self.headers)
        if response.status_code == 404 and create:
            created = client.post(f"{self.api}/bucket", headers=self.headers,
                                  json={"id": self.bucket, "name": self.bucket, "public": False})
            if created.is_error:
                raise StorageError("Private storage bucket could not be created")
            response = client.get(f"{self.api}/bucket/{self.bucket}", headers=self.headers)
        try:
            private = response.status_code == 200 and response.json().get("public") is False
        except (ValueError, AttributeError):
            private = False
        if not private:
            raise StorageError("Storage origin must be a verified private bucket")

    def save(self, path: str, data: bytes, content_type: str) -> str:
        with httpx.Client(timeout=60) as client:
            self._private_bucket(client, create=True)
            response = self._upload(client, path, data, content_type)
        if response.is_error:
            raise StorageError(f"Supabase upload failed ({response.status_code})")
        return f"{settings.public_api_url.rstrip('/')}/uploads/{path}"

    def read(self, path: str) -> bytes:
        with httpx.Client(timeout=60, follow_redirects=False) as client:
            self._private_bucket(client)
            with client.stream("GET", f"{self.api}/object/authenticated/{self.bucket}/{path}", headers=self.headers) as response:
                if response.status_code == 404:
                    raise FileNotFoundError
                if response.status_code != 200:
                    raise StorageError("Stored object could not be read")
                data = bytearray()
                limit = max(settings.max_image_mb, settings.max_model_mb) * 1024 * 1024
                for chunk in response.iter_bytes():
                    data.extend(chunk)
                    if len(data) > limit:
                        raise StorageError("Stored object exceeds the delivery limit")
                return bytes(data)

    def delete(self, path: str) -> None:
        with httpx.Client(timeout=30) as client:
            client.request(
                "DELETE", f"{self.api}/object/{self.bucket}", json={"prefixes": [path]}, headers=self.headers
            )


def get_storage() -> LocalStorage | SupabaseStorage:
    if settings.storage_backend == "supabase":
        return SupabaseStorage(settings.supabase_url, settings.supabase_service_role_key, settings.supabase_bucket)
    return LocalStorage(settings.upload_dir, settings.public_api_url)


def store_file(path: str, data: bytes, content_type: str) -> str:
    try:
        return get_storage().save(path, data, content_type)
    except (StorageError, httpx.HTTPError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="File storage is unavailable. Try again later."
        ) from exc


def remove_file(path: str | None) -> None:
    """Best-effort delete: a leftover file shouldn't block removing the DB record."""
    if not path:
        return
    try:
        get_storage().delete(path)
    except (StorageError, httpx.HTTPError, OSError):
        pass
