"""
Chat router — handles conversations, messages, and streaming SSE.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import get_current_user_id
from app.db.database import get_db
from app.models.conversation import Conversation, Message
from app.services.ollama_service import get_ollama
from app.services.rag_service import get_rag

router = APIRouter()
logger = logging.getLogger(__name__)

# ── Schemas ───────────────────────────────────────────────────────────────────

class NewConversationRequest(BaseModel):
    title: str = "New conversation"
    model: str = "llama3"


class ConversationResponse(BaseModel):
    id: int
    title: str
    model: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class MessageResponse(BaseModel):
    id: int
    role: str
    content: str
    sources: list
    created_at: datetime

    class Config:
        from_attributes = True


class ChatRequest(BaseModel):
    message: str
    model: Optional[str] = None
    use_rag: bool = True
    temperature: float = 0.7


# ── Conversation CRUD ─────────────────────────────────────────────────────────

@router.get("/conversations", response_model=list[ConversationResponse])
async def list_conversations(
    user_id: int = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    rows = await db.execute(
        select(Conversation)
        .where(Conversation.user_id == user_id)
        .order_by(Conversation.updated_at.desc())
        .limit(100)
    )
    return rows.scalars().all()


@router.post("/conversations", response_model=ConversationResponse, status_code=201)
async def create_conversation(
    body: NewConversationRequest,
    user_id: int = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    conv = Conversation(user_id=user_id, title=body.title, model=body.model)
    db.add(conv)
    await db.commit()
    await db.refresh(conv)
    return conv


@router.get("/conversations/{conv_id}/messages", response_model=list[MessageResponse])
async def get_messages(
    conv_id: int,
    user_id: int = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    conv = await _get_conv(conv_id, user_id, db)
    result = await db.execute(
        select(Message)
        .where(Message.conversation_id == conv.id)
        .order_by(Message.created_at)
    )
    return result.scalars().all()


@router.delete("/conversations/{conv_id}", status_code=204)
async def delete_conversation(
    conv_id: int,
    user_id: int = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    conv = await _get_conv(conv_id, user_id, db)
    await db.delete(conv)
    await db.commit()


@router.patch("/conversations/{conv_id}/title")
async def rename_conversation(
    conv_id: int,
    body: dict,
    user_id: int = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    conv = await _get_conv(conv_id, user_id, db)
    conv.title = body.get("title", conv.title)
    await db.commit()
    return {"id": conv_id, "title": conv.title}


# ── Streaming chat ─────────────────────────────────────────────────────────────

@router.post("/conversations/{conv_id}/chat")
async def chat(
    conv_id: int,
    body: ChatRequest,
    user_id: int = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    conv = await _get_conv(conv_id, user_id, db)
    ollama = get_ollama()
    rag = get_rag()
    model = body.model or conv.model

    # 1. Save user message
    user_msg = Message(
        conversation_id=conv.id,
        role="user",
        content=body.message,
    )
    db.add(user_msg)
    await db.commit()
    await db.refresh(user_msg)

    # 2. Load history (last 20 messages for context window)
    history_result = await db.execute(
        select(Message)
        .where(Message.conversation_id == conv.id)
        .order_by(Message.created_at.desc())
        .limit(21)
    )
    history = list(reversed(history_result.scalars().all()))
    # exclude the message we just inserted (it's at end)
    lc_messages = [{"role": m.role, "content": m.content} for m in history[:-1]]

    # 3. RAG retrieval
    sources: list[dict] = []
    system_prompt = "You are a helpful AI assistant. Be concise and accurate."
    if body.use_rag:
        chunks = await rag.retrieve(body.message, user_id)
        if chunks:
            sources = chunks
            ctx = rag.build_context_prompt(chunks)
            system_prompt = (
                "You are a helpful AI assistant with access to relevant documents. "
                "Use the provided excerpts when they are relevant, and cite the source filename.\n\n"
                + ctx
            )

    # 4. Build Ollama messages
    lc_messages.append({"role": "user", "content": body.message})

    # 5. Stream response
    async def event_stream():
        full_response = []
        try:
            # Send sources metadata first
            if sources:
                yield f"data: {json.dumps({'type': 'sources', 'sources': sources})}\n\n"

            async for token in ollama.chat_stream(
                messages=lc_messages,
                model=model,
                temperature=body.temperature,
                system_prompt=system_prompt,
            ):
                full_response.append(token)
                yield f"data: {json.dumps({'type': 'token', 'content': token})}\n\n"

        except Exception as e:
            logger.error(f"Stream error: {e}")
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"
        finally:
            # Persist assistant message
            content = "".join(full_response)
            if content:
                async with db.begin_nested():
                    asst_msg = Message(
                        conversation_id=conv.id,
                        role="assistant",
                        content=content,
                    )
                    asst_msg.sources = [
                        {"filename": s["filename"], "page": s.get("page")} for s in sources
                    ]
                    db.add(asst_msg)
                    # Auto-title from first message
                    if conv.title == "New conversation":
                        conv.title = body.message[:60] + ("…" if len(body.message) > 60 else "")
                    conv.updated_at = datetime.now(timezone.utc)
                await db.commit()

            yield f"data: {json.dumps({'type': 'done'})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# ── Helper ─────────────────────────────────────────────────────────────────────

async def _get_conv(conv_id: int, user_id: int, db: AsyncSession) -> Conversation:
    conv = await db.get(Conversation, conv_id)
    if not conv or conv.user_id != user_id:
        raise HTTPException(404, "Conversation not found")
    return conv
