#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# setup.sh  —  One-shot bootstrap for LocalChat AI
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

CYAN='\033[0;36m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'

log()  { echo -e "${CYAN}[setup]${NC} $*"; }
ok()   { echo -e "${GREEN}[ok]${NC} $*"; }
warn() { echo -e "${YELLOW}[warn]${NC} $*"; }
err()  { echo -e "${RED}[error]${NC} $*"; exit 1; }

# ── Preflight checks ──────────────────────────────────────────────────────────
command -v docker   &>/dev/null || err "Docker not installed"
command -v docker compose &>/dev/null || err "Docker Compose (v2) not installed"

# ── Env file ──────────────────────────────────────────────────────────────────
if [[ ! -f .env ]]; then
    log "Creating .env from .env.example …"
    cp .env.example .env
    # Generate a random SECRET_KEY
    SECRET=$(python3 -c "import secrets; print(secrets.token_hex(32))" 2>/dev/null || openssl rand -hex 32)
    sed -i "s/change-me-to-a-random-64-char-string-in-production/$SECRET/" .env
    ok ".env created — review it before going to production"
fi

# ── Build & start ─────────────────────────────────────────────────────────────
log "Building containers (this may take a few minutes on first run) …"
docker compose build

log "Starting services …"
docker compose up -d

# ── Wait for Ollama ───────────────────────────────────────────────────────────
log "Waiting for Ollama to be healthy …"
for i in $(seq 1 30); do
    if docker compose exec -T ollama curl -sf http://localhost:11434/api/tags &>/dev/null; then
        ok "Ollama is up"
        break
    fi
    [[ $i -eq 30 ]] && err "Ollama didn't start in time — check logs with: docker compose logs ollama"
    sleep 4
done

# ── Pull default models ───────────────────────────────────────────────────────
MODELS=("llama3" "nomic-embed-text")

for model in "${MODELS[@]}"; do
    log "Pulling model: $model …"
    docker compose exec -T ollama ollama pull "$model" || warn "Failed to pull $model — pull it manually later"
done

# ── Done ──────────────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}╔══════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║         LocalChat AI is ready!                       ║${NC}"
echo -e "${GREEN}╠══════════════════════════════════════════════════════╣${NC}"
echo -e "${GREEN}║  App:       http://localhost                         ║${NC}"
echo -e "${GREEN}║  API docs:  http://localhost/api/docs                ║${NC}"
echo -e "${GREEN}║  Ollama:    http://localhost:11434                   ║${NC}"
echo -e "${GREEN}║  ChromaDB:  http://localhost:8001                   ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════════════╝${NC}"
echo ""
echo "  Register at http://localhost/register and start chatting!"
echo "  Logs: docker compose logs -f"
echo "  Stop: docker compose down"
