<div align="center">

![Jarvis — Self-Hosted Personal OS & AI Assistant](docs/immagini/banner.jpg)

# Jarvis — Self-Hosted Personal OS & AI Assistant

**One place to capture your life by text, voice, photo, or WhatsApp — with 9 specialized agents, a live pixel-art house, headless Mac AI bots, a privacy-filtered PDF Second Brain, and AI automations.**

[![CI](https://github.com/alerocchi06/jarvis-PersonalOS/actions/workflows/ci.yml/badge.svg)](https://github.com/alerocchi06/jarvis-PersonalOS/actions/workflows/ci.yml)
![Tests](https://img.shields.io/badge/tests-1207%20passing-brightgreen)
![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ecf8e?logo=supabase)
![MCP](https://img.shields.io/badge/Safe%20MCP-%3Fsicuro%3D1-f2a93b)
![License](https://img.shields.io/badge/license-Apache%202.0-blue)

[**Installa su Mac**](desktop-mac/README.md) · [**Quick Start**](#-quick-start) · [**Installation Guide (IT)**](docs/installazione.md) · [**Architecture**](#%EF%B8%8F-architecture--privacy-firewall) · [**WhatsApp Guide**](docs/whatsapp.md) · [**Mac Bots & Second Brain**](mac-companion/README.md) · [**Changelog**](CHANGELOG.md)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Falerocchi06%2Fjarvis-PersonalOS)

</div>

## App per Mac

[Scarica l’installatore per Mac](https://github.com/alerocchi06/jarvis-PersonalOS/releases/download/mac-v1.2.0/Installa-Mac.zip) · [Guida e compilazione dai sorgenti](desktop-mac/README.md)

Dopo aver configurato il tuo sito HTTPS, apri lo ZIP ed esegui `Installa.command` (oppure compila dai sorgenti alla **1.7.4** con `bash desktop-mac/Installa.command`). Scegli il nome dell’app e il tuo indirizzo: avrai richiamo vocale sul Mac, voce locale Kokoro, dialogo continuo, lettura schermo **Freefall** (ScreenCaptureKit + Apple Vision OCR + comandi con conferma), archivio memoria locale **Obsidian** (`~/Jarvis-Memoria`) e configurazione unica dei permessi al primo avvio. Richiede Apple Silicon e macOS 14 o successivo. La firma è locale (con opzione di firma persistente) e macOS potrebbe chiedere conferma alla prima apertura.


---

> **Built and used daily as a real Personal OS.** Opinionated, pure JavaScript (no TypeScript bloat), currently Italian UI (English i18n contributions are super welcome!). If you find the architecture useful, please **star the repo** or open a [Discussion](https://github.com/alerocchi06/jarvis-PersonalOS/discussions)!

## Screenshots *(running on fake sandbox data)*

<table>
  <tr>
    <td width="66%">
      <b>Jarvis Mode (⌘J)</b> — Live Pixel-Art House where 9 internal agents & local Mac bots work in real time, fixed Quick Prompts & Today panels, clickable Second Brain<br/><br/>
      <img src="docs/immagini/jarvis-mode.png" alt="Jarvis Mode in dark theme with live Pixel-Art House and AI agents" />
    </td>
    <td width="34%" rowspan="2">
      <b>Mobile-first (iPhone)</b> — Live Pixel-Art House, floating capture bar, ≥40px touch targets<br/><br/>
      <img src="docs/immagini/home-mobile.png" alt="Jarvis Mobile Home with live Pixel-Art House" />
    </td>
  </tr>
  <tr>
    <td>
      <b>Adaptive Home + Live Pixel-Art House</b> — Changes with the time of day, agents & Mac bots live inside their rooms<br/><br/>
      <img src="docs/immagini/home-desktop.png" alt="Jarvis Desktop Home with live Pixel-Art House" />
    </td>
  </tr>
</table>

---

## Why Jarvis is Different (6 Hard Engineering Rules)

Most open-source AI assistants are fragile chat wrappers that leak private data to random models, burn tokens on page load, and have zero tests. Jarvis is built around **six test-enforced rules**:

| Rule | How Jarvis Enforces It |
|---|---|
| **1. Zero AI calls on page load** | Every dashboard, morning briefing, conflict check, and adaptive Home layout is computed by pure deterministic code. Models run *only* when you act. |
| **2. Hard Privacy Split** | Money, health, sleep, and private mail **stay strictly on the primary model (Claude)** and never touch free LLMs or external Mac bots. Enforced by `tests/politicaIA.test.mjs` and `tests/mcpSicuro.test.mjs`. |
| **3. Safe MCP (`?sicuro=1`) & Local Firewall** | External Mac bots connect through a locked-down MCP endpoint exposing only non-sensitive tools (calendar, tasks, study, notes, FSRS flashcards). Sensitive PDFs (IDs, bank statements, medical reports) are blocked before leaving your Mac, with automatic IBAN/card/tax-ID redaction. |
| **4. Prompt-Injection & Anti-Loop Shields** | External PDFs and emails pass through a prompt-injection & credential scrubber (`lib/scudoTesto.js`). Agent loops run a ping-pong & duplicate-call guard (`lib/loopGuard.js`) so agents never burn credits in circles. |
| **5. Confirm Before Acting** | Agents propose actions (creating/moving calendar events, sending emails, running Mac commands) — **nothing executes without your explicit two-tap confirmation**. |
| **6. 1,207 Unit Tests, 1 Codebase → N Apps** | Pure business logic is tested with zero servers needed (`npm test`, ~5s). Feature-flagged profiles (`lib/app.js`) let you deploy multiple tailored instances from a single repo. |

---

## 🏗️ Architecture & Privacy Firewall

```mermaid
flowchart LR
    U["You (Web · iPhone · WhatsApp · Voice)"] --> C["Capture & Router"]
    C -->|"Money · Health · Mail"| CL["Primary Model (Claude)"]
    C -->|"Public · Web · Study · Rules"| FR["Free LLMs (Groq / Gemini)"]
    C -->|"Screenshots · Forwarded Chats"| CAL["Unified Calendar (iCal · Google · Apple)"]

    subgraph MAC["Optional Mac Companion (0% idle battery)"]
        MB["Headless Mac Bots (OpenCode CLI)"]
        SB["Second Brain (PDFKit · Office · Apple Notes)"]
        FW["Privacy Firewall + Injection Shield"]
        SB --> FW --> MB
    end

    U <-->|"/agenti · /doc · /podcast"| MB
    MB <-->|"Safe MCP (?sicuro=1): No Money/Health/Mail"| DB[("Supabase Postgres + RLS")]
    CL <--> DB
    FR <--> DB
```

---

## ✨ What's in the Box

- **Local-First Home AI Engine (Optional Ollama / MLX / LM Studio):**
  - Set `LOCAL_LLM_URL` (e.g. `http://127.0.0.1:11434` or a Tailscale address) with SSRF validation and an automatic 60s circuit breaker: when your home Mac/Mini PC is on, requests run locally at zero cost; when it is off, Jarvis skips straight to cloud in 0 ms with zero hangs.
  - Real-time capability probe (`/api/stato-motori`), per-reply latency metrics in Jarvis Mode, and a browser microphone anti-throttle heartbeat for Safari/iPhone reliability.
- **Contextual Home Initiative (Mark X — Zero Noise, Zero LLM on Load):**
  - Discreet in-Home **Spunti** card driven purely by already-loaded local data (upcoming events, overdue tasks, nearby exams, diet meals, rain forecast, FSRS flashcards, hydration, evening habits).
  - 3 frequency levels (**Poco / Normale / Spento**), one-tap **Silenzio** (2 hours or until tomorrow at 08:00), automatic quiet pauses at night (22–7) and during active classes/events, and full Privacy Mode respect.
- **Native Mac App 1.7.4 — Voice, Screen & Local Obsidian Memory (Mark VII · VIII · IX):**
  - **Voice & Continuous Dialogue (Mark VII):** local wake word, on-device Kokoro voice (`desktop-mac/voce_locale.py`), instant barge-in interruption, and 6-turn short-term conversation context.
  - **Freefall Screen Assistant (Mark VIII):** select any window via `ScreenCaptureKit`, extract text on-device with Apple Vision OCR, optionally ask Anthropic only after explicit confirmation (`/api/schermo`), and run Accessibility UI actions with mandatory 30s-expiring confirmation.
  - **Local Obsidian Memory (Mark IX):** structured local vault (`~/Jarvis-Memoria`: Preferences, Memories, Tasks, Events), `id_jarvis` deduplication, privacy-shielded automatic memory with contradiction checks, source-cited answers on confirmed excerpts (`/api/memoria-locale`), and one-tap save note from reply.
- **Universal Capture (Text, Voice, Photo, WhatsApp, Telegram, iOS Shortcuts):** Type or speak naturally (*"spent 40€ on gas"*, *"weight 82.4"*, *"dentist Thursday at 3pm"*) — automatically routed into 9 structured destinations (tasks, people, money, nutrition, health, goals, memory, debts, calendar) with 8-second Undo.
- **WhatsApp Cloud API + Morning Voice Podcast (`/podcast`):**
  - Full two-way assistant on WhatsApp (captures, questions, voice notes, `oggi`, `spesa`, `peso`, `/agenti`, `/doc`).
  - **All Jarvis notifications delivered to WhatsApp** (free inside Meta's 24h window).
  - **`/podcast`** synthesizes a crisp spoken daily briefing (events, tasks, upcoming exams) and sends it as a **real WhatsApp voice note**!
  - **Forward any chat message or send a chat screenshot** → Jarvis extracts the appointment and saves it straight to your calendar.
- **Jarvis Mode (`⌘J`) & Live Pixel-Art House:**
  - 9 specialized internal agents (Money, Health, Mail, Planner, Study, People, Interests, Sport, General) + Executor with two-tap confirmation.
  - Real-time neural Italian/English voice with automatic TTS failover (Cartesia / Deepgram Aura-2 / Azure Speech), smoother sentence chunking, and live WebRTC voice mode.
  - Pixel-art house reflecting seasons, meals, habits, and live working status of both internal agents and Mac bots.
- **Headless Mac AI Bots + Screen Assistant + PDF Second Brain (Optional):**
  - Zero-GUI LaunchAgent (`mac-companion/jarvis-mausbot.mjs`) wakes up on demand (**0% idle battery**).
  - **Ask Jarvis about your screen (`mac-companion/jarvis-schermo.mjs`)**: bind a global macOS shortcut (`⌘+Shift+J`) to capture any screen region and ask Jarvis about a slide, exercise, or error — zero Electron app running in the background, strictly on Anthropic for privacy.
  - **Full-text passage search** inside local PDFs (Apple PDFKit <100ms), Word/RTF/ODT, PowerPoint (`.pptx`), Markdown/text, and opt-in **Apple Notes** folders (`mac-companion/jarvis-docs.mjs`).
  - Bots can summarize slides and save **FSRS spaced-repetition flashcards** straight into Jarvis (`aggiungi_ripasso`).
- **Smart Flight Tracking & Check-In Alerts:**
  - Automatically detects flights from **Gmail confirmations (outbound & return)**, **captures/WhatsApp/screenshots**, **Trips**, and **external Apple/Google iCal calendars** (recognizing 25+ airlines & flight prefixes like `W4`, `FR`, `AZ`, `U2`).
  - Applies airline-specific check-in windows distinguishing **paid/selected seats vs free random seats** (e.g., Wizz Air / Ryanair open 24h before without a paid seat, 30–60 days with a paid seat; ITA Airways 48h or 24h for US flights; explicit ticket overrides always win).
  - If terminal or check-in rules are missing, queues a **Mac bot with public-only flight data** (never PNR, name, email, or local docs); if the Mac stays off within **24h of departure** (or 2h of check-in opening), an **automatic cloud web-search parachute** (free Groq first, Anthropic fallback) takes over.
  - Sends a single **push + WhatsApp alert** right when check-in opens with terminal, PNR, and direct check-in link (`supabase/cron_voli.sql`).
- **Autopilot & AI Automations:**
  - Describe any rule in natural language (*"Every Sunday evening ask Clover to prepare my week"*, *"Alert me on WhatsApp if I spend over 80€"*), enable 4 one-tap recipes, edit inline, or test live with **`▶ Prova`**.
  - Triggers: expenses, weight, sleep, important emails, new appointments, scheduled slots (`morning`, `evening`, `Sunday evening`, `Monday morning`).
- **Complete Life Modules:**
  - **Nutrition:** import diet plans from PDF/photo, dish-photo calorie estimation, smart shopping list.
  - **Money:** net worth snapshots, expenses with self-learning categories, budgets, debts, market watchlist, optional PSD2 open-banking sync.
  - **Health & Body:** habits, water, weight, sleep, workouts (Lyfta sync), anatomical muscle map, medicines.
  - **Tasks & Unified Calendar:** merges iCal/Apple/Google calendars, editable appointments synced to Google Calendar, overlap warnings, travel time via OpenStreetMap, pre-computed free slots.
  - **Study:** adaptive study plan, FSRS flashcards, exam countdown, automatic **crunch-week alerts** (2+ exams within 7 days, zero LLM calls), pluggable university timetable adapter.
  - **Security:** single-password login with rate limiting, sliding sessions invalidated on password change, strict CSP with nonces, Supabase RLS with no public policies, constant-time secret verification on every webhook/cron/MCP route.

---

## 🚀 Quick Start

> **🤖 Not a coder? Let your AI set it up with you (1 copy-paste):**
> Clone or download the repo, open the folder in **Claude Code, Antigravity, Cursor, Codex, or OpenCode**, and paste:
> ```text
> Read docs/installazione.md and .env.example. Walk me through setting up Jarvis from scratch on my computer, one question at a time in simple language. Ask which optional modules I want (core, WhatsApp, flights/check-in, Mac bots, screen shortcut), generate random secrets, guide me through Supabase/Vercel, and verify with npm test. Never print my API keys in chat.
> ```
>
> Prefer manual setup? Read the [**Complete Installation Guide**](docs/installazione.md) or follow the quick steps below:

```bash
git clone https://github.com/alerocchi06/jarvis-PersonalOS.git
cd jarvis-PersonalOS
npm install
cp .env.example .env.local   # fill in the "Required" block
```

1. Create a free **[Supabase](https://supabase.com)** project and run `supabase/schema_jarvis.sql` in the SQL Editor (idempotent), then run any newer `supabase/migration_*.sql` files above the schema baseline.
2. Fill the **Required** block in `.env.local` (Supabase URL + service-role key, dashboard password, random secrets via `openssl rand -hex 32`, Anthropic API key; optionally add `GROQ_API_KEY` for free AI + web search).
3. Start locally:
   ```bash
   npm run dev   # http://localhost:3000
   ```
4. *(Optional)* Deploy on **Vercel** — every integration (WhatsApp, Telegram, Google Calendar/Gmail, Apple/Google iCal, Mac bots, voice TTS, markets, open banking) is opt-in via environment variables in `.env.example`.
5. *(Optional, free frequent schedulers)* Enable `pg_cron` and `pg_net` in **Supabase → Database → Extensions**, store `RICERCHE_CRON_SECRET` in Supabase Vault (`jarvis_cron_secret`), and run `supabase/cron_voli.sql` (15-min flight check-in alerts), `supabase/cron_offerte.sql`, and/or `supabase/cron_ricerche.sql`.

---

## 🧪 Testing Without Touching Real Data

```bash
npm test               # 910 pure unit tests (~3s, zero server or DB required)
npm run prova:dati     # seeds an isolated fake user "prova" (refuses any other user)
npm run dev:prova      # dev server on :3005 with USER_ID=prova
npm run e2e:prova      # live e2e checks (API routes + 390px mobile browser)
npm run qualita        # 12 screens × phone/desktop × dark/light: overflow, tap targets <40px, contrast <4.5:1
```

---

## 🌍 Help Wanted & Contributing

- **English UI / i18n:** The UI is currently in Italian (`Europe/Rome` default timezone). Extracting strings for multi-language support is the #1 most welcome contribution!
- **New Integrations & Adapters:** Additional university timetable adapters, calendar connectors, or voice backends.
- Read [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md), or open an [Issue](https://github.com/alerocchi06/jarvis-PersonalOS/issues) / [Discussion](https://github.com/alerocchi06/jarvis-PersonalOS/discussions).

## License

Apache License 2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE). Not affiliated with Marvel/Disney.

---

<details>
<summary><b>🇮🇹 In breve (italiano)</b></summary>

Jarvis è un **Personal OS self-hosted** (Next.js 16 + Supabase) dove scrivi, parli o mandi screenshot (da web, iPhone, WhatsApp o Telegram) e tutto finisce nel posto giusto: task, calendario, soldi, cibo, salute, studio, persone, viaggi e memoria. Include **9 agenti AI interni**, una **Casa Pixel viva**, **bot AI locali sul Mac** (0% batteria a riposo) con **Secondo Cervello documentale** (ricerca dentro PDF, Office e Note Apple + flashcard FSRS automatiche), **riconoscimento voli e avvisi check-in intelligenti** (da Gmail, catture e calendario Apple/Google iCal, con paracadute cloud se il Mac è spento), **briefing vocale `/podcast` su WhatsApp**, **motore di automazioni AI in italiano**, **app nativa Mac 1.7.4 (voce, schermo Freefall, memoria Obsidian)**, **motore AI locale opzionale (Ollama/MLX) con circuit breaker**, **spunti contestuali discreti in Home con modalità Silenzio** e **1.044 test automatici** con rigida separazione privacy. Vedi la [guida completa all'installazione](docs/installazione.md).

</details>
