#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
errore() { echo "$1" >&2; exit 1; }
[[ "$(uname -m)" == arm64 ]] || errore "È richiesto un Mac Apple Silicon."
[[ "$(sw_vers -productVersion | cut -d. -f1)" -ge 14 ]] || errore "Serve macOS 14 o successivo."
modo=installa
if [[ "${1:-}" == --pacchetto ]]; then modo=pacchetto; shift; fi
nome="${1:-}"
sito="${2:-}"
if [[ -z "$nome" ]]; then
    read -r -p "Nome dell’app e richiamo vocale [Jarvis] " nome
    nome="${nome:-Jarvis}"
fi
if [[ -z "$sito" ]]; then
    read -r -p "Indirizzo HTTPS del tuo assistente, senza il percorso di accesso " sito
fi
sito="${sito%/}"
schema='^[[:alpha:]]+([ -][[:alpha:]]+)*$'
[[ "$nome" =~ $schema && ${#nome} -le 30 ]] || errore "Scegli un nome di massimo 30 lettere, con spazi o trattini."
[[ "$sito" =~ ^https://[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?$ && "$sito" != *..* ]] || errore "Inserisci il tuo dominio HTTPS senza percorsi, credenziali o parametri."
dest="$HOME/Applications/$nome.app"
if [[ "$modo" == installa && ( -e "$dest" || -L "$dest" ) ]]; then
    errore "Esiste già $dest. Chiudila e spostala prima di installare, oppure scegli un altro nome."
fi
bin=./Assistente
if [[ ! -x "$bin" ]]; then
    if [[ ! -x build/Assistente || Jarvis.swift -nt build/Assistente || VoceMotore.swift -nt build/Assistente || AudioSicuro.m -nt build/Assistente || AudioSicuro.h -nt build/Assistente || FreefallCore.swift -nt build/Assistente || Schermo.swift -nt build/Assistente || Controlli.swift -nt build/Assistente || Memoria.swift -nt build/Assistente || RicordiDialogo.swift -nt build/Assistente || Permessi.swift -nt build/Assistente ]]; then bash build.sh; fi
    bin=build/Assistente
fi
stage=$(mktemp -d)
app="$stage/$nome.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp -X "$bin" "$app/Contents/MacOS/$nome"
cp -X Freefall-LICENSE Jarvis.icns "$app/Contents/Resources/"
plist="$app/Contents/Info.plist"
cp -X Info.plist "$plist"
id=$(printf '%s' "$sito" | shasum -a 256 | cut -c1-24)
bundle="org.personalos.assistente.$id"
if [[ "$modo" == pacchetto && -n "${ID_AGGIORNAMENTO:-}" ]]; then bundle="$ID_AGGIORNAMENTO"; fi
plutil -replace CFBundleIdentifier -string "$bundle" "$plist"
plutil -replace CFBundleName -string "$nome" "$plist"
plutil -replace CFBundleExecutable -string "$nome" "$plist"
plutil -insert CFBundleDisplayName -string "$nome" "$plist"
plutil -insert SitoAssistente -string "$sito/" "$plist"
firma="${FIRMA_JARVIS:--}"
if [[ "$firma" == "-" ]] && security find-identity -v -p codesigning 2>/dev/null | grep -q '"Jarvis Locale"'; then
    firma="Jarvis Locale"
fi
codesign --force --sign "$firma" --options runtime --entitlements audio.plist "$app"
codesign --verify --deep --strict "$app"
codesign -d --entitlements :- "$app" 2>/dev/null > "$stage/permessi.plist"
/usr/libexec/PlistBuddy -c 'Print :com.apple.security.personal-information.location' "$stage/permessi.plist" | grep -qx true || errore "Firma senza permesso di localizzazione"
"$app/Contents/MacOS/$nome" --verifica
if [[ "$modo" == pacchetto ]]; then
    mkdir -p build
    ditto -c -k --norsrc --noextattr --keepParent "$app" "build/$nome-Mac.zip"
    echo "Pacchetto pronto in build/$nome-Mac.zip"
else
    mkdir -p "$HOME/Applications"
    mkdir "$dest" || errore "Destinazione occupata."
    ditto "$app" "$dest"
    codesign --verify --deep --strict "$dest"
    echo "$nome è in Applicazioni. Apri l’app e accedi al tuo sito."
    open "$dest"
fi
