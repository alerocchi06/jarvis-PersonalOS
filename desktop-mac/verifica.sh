#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
bash build.sh
prova=$(mktemp -d)
ditto -x -k build/Installa-Mac.zip "$prova"
cd "$prova/Installa assistente"
export HOME="$prova/utente"
mkdir -p "$HOME/Applications/Luna.app"
fallisce() { if bash Installa.command "$@"; then echo "Doveva rifiutare $1"; exit 1; fi; }
fallisce "Luna" https://example.org
fallisce "../nome" https://example.org
fallisce "Luna Blu" http://example.org
fallisce "Luna Blu" https://utente@example.org
fallisce "Luna Blu" https://example.org/login
for nome in "Luna Blu" "Jarvis" "Stella-Mia"; do
    bash Installa.command --pacchetto "$nome" https://example.org
    ditto -x -k "build/$nome-Mac.zip" "$prova"
    app="$prova/$nome.app"
    codesign --verify --deep --strict "$app"
    [[ "$(plutil -extract CFBundleName raw "$app/Contents/Info.plist")" == "$nome" ]]
    [[ "$(plutil -extract SitoAssistente raw "$app/Contents/Info.plist")" == https://example.org/ ]]
    "$app/Contents/MacOS/$nome" --verifica
done
