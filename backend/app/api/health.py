from fastapi import APIRouter
from app.services.ollama_service import get_ollama

router = APIRouter()


@router.get("/health")
async def health():
    ollama = get_ollama()
    return {
        "status": "ok",
        "ollama": await ollama.is_healthy(),
    }
