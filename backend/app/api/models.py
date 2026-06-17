from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from app.services.ollama_service import get_ollama

router = APIRouter()


@router.get("/")
async def list_models():
    ollama = get_ollama()
    models = await ollama.list_models()
    return [
        {
            "name": m["name"],
            "size": m.get("size"),
            "modified_at": m.get("modified_at"),
        }
        for m in models
    ]


@router.post("/{model_name}/pull")
async def pull_model(model_name: str):
    """Stream pull progress for a model."""
    ollama = get_ollama()

    async def _stream():
        async for line in ollama.pull_model(model_name):
            yield line + "\n"

    return StreamingResponse(_stream(), media_type="application/x-ndjson")
