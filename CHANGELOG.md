# Changelog

All notable milestones of **Jarvis — Personal OS**.

## [1.1.0] — 2026-12-13

### Added
- **Smart Flight Tracking & Check-In Alerts (`lib/voli.js`, `lib/voliRicerca.js`, `/api/cron/voli`, `supabase/cron_voli.sql`)**:
  - Automatically detects flights from **Gmail confirmations (outbound & return)**, **captures/WhatsApp/screenshots**, **Trips**, and **external Apple/Google iCal calendars** (`voliDaEventiCalendario`), recognizing 25+ airlines and IATA/ICAO prefixes.
  - Computes airline-specific check-in opening times in local timezone (DST-safe), distinguishing **paid/selected seats vs free random seats** (e.g., Wizz Air / Ryanair 24h without seat vs 30–60 days with seat; ITA Airways 48h / 24h US) and respecting explicit ticket overrides.
  - **Two-stage enrichment with privacy firewall**: queues a local Mac bot using **public-only flight details** (never PNR, name, email, or local Second Brain docs), with an **automatic cloud web-search parachute** (free Groq `searchWithGroq` first, Anthropic `web_search` fallback) if the Mac hasn't come online within 24h of departure or 2h of check-in opening.
  - Sends a single **push + WhatsApp alert** as soon as check-in opens with airline, flight number, departure time, terminal, PNR, and direct check-in link.
- **Trips Flight Card UI (`components/CardViaggi.js`, `app/look-viaggi.css`)**: displays airline, flight number, terminal, live check-in status & opening time, direct check-in link, and a ≥40px **"Posto scelto"** toggle that immediately recalculates check-in opening.
- **Complete Installation Guide (`docs/installazione.md`)**: step-by-step setup covering local dev, Supabase schema/migrations, `pg_cron` schedulers (`cron_voli.sql`, `cron_offerte.sql`, `cron_ricerche.sql`), Vercel deploy, WhatsApp, Mac Companion, plus a **1-copy-paste AI-guided setup prompt** for non-coders.
- **0%-Idle-Battery Mac Screen Assistant (`mac-companion/jarvis-schermo.mjs` + `/api/siri` question-on-screenshot mode)**: capture any screen area via global macOS shortcut (`⌘+Shift+J`) and ask Jarvis about slides, exercises, or errors (strictly Anthropic-only for privacy, no persistent Electron app).
- **University Crunch-Week Detector (`settimaneDiFuoco` in `lib/uniFrase.js` + `ScreenUniversita.js`)**: zero-LLM alert highlighting 7-day clusters with 2+ upcoming exams.

### Improved
- Expanded Gmail flight sender detection across major European airlines (`lib/gmail.js`).
- Added lightweight single-column `readTrips()` / `updateTrips()` store helpers (`lib/storeParts/mirate.js`) so the 15-min flight cron uses minimal DB egress.
- **910 unit tests passing** across pure flight rules, DST timezones, privacy shield, Mac/cloud lifecycle flows, flight agent routing, DST-safe habit streaks, screen-assistant routing, crunch weeks, AI policy, Safe MCP, Second Brain, automations, and WhatsApp.

## [1.0.0] — 2026-12-12

### Added
- **WhatsApp Cloud API integration**: captures, questions, voice notes, **all Jarvis notifications delivered to WhatsApp**, quick commands (`oggi`, `/podcast`, `/agenti`, `/doc`, `spesa`, `peso`), and automatic **chat screenshot & forwarded message → calendar** extraction.
- **Morning Mini-Podcast (`/podcast`)**: zero-LLM spoken daily briefing (calendar, tasks, weather, upcoming exams) delivered as a real **WhatsApp voice note** or played inside Jarvis Mode.
- **Headless Mac AI Bots + Safe MCP (`?sicuro=1`)**: zero-GUI background bridge (`mac-companion/jarvis-mausbot.mjs`, ~0% idle battery) connecting local bots to Jarvis, the live Pixel-Art House, and WhatsApp — strictly blocking money, health, and email via Safe MCP.
- **Mac Second Brain (`~/Jarvis-Documenti` + opt-in Apple Notes)**: local reader for PDF (Apple PDFKit), Word/RTF/ODT, PowerPoint (`.pptx`), Markdown/text, and opt-in Apple Notes folders, with **full-text passage search**, automatic privacy firewall (blocks IDs, bank statements, medical docs; redacts IBANs, cards, tax IDs), and direct **FSRS flashcard creation** (`aggiungi_ripasso`).
- **Autopilot & AI Automations**: write rules in natural language (`/api/automazioni/crea`), 4 one-tap ready-made recipes, live `▶ Prova` testing (`/api/automazioni/prova`), inline editing, two-tap delete confirmation, and privacy guard preventing sensitive events from leaving to external bots.
- **Security & Reliability Guards**: prompt-injection & credential scrubber (`lib/scudoTesto.js`) on external PDFs and emails, agent anti-loop guard (`lib/loopGuard.js`) for Claude & free-LLM loops, neural TTS failover chain (Cartesia / Deepgram Aura-2 / Azure Speech) with smoother speech chunking.

### Improved
- **98% reduction in DB polling traffic** via targeted single-column reads/writes and visibility-aware polling.
- **9 internal agents reworked** with clearer prompts, email drafting/sending with two-tap confirmation, and fixed sidebars in Jarvis Mode.
- **Calendar & Sport polish**: fixed crash on external events without IDs, transparent dark/light ESPN crests, ESPN team search, external API timeouts, and zero blocking browser `window.alert` modals.
- **889 unit tests passing** across pure logic, privacy rules, Safe MCP, Second Brain, automations, and WhatsApp.
