# Changelog

All notable milestones of **Jarvis — Personal OS**.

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
