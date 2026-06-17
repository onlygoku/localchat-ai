# LocalChat AI

A production-ready, self-hosted ChatGPT alternative with local LLM inference, RAG, and full chat history — **your data never leaves your machine**.

```
┌─────────────────────────────────────────────────────────────────┐
│                         Nginx :80                               │
│              (reverse proxy + static assets)                    │
└───────────┬───────────────────────────┬─────────────────────────┘
            │ /api/*                    │ /*
            ▼                           ▼
  ┌─────────────────┐        ┌──────────────────┐
  │  FastAPI :8000  │        │  React SPA :80   │
  │  (backend)      │        │  (Vite build)    │
  └────────┬────────┘        └──────────────────┘
           │
   ┌───────┼───────────────┐
   ▼       ▼               ▼
┌──────┐ ┌──────────┐ ┌─────────┐
│SQLite│ │ ChromaDB │ │ Ollama  │
│:file │ │  :8001   │ │ :11434  │
│(auth,│ │(vectors) │ │(llama3, │
│chats)│ └──────────┘ │ nomic…) │
└──────┘               └─────────┘
```

## Stack

| Layer | Technology |
|-------|-----------|
| LLM inference | Ollama (llama3, mistral, codellama, …) |
| Embeddings | nomic-embed-text via Ollama |
| Vector DB | ChromaDB (per-user collections) |
| RAG orchestration | LangChain |
| Backend | FastAPI + SQLAlchemy (async) + aiosqlite |
| Auth | JWT (python-jose) + bcrypt |
| Frontend | React 18 + Vite + TypeScript + Zustand |
| Styling | Tailwind CSS |
| Reverse proxy | Nginx |
| Deployment | Docker Compose |

## Features

- **Local LLM inference** — Ollama runs every model on your GPU/CPU
- **RAG** — upload PDF, DOCX, or TXT; documents are chunked, embedded, and stored in ChromaDB; relevant chunks are injected into every prompt
- **Streaming** — token-by-token SSE responses, just like ChatGPT
- **Conversation memory** — last 20 messages are sent as history each turn
- **Multi-model** — switch models per conversation from the sidebar dropdown
- **User auth** — JWT-based login/register; each user's documents are isolated
- **Chat history** — all conversations and messages persisted in SQLite
- **Source citations** — assistant shows which document/page each answer draws from
- **Dark UI** — polished ChatGPT-style interface

---

## Quick start

### Prerequisites

- Docker ≥ 24 and Docker Compose v2
- 8 GB RAM minimum (16 GB recommended for llama3)
- NVIDIA GPU recommended (works on CPU, just slower)

### 1. Clone & run

```bash
git clone <repo-url> localchat
cd localchat
bash scripts/setup.sh
```

The script will:
1. Copy `.env.example` → `.env` with a random secret key
2. Build all Docker images
3. Start all services
4. Pull `llama3` and `nomic-embed-text` into Ollama

### 2. Open the app

```
http://localhost
```

Register an account, create a conversation, and start chatting.

---

## Manual setup (step by step)

```bash
# 1. Create env file
cp .env.example .env
# Edit .env — at minimum set a strong SECRET_KEY

# 2. Build
docker compose build

# 3. Start
docker compose up -d

# 4. Pull models (in a new terminal)
docker compose exec ollama ollama pull llama3
docker compose exec ollama ollama pull nomic-embed-text

# 5. Optional: pull extra models
docker compose exec ollama ollama pull mistral
docker compose exec ollama ollama pull codellama
```

---

## Development (without Docker)

### Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# Assumes Ollama running locally on :11434
# and ChromaDB running locally on :8001
cp ../.env.example .env
# Edit OLLAMA_BASE_URL and CHROMA_HOST as needed

uvicorn app.main:app --reload --port 8000
```

API docs → http://localhost:8000/api/docs

### Frontend

```bash
cd frontend
npm install
npm run dev   # → http://localhost:5173
```

Proxies `/api` to `http://localhost:8000` (see `vite.config.ts`).

---

## Configuration (`.env`)

| Variable | Default | Description |
|----------|---------|-------------|
| `SECRET_KEY` | `change-me` | JWT signing key — **change this** |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` | 7 days |
| `DEFAULT_MODEL` | `llama3` | Ollama model used when none selected |
| `OLLAMA_BASE_URL` | `http://ollama:11434` | Ollama URL |
| `CHROMA_HOST` | `chromadb` | ChromaDB hostname |
| `CHROMA_TOKEN` | `changeme-chroma-token` | ChromaDB auth token — **change this** |
| `MAX_UPLOAD_SIZE_MB` | `50` | Max document upload size |
| `CHUNK_SIZE` | `1000` | RAG chunk size (characters) |
| `CHUNK_OVERLAP` | `200` | RAG chunk overlap |
| `RAG_TOP_K` | `5` | Number of chunks retrieved per query |

---

## Adding new models

```bash
# Pull any model from ollama.ai/library
docker compose exec ollama ollama pull mistral
docker compose exec ollama ollama pull codellama:13b
docker compose exec ollama ollama pull phi3

# They appear automatically in the sidebar dropdown
```

---

## Project structure

```
localchat/
├── backend/
│   ├── app/
│   │   ├── api/          # FastAPI routers (auth, chat, documents, models)
│   │   ├── core/         # Config, JWT security
│   │   ├── db/           # SQLAlchemy engine, session, Base
│   │   ├── models/       # ORM models (User, Conversation, Message)
│   │   └── services/     # OllamaService, RAGService
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── auth/     # LoginPage, RegisterPage
│   │   │   └── chat/     # ChatPage, Sidebar, MessageList, MessageBubble,
│   │   │                 # ChatInput, DocumentsPanel
│   │   ├── stores/       # Zustand: authStore, chatStore
│   │   ├── utils/        # api.ts (axios + fetch SSE)
│   │   └── types/        # TypeScript interfaces
│   └── Dockerfile
├── nginx/
│   └── nginx.conf
├── scripts/
│   └── setup.sh
├── docker-compose.yml
└── .env.example
```

---

## Production hardening checklist

- [ ] Set a strong random `SECRET_KEY` (64+ hex chars)
- [ ] Change `CHROMA_TOKEN` to a strong random value
- [ ] Enable HTTPS — add SSL cert to `nginx/ssl/` and update `nginx.conf`
- [ ] Restrict `CORS` origins in `backend/app/main.py`
- [ ] Set up regular SQLite backups (`/var/lib/docker/volumes/…`)
- [ ] Mount `ollama_data` volume to a fast SSD
- [ ] Set `APP_ENV=production` in `.env`

---

## Troubleshooting

**Ollama is slow / timing out**
→ Ensure your GPU drivers are installed and `docker compose` can see the GPU. Check `docker compose logs ollama`.

**nomic-embed-text not found**
→ Run `docker compose exec ollama ollama pull nomic-embed-text`.

**ChromaDB auth errors**
→ Ensure `CHROMA_TOKEN` in `.env` matches the value in `docker-compose.yml`.

**Frontend can't reach API**
→ In dev, check `vite.config.ts` proxy. In Docker, check Nginx logs: `docker compose logs nginx`.

---

## License

MIT
