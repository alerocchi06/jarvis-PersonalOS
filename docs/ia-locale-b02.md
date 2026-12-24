# Mark XIII.2 · B02 — Separazione dei processi, uso remoto e scenario «Mac spento, mini PC acceso»

Progetto architetturale verificato sul codice del 20 dicembre 2026 (`lib/iaLocale.js`, `lib/storeParts/mac.js`, `mac-companion/jarvis-mausbot.mjs`). Nessuna porta esposta su Internet, nessuna migrazione database.

## 1. Perché i processi vanno tenuti separati

- **App web su Vercel (`fra1`):** un indirizzo `http://127.0.0.1:11434` visto da Vercel punta al contenitore serverless di Vercel, **non** al Mac di casa.
- **Prima prova sul Mac (B03–B05):** Jarvis gira in locale sul Mac (`npm run dev:prova`, porta `3005`, profilo `prova`) nello stesso ambiente del motore locale su `127.0.0.1`. Zero rete esterna, zero porte aperte.
- **Divieto esplicito:** non aprire mai la porta del motore locale sul router né usare HTTP pubblico (`lib/iaLocale.js` blocca comunque HTTP pubblico e metadata cloud).

## 2. Uso remoto (iPhone → Vercel → casa) senza porte aperte

Il ponte Mac esistente (`mac-companion/jarvis-mausbot.mjs`) usa già il modello sicuro **polling in uscita**:

```mermaid
flowchart LR
  Phone["iPhone / Browser"] -->|"HTTPS"| Vercel["Jarvis su Vercel + Supabase"]
  Mac["Ponte Mac (polling in uscita)"] -->|"POST /api/mac/poll (x-mac-secret)"| Vercel
  Mac -->|"127.0.0.1"| LocalLLM["Motore IA locale"]
  Mac -->|"POST /api/mac/esito"| Vercel
```

- **Zero porte in ingresso** su Mac o mini PC.
- **Autenticazione:** `x-mac-secret` su HTTPS.
- **Gestione code esistente (`lib/storeParts/mac.js`):** coda `mac_commands` con scadenza automatica (`MAC_COMMAND_TTL_MS` per comandi Mac, `MAUSBOT_JOB_TTL_MS = 24h` per i bot).

## 3. Scenario «Mac spento, mini PC acceso»

Oggi `claimNextMacCommand()` (`lib/storeParts/mac.js:23`) assegna il primo comando in attesa senza distinguere il tipo di macchina. Se si aggiungesse un mini PC, servirebbe separare nettamente i due tipi di lavoro per evitare che il mini PC prenda comandi impossibili da eseguire:

| Tipo di lavoro | Dove può girare | Se il Mac è spento e il mini PC è acceso |
|---|---|---|
| **Lavori solo-Mac** (Excel in `~/Jarvis-Documenti`, correzioni in `Library/Application Support/Jarvis/Studio`, Note Apple, schermo, musica, microfono) | Solo **ponte Mac** | Restano in coda (TTL 24h) fino alla riaccensione del Mac. Il mini PC **non li reclama**. |
| **Lavori solo-AI / coda notturna** (domande generiche ai bot, riassunti/flashcard su file esplicitamente copiati nel mini PC) | **Mini PC** (o Mac se acceso) | Il mini PC li reclama via polling in uscita, usa il proprio motore locale su `127.0.0.1` e restituisce l’esito a Jarvis. |

- **Nessun acquisto deciso ora:** questa separazione si attiverà nel codice solo se le prove B03–B05 sul Mac dimostrano un vantaggio reale e se Mario decide di usare un secondo computer.
- **Sicurezza dispositivi:** ogni dispositivo non associato senza `x-mac-secret` valido riceve `401` (`app/api/mac/poll/route.js:13`).
