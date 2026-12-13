# Guida completa all'installazione di Jarvis (da zero)

Questa guida spiega passo per passo come replicare **ogni singolo pezzo** di Jarvis su una macchina nuova: app web, database Supabase, deploy su Vercel, sveglie automatiche (check-in voli ogni 15 minuti, offerte, ricerche), **ponte Mac per i bot AI locali**, **scorciatoia Mac "chiedi su ciò che ho sullo schermo"**, **Secondo Cervello documentale + Note di Apple**, **WhatsApp**, **Gmail/Calendari**, voce, notifiche Push e scorciatoie iPhone.

> **🤖 Non sai programmare? Fallo installare alla tua AI (1 copia-incolla)**
> Apri questa cartella in **Claude Code**, **Antigravity**, **Cursor**, **OpenCode** o **Codex** e incolla questo messaggio:
>
> ```text
> Leggi docs/installazione.md e .env.example. Guidami passo-passo a installare e configurare Jarvis da zero sul mio computer, una domanda alla volta, in italiano semplice. Chiedimi prima quali moduli opzionali voglio (solo base, WhatsApp, voli/check-in, ponte Mac, scorciatoia schermo), genera tu i segreti casuali, guidami dove cliccare su Supabase/Vercel e verifica che funzioni tutto con npm test. Non stampare mai le mie chiavi in chat.
> ```

> Tutte le integrazioni oltre il blocco **Obbligatorio** (Step 1–3) sono **opzionali**: puoi accenderle una alla volta quando ti servono.

---

## Indice

1. [Requisiti](#1-requisiti)
2. [Scarica il progetto e crea `.env.local`](#2-scarica-il-progetto-e-crea-envlocal)
3. [Database Supabase (schema e migrazioni)](#3-database-supabase-schema-e-migrazioni)
4. [Avvio in locale e ambiente di prova isolato](#4-avvio-in-locale-e-ambiente-di-prova-isolato)
5. [Pubblicazione online su Vercel](#5-pubblicazione-online-su-vercel)
6. [Sveglie frequenti gratis su Supabase (`pg_cron`: voli, offerte, ricerche)](#6-sveglie-frequenti-gratis-su-supabase-pg_cron-voli-offerte-ricerche)
7. [Ponte Mac per i bot AI locali (`jarvis-mausbot.mjs`) + MCP sicuro](#7-ponte-mac-per-i-bot-ai-locali-jarvis-mausbotmjs--mcp-sicuro)
8. [Secondo Cervello sul Mac (`~/Jarvis-Documenti` + Note di Apple)](#8-secondo-cervello-sul-mac-jarvis-documenti--note-di-apple)
9. [WhatsApp Cloud API (Meta) + Mini-Podcast vocale (`/podcast`)](#9-whatsapp-cloud-api-meta--mini-podcast-vocale-podcast)
10. [Gmail, Calendari (Google, Apple iCal/CalDAV) e Voli automatici](#10-gmail-calendari-google-apple-icalcaldav-e-voli-automatici)
11. [Voce neurale, Notifiche Push, iOS Shortcuts e altri moduli opzionali](#11-voce-neurale-notifiche-push-ios-shortcuts-e-altri-moduli-opzionali)

---

## 1. Requisiti

### Obbligatori (per partire in 10 minuti)
- **Node.js 20+** (`node -v`)
- Un account gratuito **[Supabase](https://supabase.com)** (database Postgres + sveglie `pg_cron`)
- Una chiave API **[Anthropic](https://console.anthropic.com)** (usata per classificare le catture e per i dati privati: soldi, salute, posta)

### Consigliati (gratuiti)
- Una chiave **[Groq](https://console.groq.com)** — AI gratuita e ricerca web gratuita (`browser_search`) per compiti non sensibili, biglietti, notizie e paracadute voli
- Un account **[Vercel](https://vercel.com)** per pubblicare online
- Un **Mac** (opzionale) se vuoi far girare i bot AI locali in background e il Secondo Cervello documentale

---

## 2. Scarica il progetto e crea `.env.local`

```bash
git clone <URL-DEL-REPOSITORY>
cd jarvis
npm install
cp .env.example .env.local
```

Genera le chiavi casuali di sicurezza (una stringa diversa per ciascuna variabile):

```bash
openssl rand -hex 32   # ripetilo per AUTH_SECRET, CRON_SECRET, RICERCHE_CRON_SECRET, API_SECRET, MAC_SECRET, MCP_TOKEN
```

Compila il blocco **Required** dentro `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://IL-TUO-PROGETTO.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...            # solo lato server, MAI nel browser
DASHBOARD_PASSWORD=una-password-robusta
AUTH_SECRET=stringa-casuale-1
CRON_SECRET=stringa-casuale-2
RICERCHE_CRON_SECRET=stringa-casuale-3      # per le sveglie Supabase pg_cron
API_SECRET=stringa-casuale-4                # per iOS Shortcuts (/api/siri)
ANTHROPIC_API_KEY=sk-ant-...

# Profilo app (vedi lib/app.js)
NEXT_PUBLIC_APP=jarvis
NEXT_PUBLIC_APP_URL=http://localhost:3000
USER_ID=me
USER_TIMEZONE=Europe/Rome

# Consigliato (gratuito): catena AI a costo zero con ripiego automatico
# (ordine predefinito: Nemotron 3 Ultra su NVIDIA NIM → Nemotron 3 Ultra su OpenRouter → Groq → Gemini)
NVIDIA_API_KEY=nvapi-...        # consigliato: NVIDIA Nemotron 3 Ultra 550B su NVIDIA NIM
OPENROUTER_API_KEY=sk-or-...    # opzionale: NVIDIA Nemotron 3 Ultra gratis (:free)
GROQ_API_KEY=gsk_...            # consigliato: velocissimo + ricerca web integrata
GEMINI_API_KEY=AIza...          # opzionale: Google Gemini 2.5 Flash gratis
# FREE_LLM_PROVIDER=groq        # opzionale: per cambiare il primo servizio della catena
```

---

## 3. Database Supabase (schema e migrazioni)

1. Crea un nuovo progetto gratuito su **[Supabase](https://supabase.com)**.
2. Vai in **Project Settings → API** e copia `Project URL` (`NEXT_PUBLIC_SUPABASE_URL`) e la chiave `service_role` (`SUPABASE_SERVICE_ROLE_KEY`) dentro `.env.local`.
3. Apri **SQL Editor** su Supabase ed esegui:
   - **`supabase/schema_jarvis.sql`** (idempotente: crea tutte le tabelle con **Row Level Security attiva e zero policy pubbliche**, così nessuno può leggere il DB senza chiave server).
   - Le migrazioni numerate più recenti in **`supabase/migration_*.sql`** che aggiungono le tabelle/colonne introdotte dopo lo schema base (in particolare `migration_058_mac_commands.sql` per il ponte Mac, `migration_060_fase_b.sql` per le automazioni, `migration_063_notifiche.sql` per la pagina Notifiche, `migration_070_altre_caselle.sql` per caselle email secondarie).
   > Puoi stampare una singola migrazione da terminale con `npm run migrazione -- 070`.

---

## 4. Avvio in locale e ambiente di prova isolato

```bash
npm run dev          # avvia Jarvis su http://localhost:3000
npm test             # esegue tutti i test unitari (zero server/DB richiesti)
```

### Ambiente di prova isolato (non tocca mai i tuoi dati reali)
```bash
npm run prova:dati   # popola dati finti per USER_ID=prova (rifiuta qualsiasi altro utente)
npm run dev:prova    # avvia il server di prova su http://localhost:3005
npm run e2e:prova    # prove dal vivo su rotte e browser mobile (390 px)
npm run qualita      # misura tutte le schermate (390/1440 px, scuro/chiaro): sbordi, tasti <40px, contrasto <4,5:1
```

---

## 5. Pubblicazione online su Vercel

1. Importa il repository su **[Vercel](https://vercel.com/new)**.
2. In **Settings → Environment Variables** (ambiente *Production*) copia tutte le variabili compilate in `.env.local`, sostituendo:
   ```env
   NEXT_PUBLIC_APP_URL=https://IL-TUO-JARVIS.vercel.app
   ```
3. Premi **Deploy**. I cron giornalieri definiti in `vercel.json` (riepilogo mattutino, sera, biglietti Gmail, promemoria pasti/medicine, abbonamenti, backup) si attivano automaticamente.
4. Apri `https://IL-TUO-JARVIS.vercel.app` ed entra con `DASHBOARD_PASSWORD`.

---

## 6. Sveglie frequenti gratis su Supabase (`pg_cron`: voli, offerte, ricerche)

Il piano gratuito di Vercel permette al massimo 1 esecuzione al giorno per rotta. Per far girare gratis i controlli ogni 1–15 minuti usa **`pg_cron` + `pg_net`** integrati in Supabase:

1. In **Supabase → Database → Extensions**, attiva **`pg_cron`** e **`pg_net`**.
2. In **Supabase → SQL Editor**, salva una sola volta nel Vault lo stesso valore che hai messo in `RICERCHE_CRON_SECRET` su Vercel:
   ```sql
   select vault.create_secret(
     'LO_STESSO_VALORE_DI_RICERCHE_CRON_SECRET',
     'jarvis_cron_secret',
     'Segreto per le rotte /api/cron di Jarvis'
   );
   ```
3. Attiva le sveglie che desideri incollando nello SQL Editor i file in `supabase/` (sostituendo `IL-TUO-JARVIS.vercel.app` col tuo dominio):
   - **`supabase/cron_voli.sql`** *(ogni 15 minuti)* — controlla i voli in Viaggi e nei calendari iCal, accoda Ivy sul Mac se manca il terminal, attiva il paracadute web cloud se mancano ≤24h (o ≤2h dal check-in) e manda notifica + WhatsApp appena apre il check-in.
   - **`supabase/cron_offerte.sql`** *(ogni 15 minuti)* — controlla le offerte monitorate.
   - **`supabase/cron_ricerche.sql`** *(ogni minuto)* — fa avanzare le ricerche approfondite a pagina chiusa.
4. **Verifica sicura senza inviare messaggi** (`?prova=1` è una simulazione pura, non scrive nel DB e non manda nulla):
   ```bash
   curl -H "Authorization: Bearer LO_STESSO_VALORE_DI_RICERCHE_CRON_SECRET" \
     "https://IL-TUO-JARVIS.vercel.app/api/cron/voli?prova=1"
   ```
   Risposta attesa: `{"ok":true,"prova":true,"controllati":...}`.
5. Per controllare in qualsiasi momento gli ultimi giri su Supabase:
   ```sql
   select jobid, status, return_message, start_time
   from cron.job_run_details
   order by start_time desc
   limit 10;
   ```

---

## 7. Ponte Mac per i bot AI locali (`jarvis-mausbot.mjs`) + MCP sicuro

Il ponte Mac permette a Jarvis, alla Casa Pixel e a WhatsApp (`/agenti`) di far lavorare dei **bot AI locali sul tuo Mac** usando **OpenCode CLI in modalità headless** (zero app grafica aperta, ~0% batteria a riposo) collegati a Jarvis tramite **MCP sicuro (`?sicuro=1`)** che vieta l'accesso a soldi, salute ed email.

### 7.1 Variabili sul server (Vercel + `.env.local`) + tabella DB
1. Assicurati di aver eseguito **`supabase/migration_058_mac_commands.sql`** nell'SQL Editor di Supabase.
2. Imposta su **Vercel** (Production) e in `.env.local` due segreti casuali (`openssl rand -hex 32`):
   - `MAC_SECRET` — autentica il ponte Mac (`/api/mac/*`)
   - `MCP_TOKEN` — autentica il server MCP (`/api/mcp?sicuro=1`)

### 7.2 Installa OpenCode CLI e la chiave modello gratuita sul Mac
1. Installa **OpenCode CLI** (con Homebrew):
   ```bash
   brew install opencode
   which opencode   # di solito /opt/homebrew/bin/opencode
   ```
2. Crea una chiave gratuita su **[NVIDIA Build](https://build.nvidia.com)** (per il modello gratuito `nvidia/nvidia/nemotron-3-ultra-550b-a55b` usato di default in `mac-companion/jarvis-mausbot.mjs` — oppure cambia `DEFAULT_MODEL` nel file con qualsiasi modello configurato in OpenCode) e aggiungila a `~/.zprofile`:
   ```bash
   echo 'export NVIDIA_API_KEY="nvapi-LA-TUA-CHIAVE"' >> ~/.zprofile
   source ~/.zprofile
   ```
   *(Non scrivere mai questa chiave dentro i file del repository.)*

### 7.3 Collega OpenCode a Jarvis tramite MCP sicuro (`~/.config/opencode/opencode.json`)
Crea la cartella e il file `~/.config/opencode/opencode.json`:

```bash
mkdir -p ~/.config/opencode
```

Contenuto di **`~/.config/opencode/opencode.json`**:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "model": "nvidia/nvidia/nemotron-3-ultra-550b-a55b",
  "mcp": {
    "jarvis": {
      "type": "remote",
      "url": "https://IL-TUO-JARVIS.vercel.app/api/mcp?sicuro=1",
      "headers": {
        "Authorization": "Bearer IL_TUO_MCP_TOKEN"
      },
      "enabled": true
    }
  }
}
```

> **Perché `?sicuro=1` è fondamentale:** quell'endpoint (`lib/mcpSicuro.js`) espone ai bot esterni **solo** agenda, task, università, note e `aggiungi_ripasso` (flashcard FSRS). Soldi, spese, banca, salute, sonno ed email sono bloccati lato server.

### 7.4 Definisci i tuoi bot locali (`~/.openmausbot/bots.json` + `SOUL.md`)
Non serve installare nessuna app desktop pesante: il ponte legge semplicemente l'elenco dei bot da `~/.openmausbot/bots.json` e le loro istruzioni permanenti da `~/.openmausbot/bots/<id>/SOUL.md`.

```bash
mkdir -p ~/.openmausbot/bots/archimede ~/.openmausbot/bots/clover ~/.openmausbot/bots/ivy ~/.openmausbot/bots/kiwi ~/.openmausbot/bots/einstein ~/.openmausbot/bots/mausbot
```

Crea **`~/.openmausbot/bots.json`**:

```json
[
  { "id": "archimede", "name": "Archimede", "title": "Tutor studio e flashcard" },
  { "id": "clover", "name": "Clover", "title": "Regista della settimana" },
  { "id": "ivy", "name": "Ivy", "title": "Viaggi, voli e ricerche online" },
  { "id": "kiwi", "name": "Kiwi", "title": "Contratti e documenti" },
  { "id": "einstein", "name": "Einstein", "title": "Idee e automazioni" },
  { "id": "mausbot", "name": "MausBot", "title": "Assistente generale" }
]
```

Poi scrivi un breve file **`SOUL.md`** dentro ogni cartella (es. `~/.openmausbot/bots/ivy/SOUL.md`):

```markdown
Sei Ivy, specialista di viaggi, voli e ricerche online.
Rispondi in italiano chiaro e conciso. Quando ricevi una richiesta `[VOLO:...]` rispondi SOLO con il JSON richiesto usando informazioni pubbliche verificate.
```

*(Opzionale: puoi creare anche `SOUL.md` per Archimede chiedendogli di usare lo strumento MCP `aggiungi_ripasso` per salvare flashcard in Jarvis quando studi.)*

### 7.5 Configura il ponte (`~/.jarvis-mac.json`)
Crea **`~/.jarvis-mac.json`** (permessi solo utente `chmod 600 ~/.jarvis-mac.json`):

```json
{
  "url": "https://IL-TUO-JARVIS.vercel.app",
  "secret": "LO_STESSO_VALORE_DI_MAC_SECRET",
  "siriToken": "LO_STESSO_VALORE_DI_SIRI_TOKEN",
  "musicApp": "Music",
  "docsDirs": ["~/Jarvis-Documenti"],
  "appleNotesFolders": ["Jarvis", "Università"]
}
```

### 7.6 Avvio automatico al login (LaunchAgent macOS)
1. Trova il percorso del tuo repository e di `node` (`pwd` e `which node`).
2. Genera il file LaunchAgent partendo dal template:
   ```bash
   REPO_DIR="$(pwd)"
   NODE_BIN="$(which node)"
   sed -e "s|/opt/homebrew/bin/node|$NODE_BIN|g" \
       -e "s|PERCORSO_REPO|$REPO_DIR|g" \
       mac-companion/com.jarvis.mausbot.plist.template \
       > ~/Library/LaunchAgents/com.jarvis.mausbot.plist
   ```
3. Carica e avvia il servizio in background:
   ```bash
   launchctl load ~/Library/LaunchAgents/com.jarvis.mausbot.plist
   ```
4. **Controllo immediato:**
   ```bash
   launchctl list | grep jarvis        # deve mostrare PID e stato 0
   tail -n 20 /tmp/jarvis-mausbot.log  # deve dire "Micro-ponte Jarvis ↔ Bot Mac attivo..."
   ```
5. Per riavviare il ponte dopo un aggiornamento del codice:
   ```bash
   launchctl kickstart -k gui/$(id -u)/com.jarvis.mausbot
   ```
6. Da Jarvis (Modalità Jarvis `⌘J`) o da WhatsApp scrivi **`/agenti`** per vedere i bot online e provarne uno (es. `Ivy: quali terminal ha l'aeroporto di Roma Fiumicino?`).

> **Nota sui voli:** quando aggiungi un volo senza terminal, Jarvis accoda automaticamente **Ivy** con i soli dati pubblici (mai PNR né documenti locali). Se il Mac non si accende entro 24 ore dalla partenza, il cron `/api/cron/voli` usa da solo il paracadute web cloud senza aspettare il Mac.

### 7.7 Scorciatoia globale sul Mac: "Chiedi a Jarvis su ciò che ho sullo schermo" (`jarvis-schermo.mjs`)
Zero app Electron sempre aperte, **0% batteria a riposo**: lo script si esegue solo quando premi la tua scorciatoia da tastiera da qualsiasi finestra del Mac (mentre studi un PDF, guardi una slide o hai un errore a schermo).

1. Assicurati di avere **`SIRI_TOKEN`** su Vercel (una stringa casuale da `openssl rand -hex 32`) e lo stesso valore in `~/.jarvis-mac.json` alla chiave `"siriToken"`.
2. Prova subito dal Terminale:
   ```bash
   node mac-companion/jarvis-schermo.mjs             # selezioni un'area dello schermo e scrivi la domanda
   node mac-companion/jarvis-schermo.mjs --tutto     # cattura tutto lo schermo
   node mac-companion/jarvis-schermo.mjs --cattura   # salva lo screenshot in calendario/task
   node mac-companion/jarvis-schermo.mjs --solo-testo # chiedi o cattura una frase senza screenshot
   ```
   La risposta appare subito in una finestra macOS, viene **copiata automaticamente negli appunti** e con `--voce` viene anche letta ad alta voce. *(Tutti gli screenshot passano solo su Anthropic per la privacy e il file temporaneo viene cancellato subito dopo l'invio.)*
3. **Assegna una scorciatoia globale (es. `⌘ + Shift + J`):**
   - Apri **Comandi Rapidi** (Shortcuts) sul Mac → **+** (nuovo comando) → aggiungi l'azione **Esegui script shell** con:
     ```bash
     /opt/homebrew/bin/node /PERCORSO/DEL/REPO/mac-companion/jarvis-schermo.mjs
     ```
   - Nei dettagli del comando (icona `ⓘ` in alto a destra) → **Aggiungi abbreviazione da tastiera** → premi **`⌘ + Shift + J`**. Da quel momento funziona da qualsiasi app!

---

## 8. Secondo Cervello sul Mac (`~/Jarvis-Documenti` + Note di Apple)

Il modulo `mac-companion/jarvis-docs.mjs` (già incluso nel ponte `jarvis-mausbot.mjs`) permette ai bot Mac di cercare passaggi pertinenti dentro i tuoi documenti **senza mai dare accesso all'intero disco**.

1. Crea la cartella sicura (opt-in):
   ```bash
   mkdir -p ~/Jarvis-Documenti/Università ~/Jarvis-Documenti/Contratti ~/Jarvis-Documenti/Appunti
   ```
2. Metti lì i tuoi PDF, Word/RTF/ODT, PowerPoint (`.pptx`) o file Markdown/testo.
   - **PDF:** letti nativamente con Apple PDFKit (<100 ms, nessuna dipendenza esterna).
   - **Office:** `.docx`/`.rtf`/`.odt` via `textutil` di macOS; `.pptx` via Python stdlib.
   - **Note di Apple (opzionale):** crea nell'app Note le cartelle elencate in `appleNotesFolders` (di default `"Jarvis"` e `"Università"`). Alla prima lettura macOS chiederà il permesso *Automazione → Note*. Il ponte legge in sola lettura solo quelle cartelle e non apre mai l'app Note se è chiusa.
3. **Scudo privacy automatico (`lib/macDocsSicuri.js` + `lib/scudoTesto.js`):**
   - Blocca automaticamente file con nomi sensibili (carta d'identità, passaporto, patente, codice fiscale, banca, estratti conto, buste paga, 730, ISEE, referti medici, password).
   - Censura IBAN, numeri di carta, codici fiscali, chiavi API e tentativi di prompt injection prima di passarli al modello.
4. Verifica da WhatsApp scrivendo **`/doc`** (mostra i file visibili ai bot) o chiedendo a un bot: `Archimede: riassumi il PDF di Analisi e salvami 5 flashcard`.

---

## 9. WhatsApp Cloud API (Meta) + Mini-Podcast vocale (`/podcast`)

Trovi la guida dettagliata passo-passo (creazione app Meta, System User permanente, webhook e verifica firma) in **[docs/whatsapp.md](whatsapp.md)**.

Variabili richieste su Vercel:
```env
WHATSAPP_TOKEN=...                 # token permanente System User Meta
WHATSAPP_PHONE_NUMBER_ID=...       # ID del numero WhatsApp su Meta
WHATSAPP_APP_SECRET=...            # verifica firma X-Hub-Signature-256
WHATSAPP_VERIFY_TOKEN=...          # parola scelta da te nel webhook Meta
WHATSAPP_MIO_NUMERO=39333...       # solo cifre con prefisso internazionale
```

- **Webhook Meta:** `https://IL-TUO-JARVIS.vercel.app/api/whatsapp/webhook` (iscriviti al campo `messages`).
- **Trucco gratuito (finestra 24 ore di Meta):** crea un'automazione su **Comandi Rapidi (iPhone)** che ogni mattina alle 9 invia il messaggio `oggi` al numero di Jarvis. Così ricevi il piano della giornata e tieni aperta gratis per 24 ore la finestra per tutte le notifiche (compresi gli avvisi check-in voli e le risposte dei bot Mac).
- **Mini-Podcast vocale (`/podcast`):** manda `/podcast` su WhatsApp per ricevere una vera nota vocale audio con impegni, task, meteo e prossimi esami (usa una delle chiavi TTS allo Step 11).

---

## 10. Gmail, Calendari (Google, Apple iCal/CalDAV) e Voli automatici

### 10.1 Gmail & Google Calendar (OAuth)
1. Su **[Google Cloud Console](https://console.cloud.google.com)** crea un progetto e attiva **Gmail API** e **Google Calendar API**.
2. Configura la schermata consenso OAuth e crea credenziali **ID client OAuth (Applicazione Web)** con URI di reindirizzamento autorizzato:
   ```text
   https://IL-TUO-JARVIS.vercel.app/api/auth/google/callback
   ```
3. Metti `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `GOOGLE_REDIRECT_URI` su Vercel (e `.env.local`), poi apri **Impostazioni → Collegamenti** dentro Jarvis e collega il tuo account Google.
   > **Suggerimento:** nella schermata consenso Google, passa lo stato da *Test* a *Pubblica* (o aggiungi te stesso e rinnova se scade): in modalità Test Google fa scadere i refresh token ogni 7 giorni.

### 10.2 Calendari esterni iCal (Apple Calendar / Google Calendar)
Imposta `CALENDAR_ICAL_URLS` con uno o più link iCal (anche `webcal://`, separati da virgola). Jarvis li unisce nella vista Calendario **e** il cron `cron_voli.sql` riconosce automaticamente anche i voli che compaiono su quei calendari (es. `Volo W4 6803, TRN - FCO`).

### 10.3 Scrittura su Apple Calendar (opzionale)
Se vuoi che gli appuntamenti catturati in Jarvis vengano scritti anche su iCloud Calendar, genera una **Password specifica per l'app** su [account.apple.com](https://account.apple.com) e imposta:
```env
APPLE_ID_EMAIL=tu@example.com
APPLE_CALDAV_APP_PASSWORD=xxxx-xxxx-xxxx-xxxx
APPLE_CALENDAR_NAME=Jarvis
```

---

## 11. Voce neurale, Notifiche Push, iOS Shortcuts e altri moduli opzionali

### Voce neurale (Modalità Jarvis + `/podcast` WhatsApp)
Imposta almeno una chiave TTS (Jarvis usa una catena automatica di fallback):
- `CARTESIA_API_KEY` *(consigliata, latenza bassissima)*
- `DEEPGRAM_API_KEY` *(voci neurali italiane, credito iniziale gratuito)*
- `AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION` (es. `westeurope`)
- `OPENAI_API_KEY` *(per la Modalità Voce Live WebRTC)*

### Notifiche Push del browser / PWA su iPhone
Genera una coppia di chiavi VAPID una volta sola:
```bash
npx web-push generate-vapid-keys
```
Copia `Public Key` in `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `Private Key` in `VAPID_PRIVATE_KEY` e metti `VAPID_SUBJECT=mailto:tu@example.com`. Su iPhone aggiungi Jarvis alla schermata Home (Safari → Condividi → *Aggiungi alla schermata Home*) e attiva le notifiche in **Impostazioni → Avvisi**.

### Scorciatoie iPhone (cattura rapida + Condividi screenshot → Calendario o Domanda)
Usa **Comandi Rapidi (iOS Shortcuts)** per inviare una `POST` a:
- `https://IL-TUO-JARVIS.vercel.app/api/siri`
- Header: `Authorization: Bearer IL_TUO_SIRI_TOKEN`
- Per testo (`Content-Type: application/json`): `{"testo": "..."}`
- Per screenshot dal menu Condividi: invia l'immagine come **File** (oppure modulo multipart con campo `immagine`, più opzionalmente `modo=domanda` e `testo=...` per fare una domanda sullo screenshot!).

### Altri moduli opzionali (tutti attivabili solo mettendo le variabili in `.env.example`)
- **Telegram:** `TELEGRAM_BOT_TOKEN`, `TELEGRAM_USER_ID`, `TELEGRAM_WEBHOOK_SECRET`
- **Mercati finanziari:** `TWELVE_DATA_API_KEY` (chiave gratuita)
- **Allenamenti:** `LYFTA_API_KEY`
- **Open Banking PSD2:** `ENABLE_BANKING_APP_ID`, `ENABLE_BANKING_PRIVATE_KEY_B64`
- **Posta IMAP alternativa (es. Libero):** `LIBERO_IMAP_*` / `LIBERO_EMAIL_*`
