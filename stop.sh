#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Buscando procesos activos de Dilo con Dibujos..."

PIDS=""

# 1. Procesos específicos de este repositorio (start.sh, backend jar, vite, npm dev)
MATCHED_PIDS="$(pgrep -f "$ROOT_DIR/backend/target/dilo-con-dibujos-backend|$ROOT_DIR/frontend/node_modules/.bin/vite|$ROOT_DIR/frontend.*run dev|start\.sh" 2>/dev/null || true)"
if [[ -n "$MATCHED_PIDS" ]]; then
  PIDS="$PIDS $MATCHED_PIDS"
fi

# 2. Procesos escuchando en los puertos de la app (8083 y 5173)
PORT_PIDS="$(lsof -tiTCP:8083 -tiTCP:5173 -sTCP:LISTEN 2>/dev/null || true)"
if [[ -n "$PORT_PIDS" ]]; then
  PIDS="$PIDS $PORT_PIDS"
fi

# 3. Cualquier proceso npm run dev detenido/suspendido con --port 5173
NPM_DEV_PIDS="$(pgrep -f "npm run dev --port 5173" 2>/dev/null || true)"
if [[ -n "$NPM_DEV_PIDS" ]]; then
  PIDS="$PIDS $NPM_DEV_PIDS"
fi

# Deduplicar y excluir el propio script
UNIQUE_PIDS=""
for pid in $PIDS; do
  if [[ "$pid" != "$$" && "$pid" != "$PPID" ]]; then
    if [[ " $UNIQUE_PIDS " != *" $pid "* ]]; then
      UNIQUE_PIDS="$UNIQUE_PIDS $pid"
    fi
  fi
done
UNIQUE_PIDS="$(echo "$UNIQUE_PIDS" | xargs 2>/dev/null || true)"

if [[ -z "$UNIQUE_PIDS" ]]; then
  echo "No hay procesos de Dilo con Dibujos corriendo (puertos 8083 y 5173 libres)."
  exit 0
fi

echo "Deteniendo procesos: $UNIQUE_PIDS"
# Reanudar procesos suspendidos (Ctrl+Z) para que procesen SIGTERM limpiamente
kill -CONT $UNIQUE_PIDS 2>/dev/null || true
kill -TERM $UNIQUE_PIDS 2>/dev/null || true

# Esperar hasta 3 segundos a que cierren limpiamente
for _ in 1 2 3 4 5 6; do
  STILL_ALIVE=""
  for pid in $UNIQUE_PIDS; do
    if kill -0 "$pid" 2>/dev/null; then
      STILL_ALIVE="$STILL_ALIVE $pid"
    fi
  done
  if [[ -z "$(echo "$STILL_ALIVE" | xargs 2>/dev/null || true)" ]]; then
    break
  fi
  sleep 0.5
done

# Forzar cierre si alguno no respondió a SIGTERM
STILL_ALIVE=""
for pid in $UNIQUE_PIDS; do
  if kill -0 "$pid" 2>/dev/null; then
    STILL_ALIVE="$STILL_ALIVE $pid"
  fi
done
STILL_ALIVE="$(echo "$STILL_ALIVE" | xargs 2>/dev/null || true)"
if [[ -n "$STILL_ALIVE" ]]; then
  echo "Forzando cierre de procesos remanentes: $STILL_ALIVE"
  kill -9 $STILL_ALIVE 2>/dev/null || true
  sleep 0.5
fi

echo "Listo: Dilo con Dibujos detenido correctamente (puertos 8083 y 5173 libres)."
