# Changelog

All notable milestones of **Jarvis — Personal OS**.

## [1.3.0] — 2026-12-24

### Added
- **Live Personalization, AI Stylist & 0ms Quick Commands (`lib/personalizzaUtente.js`, `app/api/personalizza/route.js`, `components/CardPersonalizza.js`)**:
  - Safe hot-swappable accent palettes (6 WCAG AA color pairs for dark & light), font scaling, compact cards, zero-flash startup, and two-tap rollback.
  - Custom Jarvis personality tone injected into agent replies and 0ms user-defined quick commands across Web, Telegram, and WhatsApp.
  - Natural-language Stylist with deterministic rules plus validated free-LLM fallback for open-ended style requests.
- **Gemini Charon TTS with Privacy Shield (`lib/voceCharon.js`, `lib/voceServer.js`, `lib/speech.js`)**:
  - Optional Google Gemini TTS (`Charon` voice) with PCM-to-WAV conversion and strict privacy gating (sensitive money/health/mail phrases never leave to free-tier Google TTS).
- **Telegram & WhatsApp Voice Replies + One-Tap Chat Forwarding (`lib/telegramVoce.js`, `lib/telegram.js`, `lib/whatsappGiro.js`, `app/api/inoltra/route.js`, `components/CaptureProposte.js`)**:
  - Incoming Telegram and WhatsApp voice notes (or explicit audio requests) receive both text and synthesized audio replies; web answers include a one-tap **Invia in chat** button to WhatsApp/Telegram.
- **Hands-Free Photo Mode for Smart Glasses / WhatsApp (`lib/fotoOcchiali.js`, `lib/siriScreenshot.js`, `lib/whatsappGiro.js`)**:
  - Photos sent to WhatsApp (including from Ray-Ban Meta Gen 2) are privately analyzed on Claude to auto-log meals (with kcal/macros + voice reply), save whiteboard/slide notes to Memory, read receipts, capture events, or answer visual questions with a spoken voice note.
- **Zero-Token Availability («Quando sono libero?» / `/libero`, `lib/disponibilita.js`)**:
  - Computes privacy-safe free calendar slots in 0 tokens across App, WhatsApp, and Telegram without ever exposing private event titles.
- **Mobile Ergonomics & Performance Overhaul**:
  - Eliminated iOS Safari auto-zoom on inputs (`font-size >= 16px`), added native swipe-down dismissal on the profile sheet, ensured ≥40px touch targets, lazy-loaded heavy sub-views across all main screens, and replaced 19 full-state DB writes with single-table targeted operations.
- **Event-Dependent Timed Reminders (`lib/promemoriaTemporale.js`, `lib/promemoriaServer.js`, `app/api/appointments/[id]/route.js`, `app/api/cron/voli/route.js`)**:
  - Natural reminders linked to calendar events (*"ricordami un'ora prima di..."*) that trigger automatic 15-minute cron alerts and cascade automatically when the parent event is moved or deleted.
- **Full Roadmap Mark XIV → Mark XX**:
  - Backup pre-flight validation, study session & exam planning helpers, interactive Physics Lab & verifiable audio lectures, personal tools, device continuity, profile collaboration, browser New Tab (`/nuova-scheda`), and Italian dictation helpers.
- **1,207 unit tests passing** across the full suite.

## [1.2.2] — 2026-12-19

### Added
- **Local-First Home AI Engine (`lib/iaLocale.js`, `lib/agents.js`, `lib/agent.js`, `lib/iaGratis.js`, `tests/iaLocale.test.mjs`)**:
  - Optional OpenAI-compatible local inference provider (`LOCAL_LLM_URL`, `LOCAL_LLM_MODEL`, e.g., Ollama, MLX Server, LM Studio, llama.cpp) with strict SSRF validation (loopback, LAN, Tailscale CGNAT, or HTTPS only — blocks cloud metadata and public HTTP).
  - Automatic 60-second in-memory circuit breaker so if the home server/Mini PC is offline, Jarvis skips straight to cloud in 0 ms without timeout stalls.
- **Browser Microphone Anti-Throttle Heartbeat (`lib/ascoltoAmbientale.js`, `components/CaptureBar.js`, `tests/ascoltoHeartbeat.test.mjs`)**:
  - Watchdog heartbeat (45s on web browsers, disabled on native Mac bridge) that cleanly reconnects `SpeechRecognition` if Safari/Chrome silently stalls it without firing `onend`/`onerror`.
- **Live Capability Probe & Response Latency Metrics (`lib/capacitaJarvis.js`, `app/api/stato-motori/route.js`, `components/JarvisMode.js`, `tests/capacitaJarvis.test.mjs`)**:
  - Displays active capabilities in Jarvis Mode (Mac voice, Obsidian, local Home AI health + latency, Mac bots, web mic) and real response latency (`ms` / `s`) next to the active provider.
- **1,044 unit tests passing** across the full suite.

## [1.2.1] — 2026-12-19

### Added & Improved
- **Mac App 1.7.4 & Voice Interruption Resilience (`desktop-mac/Jarvis.swift`, `RicordiDialogo.swift`, `lib/speech.js`, `lib/turnoMac.js`)**:
  - Cancellable local Kokoro TTS queue (`__ferma__`) so interrupted sentences never backlog or fall back to cloud TTS.
  - Stable `AVAudioEngine` lifecycle across rapid turn transitions (250ms grace window) and transient on-device speech error recovery without dropping active conversations.
  - Faster turn ending (550ms), immediate 300ms stop response («fermati»), preserved interruption point in short-term dialogue context, and local Obsidian dialogue memory (`RicordiDialogo.swift`).
- **Single-Use Confirmed Action Tokens & Double-Tap Guards (`lib/actionToken.js`, `app/api/jarvis/azione/route.js`, `JarvisMode.js`, `CaptureBar.js`)**:
  - Every confirmed action token now includes a unique nonce (`jti`) and is consumed single-use on the server (`409` on replay/double submit), paired with synchronous double-tap guards on email sending and action confirmation.
- **Shopping List Preservation (`lib/shoppingCategories.js`, `app/api/health/shopping-list/route.js`)**:
  - Regenerating the weekly shopping list from the diet plan now preserves unbought manually-added items without duplicates.
- **Smarter Capture & Midnight Meal Undo (`lib/question.js`, `lib/captureDestinations.js`, `lib/captureUndo.js`)**:
  - Temporal reminder clauses (e.g., *"Quando arrivo chiamo mamma"*) are captured instead of misclassified as questions; undoing a meal right after midnight now checks both today and yesterday.
- **Hardened Privacy Firewall (`app/api/telegram/webhook/route.js`, `lib/semantica.js`, `app/api/search/significato/route.js`)**:
  - Blocked `/umore`, `/peso`, and `/spesa` inside Telegram group chats (matching `/oggi` and `/settimana`).
  - Excluded expenses and sensitive health/money texts from OpenAI semantic search embeddings and blocked sensitive semantic queries with a clear prompt to use local search.
- **1,035 unit tests passing** across the full suite.

## [1.2.0] — 2026-12-18

### Added
- **Mark X · Contextual Home Initiative (`lib/iniziativa.js`, `components/HomeIniziativa.js`, `tests/iniziativa.test.mjs`)**:
  - Discreet in-Home **Spunti** card with zero external push notifications and zero LLM calls on load, driven purely by already-loaded Home data.
  - 3 configurable frequency levels (**Poco / Normale / Spento**), one-tap **Silenzio** (2h or until tomorrow 08:00 local time, DST-safe), automatic quiet pauses at night (22–7), during active classes, and during calendar events, plus Privacy Mode filtering.
- **Mark IX · Local Obsidian Memory (`desktop-mac/Memoria.swift`, `app/api/memoria-locale/route.js`, `lib/rispostaMemoria.js`, `lib/memoriaChat.js`)**:
  - Structured local Obsidian vault (`~/Jarvis-Memoria` for Preferences, Memories, Tasks, Events) with `id_jarvis` linking (zero duplicates, updates and undo removals).
  - Privacy-shielded automatic memory capture in Home with cautious conflict confirmation, source-cited Anthropic replies strictly on user-confirmed excerpts, and one-tap save note from replies.
- **Mark VIII · Freefall Screen Assistant (`desktop-mac/FreefallCore.swift`, `Schermo.swift`, `Controlli.swift`, `app/api/schermo/route.js`, `lib/analisiFinestra.js`)**:
  - Per-window capture via `ScreenCaptureKit`, on-device OCR via Apple Vision, confirmation-gated Anthropic window analysis, and Accessibility text-entry/click actions with explicit 30-second expiring confirmation.
- **Mark VII · Native Mac Voice & Continuous Dialogue (`desktop-mac/Jarvis.swift`, `voce_locale.py`, `Permessi.swift`, `lib/conversation.js`, `lib/turnoMac.js`)**:
  - Local Kokoro voice synthesis, instant interruption, 6-turn dialogue memory, streaming on free LLMs, single-step first-launch permission setup, and optional persistent local code signing (`Mac app 1.7.1`).

### Improved
- WhatsApp rich clarification across all 15 data sources, quick task completion, and improved question detection.
- Photo capture attachment to extracted calendar events while ignoring cancellation clauses.
- Prevented long titles from overflowing in Home's "Next Event" box and refined zero-overflow/WCAG AA contrast across light and dark themes.
- **1,020 unit tests passing** across all modules, DST/leap-year boundaries, privacy shields, screen/memory routes, and Home initiative rules.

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
