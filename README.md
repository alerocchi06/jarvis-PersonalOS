# Jarvis — a personal "life dashboard" with an assistant that knows your data

![Home di Jarvis (mockup con dati finti)](docs/immagini/home.png)

*Immagine: il disegno della Home, con dati di esempio inventati (non sono dati reali).*

> **Status: early, personal-project quality, shared for feedback.** It works and I use it every day, but it is opinionated, Italian-language, and not packaged as a product. **Feedback is the whole point of publishing it** — please open an Issue or a Discussion.

Jarvis is a self-hosted web app (Next.js 16 + Supabase) where you capture things by **typing, talking or sending a screenshot** — "ho pagato 40 euro di benzina", "peso 82", "dentista giovedì alle 15" — and they land in the right place on their own: tasks, people, money, debts, nutrition, health, goals, memory, calendar. On top of that there are screens that show it all, an assistant you can **ask questions** ("quanto ho speso questo mese?", "cosa ho in agenda domani?") or **tell to do things** (it only proposes actions; nothing happens without your tap), **local AI bots on your Mac**, a **privacy-filtered Second Brain** over your local PDFs/slides, and an **AI Automations engine**.

## What's in the box

- **Today (Home)** that changes with the hour of the day: morning → next event; lunch/dinner → the meal from your diet to log with one tap; evening → close-the-day summary. Animated cards and a live pixel-art "house" where your internal agents and local Mac bots live.
- **Capture bar** (text, voice or screenshot, also from WhatsApp, a Telegram bot or an iOS Shortcut) with a classifier that routes into nine destinations: task, people, money, nutrition, health, goals, memory, debts, calendar.
- **Assistant ("Jarvis mode", ⌘J)**: full-screen orb with fixed Quick Prompts (left) and Today panel (right), 9 specialised agents (money, health, mail, planner, study, people, interests, sport, general), live data cards while it reads your data, voice replies, a visible **"what I know about you"** memory you can edit.
- **WhatsApp (optional, Meta Cloud API)**: talk to Jarvis from WhatsApp — captures, questions, voice notes, **all Jarvis notifications delivered to WhatsApp**, quick commands (`oggi`, `spesa`, `peso`, `/agenti`, `/doc`), and **chat screenshots / forwarded messages** automatically extracted into your calendar (full guide in `docs/whatsapp.md`).
- **Local Mac AI bots + Safe MCP (optional)**: a lightweight headless bridge (`mac-companion/jarvis-mausbot.mjs`, zero GUI window, ~0% idle battery) connects local Mac agents to Jarvis, the pixel-art House and WhatsApp (`/agenti`). External bots only talk to the **safe MCP endpoint** (`/api/mcp?sicuro=1`), which exposes agenda, tasks, study, notes and flashcard creation while strictly blocking money, health and email.
- **Mac Second Brain (optional)**: opt-in local document reader (`mac-companion/jarvis-docs.mjs`, default `~/Jarvis-Documenti`) for PDFs (Apple PDFKit), Word/RTF/ODT, PowerPoint (`.pptx`) and Markdown/text. A local privacy firewall (`lib/macDocsSicuri.js`) blocks sensitive filenames (IDs, bank statements, medical reports) and redacts IBANs, card numbers and tax IDs before anything leaves your Mac. Bots can summarize slides and save **FSRS flashcards** straight into Jarvis (`aggiungi_ripasso`). See `mac-companion/README.md`.
- **Autopilot & AI Automations**: write rules in plain Italian (*"When I spend more than 80 € alert me on WhatsApp"*, *"Every Sunday evening ask a Mac bot for my weekly plan"*), enable 4 one-tap ready-made recipes, or test any rule live with `▶ Prova`. Triggers cover expenses, weight, sleep, important emails, new appointments and scheduled slots; actions cover notifications, WhatsApp, tasks, calendar events and Mac bots (with an automatic privacy guard blocking money/health/mail from leaving to external bots).
- **Nutrition**: import your diet from a document, choose between the alternatives of each meal, calories count only what you eat; shopping list; photo of a dish → calorie estimate.
- **Money**: net worth snapshots, expenses, budgets, debts, market watchlist (gold, FX…), optional open-banking link.
- **Health/body**: habits, water, weight, sleep, workouts, medicines, optional integrations.
- **Mail & tickets**: finds tickets/bookings in your mail and puts them in the calendar; draft/send emails with two-tap confirmation.
- **Sport**: your favourite football team and F1 team (picked in Settings, ESPN team search & transparent dark/light crests), news feeds, optional ticket-sale alerts.
- **Study** (optional): study plan, FSRS spaced-repetition cards, exam countdown; an **adapter** for one university timetable is included as an *example* of how to plug in your own.
- **Tasks & calendar**: urgency bands, overdue tasks on top in red, swipe to **postpone** (it suggests the emptiest day), sub-steps, recurring tasks; one unified calendar that merges iCal/Apple/Google calendars, editable appointments synced to Google Calendar, lessons, exams and birthdays, flags **overlaps** and shows **travel time** between two places (OpenStreetMap, no key).
- **"When am I free?"**: agents get your free slots already computed in code (calendar + lessons + exams), so the model never does time arithmetic.
- **Notifications that matter**: a "Now" page with the few things that count right now (next event, exams, overdue tasks, urgent mail) plus an evening recap — forwarded to WhatsApp when enabled.
- **Shared lists** between two linked instances (e.g. a household shopping list).
- **Security**: one password with attempt limits, reset code via Telegram, sliding sessions that **stop working when the password changes**, "log out all other devices", strict CSP with nonces, every external entry point (cron, webhooks, widget, Mac, MCP) with its own secret compared in constant time.
- **Multiple apps from one codebase**: `lib/app.js` defines *profiles* (Jarvis, Profilo2, Profilo3). Each deploy picks one with `NEXT_PUBLIC_APP`, turning features on/off per person. Fix a bug once, every profile gets it.

## Design rules (the interesting part, tell me if they're wrong)

1. **No AI call on page load.** Models are called only on a user action.
2. **Private data stays on the main model.** Money, health and mail only go to the primary model (and never to external Mac bots or free models); simple public questions (markets, translations, web, rule drafting) may use a free model. Unit tests enforce the split (`tests/politicaIA.test.mjs`, `tests/mcpSicuro.test.mjs`, `tests/macDocsSicuri.test.mjs`).
3. **Data only through one module** (`lib/store.js`); all tables use Row Level Security with no policies (only the server key reads/writes).
4. **Pure logic is tested** (`npm test`, ~877 tests): the "smart" parts are rules on your data, not prompts.
5. **Confirm before acting**: the assistant proposes, you tap.

## Quick start

```bash
git clone https://github.com/alerocchi06/jarvis-PersonalOS.git && cd jarvis-PersonalOS
npm install
cp .env.example .env.local     # fill in the "Required" block
```

1. Create a free **Supabase** project and run `supabase/schema_jarvis.sql` in the SQL editor (idempotent). Newer changes live in `supabase/migration_*.sql`; run the ones above your schema's level.
2. Put the Supabase URL + service-role key, a dashboard password, three random secrets and an Anthropic key in `.env.local`.
3. `npm run dev` → http://localhost:3000 and log in with your password.
4. (Optional) deploy on Vercel; the scheduled jobs are in `vercel.json` (`/api/cron/*`, protected by `CRON_SECRET`). Test them without sending messages with `?prova=1`.

Each integration (WhatsApp, Telegram, Google, Mac bridge, voice, markets, bank…) is opt-in via its env vars — see `.env.example`.

## Testing without touching your real data

```bash
npm test               # ~877 pure unit tests (no server or database needed)
npm run prova:dati     # writes a fake user "prova" (refuses any other user)
npm run dev:prova      # dev server on :3005 with USER_ID=prova
npm run e2e:prova      # live checks (routes + a 390 px browser)
npm run qualita        # 12 screens × phone/desktop × dark/light: overflow, tap targets < 40 px, contrast < 4.5:1, unnamed buttons, page errors
npm run velocita       # load time of every screen and its slowest API calls
```

The e2e scripts need a local Chrome (`CHROME_PATH`) and only ever talk to `localhost`.

## Personalisation

Nothing about the author is hard-coded: your name, city, favourite team, F1 team, university, diet and habits are all set in the app (Settings / first captures). Defaults are empty/neutral. The UI language is **Italian**; `Europe/Rome` is the default timezone (`USER_TIMEZONE`). Translating the UI would be a welcome contribution.

## Layout

`app/` Next.js routes and `app/api/*` · `components/` UI · `lib/` pure logic and the store · `supabase/` schema + migrations · `tests/` · `mac-companion/` (Mac helper, headless AI bots bridge & Second Brain document reader) · `raycast-extension/` · `design/` (static mockup) · `docs/` (guides and images) · `e2e/` (live checks) · `scripts/` (test data, migrations helper, lint config)

## Feedback welcome

What would you change? What's confusing? Is the "five-rules" design sensible? Open an Issue or Discussion. See `CONTRIBUTING.md`. Security reports: `SECURITY.md`.

## License

Apache License 2.0 — see `LICENSE` and `NOTICE`. This project is not affiliated with Marvel/Disney ("Jarvis" is a common assistant name); no logos or assets of third parties are included.

---

### In breve (italiano)

Jarvis è una dashboard personale (Next.js 16 + Supabase) dove scrivi, parli o mandi screenshot (anche da WhatsApp o Telegram) e tutto finisce da solo nel posto giusto; include 9 agenti interni, bot AI locali sul Mac con Secondo Cervello documentale (PDF/Office con filtro privacy e flashcard automatiche) e un motore di automazioni AI in italiano. È un progetto personale reso pubblico per **raccogliere consigli**: apri una Issue o una Discussion. Avvio rapido e variabili d'ambiente sono qui sopra e in `.env.example`.
