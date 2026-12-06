#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_DIR="$ROOT/.run"
PID_FILE="$RUN_DIR/pids"
API_PORT=8000
WEB_PORT=3000
API_URL="http://127.0.0.1:$API_PORT"
WEB_URL="http://127.0.0.1:$WEB_PORT"

die() {
  echo "errore: $*" >&2
  exit 1
}

port_busy() {
  ss -ltn 2>/dev/null | awk '{print $4}' | grep -q ":$1$"
}

wait_for() {
  local url="$1" attempts="$2" i
  for ((i = 0; i < attempts; i++)); do
    if curl -sf -o /dev/null "$url"; then
      return 0
    fi
    sleep 0.5
  done
  return 1
}

mkdir -p "$RUN_DIR"

if [ -f "$PID_FILE" ]; then
  running=0
  while read -r name pid; do
    [ -z "${name:-}" ] && continue
    if kill -0 "$pid" 2>/dev/null; then
      echo "già in esecuzione: $name (pid $pid)"
      running=1
    fi
  done <"$PID_FILE"
  if [ "$running" -eq 1 ]; then
    die "usa ./stop.sh prima di riavviare"
  fi
  rm -f "$PID_FILE"
fi

[ -x "$ROOT/api/.venv/bin/uvicorn" ] || die "manca api/.venv: crea il venv e installa api/requirements.txt"
[ -f "$ROOT/api/.env" ] || die "manca api/.env"
[ -f "$ROOT/web/.env.local" ] || die "manca web/.env.local"
[ -d "$ROOT/web/node_modules" ] || die "manca web/node_modules: esegui npm install in web/"

if port_busy "$API_PORT"; then
  die "la porta $API_PORT è già occupata"
fi
if port_busy "$WEB_PORT"; then
  die "la porta $WEB_PORT è già occupata"
fi

cd "$ROOT/api"
setsid .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port "$API_PORT" --reload \
  >"$RUN_DIR/api.log" 2>&1 &
echo "api $!" >>"$PID_FILE"

cd "$ROOT/web"
setsid npm run dev -- --port "$WEB_PORT" >"$RUN_DIR/web.log" 2>&1 &
echo "web $!" >>"$PID_FILE"

cd "$ROOT"

echo "avvio in corso..."
if wait_for "$API_URL/health" 40; then
  echo "api pronta:  $API_URL (health: $API_URL/health)"
else
  echo "api non risponde su $API_URL — controlla $RUN_DIR/api.log"
fi

if wait_for "$WEB_URL/" 120; then
  echo "web pronta:  $WEB_URL"
else
  echo "web non risponde su $WEB_URL — controlla $RUN_DIR/web.log"
fi

echo
echo "log:      tail -f $RUN_DIR/api.log $RUN_DIR/web.log"
echo "arresto:  ./stop.sh"
