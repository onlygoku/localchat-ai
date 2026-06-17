import os
import uuid
import aiofiles
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.core.config import settings
from app.core.security import get_current_user_id
from app.services.rag_service import get_rag

router = APIRouter()

ALLOWED_TYPES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
    "text/markdown",
}
MAX_BYTES = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024


@router.get("/")
async def list_documents(user_id: int = Depends(get_current_user_id)):
    rag = get_rag()
    return await rag.list_documents(user_id)


@router.post("/upload", status_code=201)
async def upload_document(
    file: UploadFile = File(...),
    user_id: int = Depends(get_current_user_id),
):
    # Validate content type
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            400,
            f"Unsupported file type '{file.content_type}'. "
            "Upload PDF, DOCX, or TXT files.",
        )

    # Read and check size
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, f"File exceeds {settings.MAX_UPLOAD_SIZE_MB} MB limit")

    # Save to disk
    upload_dir = Path(settings.UPLOAD_DIR) / str(user_id)
    upload_dir.mkdir(parents=True, exist_ok=True)
    safe_name = f"{uuid.uuid4()}_{file.filename}"
    file_path = upload_dir / safe_name

    async with aiofiles.open(file_path, "wb") as f:
        await f.write(data)

    try:
        rag = get_rag()
        meta = await rag.ingest_document(str(file_path), file.filename, user_id)
        return meta
    except Exception as e:
        os.unlink(file_path)
        raise HTTPException(500, f"Ingestion failed: {e}")


@router.delete("/{doc_id}", status_code=204)
async def delete_document(doc_id: str, user_id: int = Depends(get_current_user_id)):
    rag = get_rag()
    await rag.delete_document(doc_id, user_id)
