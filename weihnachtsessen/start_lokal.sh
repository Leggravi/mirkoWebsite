#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
SERVER_PID=""
TEMP_BACKUP=""
PORT_FILE=""
PORT=""

show_error() {
  if command -v zenity >/dev/null 2>&1; then
    zenity --error --title="Lokale Vorschau" --text="$1" >/dev/null 2>&1 || true
  else
    printf 'Fehler: %s\n' "$1" >&2
  fi
}

cleanup() {
  if [[ -n "$SERVER_PID" ]]; then
    kill "$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
  fi
  if [[ -n "$TEMP_BACKUP" && -f "$TEMP_BACKUP" ]]; then
    rm -f -- "$TEMP_BACKUP"
  fi
  if [[ -n "$PORT_FILE" && -f "$PORT_FILE" ]]; then
    rm -f -- "$PORT_FILE"
  fi
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if ! command -v zenity >/dev/null 2>&1; then
  show_error "Zenity ist nicht installiert. Installiere es und starte das Skript erneut."
  exit 1
fi
if ! command -v python3 >/dev/null 2>&1; then
  show_error "Python 3 ist nicht installiert."
  exit 1
fi
if [[ ! -f "$SCRIPT_DIR/index.html" || ! -f "$SCRIPT_DIR/local-preview.js" ]]; then
  show_error "Die Weihnachtsessen-Webseite wurde neben dem Skript nicht gefunden."
  exit 1
fi

if ! BACKUP_FILE="$(zenity --file-selection --title="Weihnachtsessen-Sicherung auswählen" --file-filter="JSON-Sicherungen | *.json" 2>/dev/null)"; then
  exit 0
fi
if [[ ! -f "$BACKUP_FILE" || ! -r "$BACKUP_FILE" ]]; then
  show_error "Die ausgewählte Datei kann nicht gelesen werden."
  exit 1
fi
if ! python3 -c 'import json,sys; f=open(sys.argv[1],encoding="utf-8"); d=json.load(f); sys.exit(0 if isinstance(d,dict) and isinstance(d.get("participants"),list) and isinstance(d.get("settings"),list) else 1)' "$BACKUP_FILE" >/dev/null 2>&1; then
  show_error "Die ausgewählte Datei ist keine gültige Weihnachtsessen-Sicherung."
  exit 1
fi

if ! TEMP_BACKUP="$(mktemp "$SCRIPT_DIR/.local-preview.XXXXXX.json")"; then
  show_error "Die temporäre Vorschau-Datei konnte nicht angelegt werden."
  exit 1
fi
if ! cp -- "$BACKUP_FILE" "$TEMP_BACKUP"; then
  show_error "Die Sicherung konnte nicht für die Vorschau vorbereitet werden."
  exit 1
fi

if ! PORT_FILE="$(mktemp "${TMPDIR:-/tmp}/weihnachtsessen-port.XXXXXX")"; then
  show_error "Die lokale Vorschau konnte nicht vorbereitet werden."
  exit 1
fi

python3 - "$SCRIPT_DIR" "$PORT_FILE" <<'PY' >/dev/null 2>&1 &
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

directory, port_file = sys.argv[1:]
handler = partial(SimpleHTTPRequestHandler, directory=directory)
for candidate in range(8000, 8011):
    try:
        server = ThreadingHTTPServer(("127.0.0.1", candidate), handler)
    except OSError:
        continue
    with open(port_file, "w", encoding="ascii") as output:
        output.write(str(server.server_address[1]))
    server.serve_forever()
    break
else:
    raise SystemExit(1)
PY
SERVER_PID=$!

for ((attempt = 0; attempt < 20; attempt++)); do
  if [[ -s "$PORT_FILE" ]]; then
    PORT="$(<"$PORT_FILE")"
    break
  fi
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then
    break
  fi
  sleep 0.1
done

if [[ -z "$PORT" ]]; then
  kill "$SERVER_PID" 2>/dev/null || true
  wait "$SERVER_PID" 2>/dev/null || true
  SERVER_PID=""
  show_error "Es konnte kein freier lokaler Port zwischen 8000 und 8010 gestartet werden."
  exit 1
fi

PREVIEW_NAME="${TEMP_BACKUP##*/}"
PREVIEW_URL="http://127.0.0.1:$PORT/?preview=$PREVIEW_NAME"
INFO_TEXT="Die schreibgeschützte Vorschau läuft nur auf diesem Rechner.\n\n$PREVIEW_URL\n\nZum Beenden dieses Fensters wird der lokale Server gestoppt und die temporäre Sicherung gelöscht."

if ! command -v xdg-open >/dev/null 2>&1 || ! xdg-open "$PREVIEW_URL" >/dev/null 2>&1; then
  INFO_TEXT="Der Browser konnte nicht automatisch geöffnet werden. Öffne diese Adresse:\n\n$PREVIEW_URL\n\n$INFO_TEXT"
fi

zenity --info --title="Lokale Vorschau läuft" --text="$INFO_TEXT" --ok-label="Vorschau beenden" --width=460 || true
