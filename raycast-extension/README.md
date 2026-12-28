# Jarvis — estensione Raycast

Cattura veloce per Jarvis dal Mac, senza aprire il browser: apri Raycast
(⌘ Spazio di default), scrivi "Cattura per Jarvis" seguito dalla frase,
Invio. Stessa barra di cattura dell'app — Jarvis smista da solo dove va
(task, spesa, nota, appuntamento...).

## Perché esiste un'eccezione al JavaScript-only del resto del repo

Il resto di Jarvis è JavaScript per regola di casa (vedi `AGENTS.md`).
Raycast impone TypeScript e la sua toolchain (`ray build`/`ray develop`):
questa cartella è volutamente fuori dall'app Next.js — un progetto a sé,
mai importato da `app/`, `components/` o `lib/`.

## Setup

1. `npm install` in questa cartella.
2. `npm run dev` — apre Raycast in modalità sviluppo con l'estensione caricata.
3. La prima volta che lanci il comando, Raycast chiede due preferenze:
   - **Indirizzo di Jarvis**: l'URL di produzione (es. `https://IL-TUO-JARVIS.vercel.app`).
   - **Chiave API**: lo stesso valore della variabile d'ambiente `API_SECRET`
     impostata su Vercel per Jarvis — non è la password di accesso al
     sito, è un segreto separato pensato apposta per script e
     integrazioni come questa (vedi `proxy.js` nell'app). Se `API_SECRET`
     non è ancora impostata su Vercel, va aggiunta lì prima (Project
     Settings → Environment Variables), poi ridistribuita.

## Pubblicazione privata (facoltativa)

`npm run build` produce l'estensione installabile; per tenerla solo per
te non serve pubblicarla sullo Store di Raycast — `ray develop` la tiene
attiva localmente. Per un'installazione più stabile (non legata al
terminale aperto), `npx ray publish` la carica sul tuo account Raycast
come estensione privata.
