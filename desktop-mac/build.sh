#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p build/cache
cp Jarvis.swift build/main.swift
clang -target arm64-apple-macos14.0 -fobjc-arc -O2 -c AudioSicuro.m -o build/AudioSicuro.o
swiftc -swift-version 5 -target arm64-apple-macos14.0 -module-cache-path "$PWD/build/cache" -import-objc-header AudioSicuro.h -O build/main.swift VoceMotore.swift FreefallCore.swift Schermo.swift Controlli.swift Memoria.swift RicordiDialogo.swift Permessi.swift build/AudioSicuro.o -o build/Assistente
stage=$(mktemp -d)
kit="$stage/Installa assistente"
mkdir "$kit"
cp -X build/Assistente Freefall-LICENSE Installa.command Info.plist audio.plist Jarvis.icns README.md "$kit/"
ditto -c -k --norsrc --noextattr --keepParent "$kit" build/Installa-Mac.zip
if [[ $# -gt 0 ]]; then
    bash Installa.command --pacchetto "$@"
fi
