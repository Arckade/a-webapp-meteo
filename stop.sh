#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_FILE="$ROOT/.run/pids"

kill_tree() {
  local pid="$1" sig="$2" pgid
  if pgid="$(ps -o pgid= -p "$pid" 2>/dev/null | tr -d ' ')"; then
    if [ -n "$pgid" ] && [ "$pgid" = "$pid" ]; then
      kill "-$sig" -- "-$pid" 2>/dev/null && return 0
    fi
  fi
  if kill "-$sig" "$pid" 2>/dev/null; then
    pkill "-$sig" -P "$pid" 2>/dev/null || true
    return 0
  fi
  return 1
}

if [ ! -f "$PID_FILE" ]; then
  echo "nessuna istanza registrata"
  exit 0
fi

names=()
pids=()
while read -r name pid; do
  [ -z "${name:-}" ] && continue
  names+=("$name")
  pids+=("$pid")
done <"$PID_FILE"

for i in "${!pids[@]}"; do
  if kill -0 "${pids[$i]}" 2>/dev/null; then
    kill_tree "${pids[$i]}" TERM || true
    echo "arresto ${names[$i]} (pid ${pids[$i]})"
  else
    echo "${names[$i]} non in esecuzione (pid ${pids[$i]})"
  fi
done

for _ in $(seq 1 20); do
  alive=0
  for pid in "${pids[@]}"; do
    kill -0 "$pid" 2>/dev/null && alive=1
  done
  [ "$alive" -eq 0 ] && break
  sleep 0.5
done

for i in "${!pids[@]}"; do
  if kill -0 "${pids[$i]}" 2>/dev/null; then
    kill_tree "${pids[$i]}" KILL || true
    echo "forzato ${names[$i]} (pid ${pids[$i]})"
  fi
done

rm -f "$PID_FILE"
echo "fermato"
