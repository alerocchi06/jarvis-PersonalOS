#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p build/cache
swiftc -swift-version 5 -target arm64-apple-macos14.0 -module-cache-path "$PWD/build/cache" -O Jarvis.swift -o build/Assistente
stage=$(mktemp -d)
kit="$stage/Installa assistente"
mkdir "$kit"
cp -X build/Assistente Installa.command Info.plist audio.plist Jarvis.icns README.md "$kit/"
ditto -c -k --norsrc --noextattr --keepParent "$kit" build/Installa-Mac.zip
if [[ $# -gt 0 ]]; then
    bash Installa.command --pacchetto "$@"
fi
