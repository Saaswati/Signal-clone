"""Local-disk file storage for attachments and avatars."""
import mimetypes
import secrets
from pathlib import Path

from fastapi import HTTPException, UploadFile, status

from ..config import MAX_UPLOAD_BYTES, UPLOAD_DIR

CHUNK = 1024 * 256


async def save_upload(file: UploadFile, *, images_only: bool = False) -> tuple[str, int, str]:
    """Stream an upload to disk. Returns (storage_name, size, mime_type).

    The stored name is random so user-supplied file names can never cause
    path traversal or collisions; the original name is kept in the DB.
    """
    mime = file.content_type or mimetypes.guess_type(file.filename or "")[0] or "application/octet-stream"
    if images_only and not mime.startswith("image/"):
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Please choose an image")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    suffix = Path(file.filename or "").suffix.lower()[:10]
    storage_name = f"{secrets.token_hex(16)}{suffix}"
    target = UPLOAD_DIR / storage_name

    size = 0
    try:
        with target.open("wb") as out:
            while chunk := await file.read(CHUNK):
                size += len(chunk)
                if size > MAX_UPLOAD_BYTES:
                    raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "File is too large (max 10 MB)")
                out.write(chunk)
    except HTTPException:
        target.unlink(missing_ok=True)
        raise
    return storage_name, size, mime
