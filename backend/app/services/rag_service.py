"""
RAG (Retrieval-Augmented Generation) service.

Pipeline:
  upload → parse → chunk → embed → store in ChromaDB
  query  → embed query → similarity search → inject context into prompt
"""
from __future__ import annotations

import logging
import os
import uuid
from pathlib import Path
from typing import Optional

import chromadb
from chromadb.config import Settings as ChromaSettings
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_community.document_loaders import (
    PyPDFLoader,
    Docx2txtLoader,
    TextLoader,
)
from langchain_community.embeddings import OllamaEmbeddings

from app.core.config import settings

logger = logging.getLogger(__name__)

SUPPORTED_EXTS = {".pdf", ".docx", ".txt", ".md"}


class RAGService:
    def __init__(self):
        self._chroma: Optional[chromadb.AsyncHttpClient] = None
        self._splitter = RecursiveCharacterTextSplitter(
            chunk_size=settings.CHUNK_SIZE,
            chunk_overlap=settings.CHUNK_OVERLAP,
        )
        self._embeddings = OllamaEmbeddings(
            base_url=settings.OLLAMA_BASE_URL,
            model="nomic-embed-text",
        )

    # ── ChromaDB connection ───────────────────────────────────────────────────

    def _get_chroma(self) -> chromadb.HttpClient:
        if self._chroma is None:
            self._chroma = chromadb.HttpClient(
                host=settings.CHROMA_HOST,
                port=settings.CHROMA_PORT,
                settings=ChromaSettings(
                    chroma_client_auth_provider="chromadb.auth.token.TokenAuthClientProvider",
                    chroma_client_auth_credentials=settings.CHROMA_TOKEN,
                ),
            )
        return self._chroma

    def _collection(self, user_id: int):
        """Each user gets their own ChromaDB collection."""
        return self._get_chroma().get_or_create_collection(
            name=f"user_{user_id}",
            metadata={"hnsw:space": "cosine"},
        )

    # ── Document ingestion ────────────────────────────────────────────────────

    async def ingest_document(
        self, file_path: str, filename: str, user_id: int
    ) -> dict:
        """Parse, chunk, embed and store a document. Returns metadata."""
        ext = Path(filename).suffix.lower()
        if ext not in SUPPORTED_EXTS:
            raise ValueError(f"Unsupported file type: {ext}")

        # Load
        if ext == ".pdf":
            loader = PyPDFLoader(file_path)
        elif ext == ".docx":
            loader = Docx2txtLoader(file_path)
        else:
            loader = TextLoader(file_path, autodetect_encoding=True)

        docs = loader.load()
        chunks = self._splitter.split_documents(docs)

        if not chunks:
            raise ValueError("Document produced no text chunks")

        # Embed
        texts = [c.page_content for c in chunks]
        embeddings = await self._embed_texts(texts)

        # Store
        doc_id = str(uuid.uuid4())
        collection = self._collection(user_id)
        collection.add(
            ids=[f"{doc_id}_{i}" for i in range(len(chunks))],
            embeddings=embeddings,
            documents=texts,
            metadatas=[
                {
                    "doc_id": doc_id,
                    "filename": filename,
                    "chunk_index": i,
                    "page": c.metadata.get("page", 0),
                }
                for i, c in enumerate(chunks)
            ],
        )

        logger.info(f"Ingested '{filename}' → {len(chunks)} chunks (doc_id={doc_id})")
        return {"doc_id": doc_id, "filename": filename, "chunks": len(chunks)}

    async def delete_document(self, doc_id: str, user_id: int):
        collection = self._collection(user_id)
        results = collection.get(where={"doc_id": doc_id})
        if results["ids"]:
            collection.delete(ids=results["ids"])

    async def list_documents(self, user_id: int) -> list[dict]:
        try:
            collection = self._collection(user_id)
            results = collection.get(include=["metadatas"])
            seen: dict[str, dict] = {}
            for meta in results["metadatas"]:
                did = meta["doc_id"]
                if did not in seen:
                    seen[did] = {"doc_id": did, "filename": meta["filename"]}
            return list(seen.values())
        except Exception:
            return []

    # ── Retrieval ─────────────────────────────────────────────────────────────

    async def retrieve(self, query: str, user_id: int, k: int = None) -> list[dict]:
        """Return the top-k most relevant chunks for a query."""
        k = k or settings.RAG_TOP_K
        try:
            collection = self._collection(user_id)
            q_emb = await self._embed_texts([query])
            results = collection.query(
                query_embeddings=q_emb,
                n_results=min(k, collection.count()),
                include=["documents", "metadatas", "distances"],
            )
            chunks = []
            for doc, meta, dist in zip(
                results["documents"][0],
                results["metadatas"][0],
                results["distances"][0],
            ):
                chunks.append(
                    {
                        "content": doc,
                        "filename": meta.get("filename"),
                        "page": meta.get("page"),
                        "score": round(1 - dist, 3),
                    }
                )
            return chunks
        except Exception as e:
            logger.warning(f"RAG retrieval failed: {e}")
            return []

    def build_context_prompt(self, chunks: list[dict]) -> str:
        if not chunks:
            return ""
        parts = ["Use the following document excerpts to answer the question:\n"]
        for i, c in enumerate(chunks, 1):
            src = f"[{c['filename']} p.{c['page']}]" if c.get("page") else f"[{c['filename']}]"
            parts.append(f"--- Excerpt {i} {src} ---\n{c['content']}\n")
        return "\n".join(parts)

    # ── Embedding helper ──────────────────────────────────────────────────────

    async def _embed_texts(self, texts: list[str]) -> list[list[float]]:
        """Embed a list of texts using Ollama (nomic-embed-text)."""
        import httpx, asyncio

        async def _one(text: str) -> list[float]:
            async with httpx.AsyncClient(timeout=60) as client:
                resp = await client.post(
                    f"{settings.OLLAMA_BASE_URL}/api/embeddings",
                    json={"model": "nomic-embed-text", "prompt": text},
                )
                resp.raise_for_status()
                return resp.json()["embedding"]

        return await asyncio.gather(*[_one(t) for t in texts])


# Singleton
_rag: RAGService | None = None


def get_rag() -> RAGService:
    global _rag
    if _rag is None:
        _rag = RAGService()
    return _rag
