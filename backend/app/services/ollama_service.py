"""
Thin async wrapper around the Ollama HTTP API.
Supports streaming, model listing, and health checking.
"""
from __future__ import annotations

import json
import logging
from typing import AsyncGenerator

import httpx
from tenacity import retry, stop_after_attempt, wait_exponential

from app.core.config import settings

logger = logging.getLogger(__name__)


class OllamaService:
    def __init__(self):
        self.base_url = settings.OLLAMA_BASE_URL
        self._client = httpx.AsyncClient(timeout=300)

    # ── Model management ──────────────────────────────────────────────────────

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=10))
    async def list_models(self) -> list[dict]:
        resp = await self._client.get(f"{self.base_url}/api/tags")
        resp.raise_for_status()
        return resp.json().get("models", [])

    async def pull_model(self, model: str) -> AsyncGenerator[str, None]:
        async with self._client.stream(
            "POST", f"{self.base_url}/api/pull", json={"name": model}
        ) as resp:
            async for line in resp.aiter_lines():
                if line:
                    yield line

    async def is_healthy(self) -> bool:
        try:
            resp = await self._client.get(f"{self.base_url}/api/tags", timeout=5)
            return resp.status_code == 200
        except Exception:
            return False

    # ── Chat / completion ─────────────────────────────────────────────────────

    async def chat_stream(
        self,
        messages: list[dict],
        model: str = None,
        temperature: float = 0.7,
        system_prompt: str | None = None,
    ) -> AsyncGenerator[str, None]:
        """Yield token strings as they arrive from Ollama."""
        model = model or settings.DEFAULT_MODEL
        payload: dict = {
            "model": model,
            "messages": messages,
            "stream": True,
            "options": {"temperature": temperature},
        }
        if system_prompt:
            payload["messages"] = [{"role": "system", "content": system_prompt}] + messages

        async with self._client.stream(
            "POST", f"{self.base_url}/api/chat", json=payload
        ) as resp:
            resp.raise_for_status()
            async for line in resp.aiter_lines():
                if not line:
                    continue
                try:
                    data = json.loads(line)
                    token = data.get("message", {}).get("content", "")
                    if token:
                        yield token
                    if data.get("done"):
                        break
                except json.JSONDecodeError:
                    continue

    async def embed(self, text: str, model: str = "nomic-embed-text") -> list[float]:
        """Return an embedding vector for the given text."""
        resp = await self._client.post(
            f"{self.base_url}/api/embeddings",
            json={"model": model, "prompt": text},
        )
        resp.raise_for_status()
        return resp.json()["embedding"]

    async def close(self):
        await self._client.aclose()


# Singleton
_ollama: OllamaService | None = None


def get_ollama() -> OllamaService:
    global _ollama
    if _ollama is None:
        _ollama = OllamaService()
    return _ollama
