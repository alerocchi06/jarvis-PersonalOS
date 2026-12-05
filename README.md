# Jarvis — a personal "life dashboard" with an assistant that knows your data

![Home di Jarvis (mockup con dati finti)](docs/immagini/home.png)

*Immagine: il disegno della Home, con dati di esempio inventati (non sono dati reali).*

> **Status: early, personal-project quality, shared for feedback.** It works and I use it every day, but it is opinionated, Italian-language, and not packaged as a product. **Feedback is the whole point of publishing it** — please open an Issue or a Discussion.

Jarvis is a self-hosted web app (Next.js + Supabase) where you capture things by **typing or talking** — "ho pagato 40 euro di benzina", "peso 82", "dentista giovedì alle 15" — and they land in the right place on their own: tasks, people, money, debts, nutrition, health, goals, memory, calendar. On top of that there are screens that show it all, and an assistant you can **ask questions** ("quanto ho speso questo mese?", "cosa ho in agenda domani?") or **tell to do things** ("completa il task X") — it only proposes actions; nothing happens without your tap.

## What's in the box

- **Today (Home)** that changes with the hour of the day: morning → next event; lunch/dinner → the meal from your diet to log with one tap; evening → close-the-day summary. Animated cards, a pixel-art "house" where each agent lives.
- **Capture bar** (text or voice, also from a Telegram bot or an iOS Shortcut) with a classifier that routes into nine destinations: task, people, money, nutrition, health, goals, memory, debts, calendar.
- **Assistant ("Jarvis mode", ⌘J)**: full-screen orb, a team of specialised agents (money, health, mail, planner, sport, research…), live data cards around the orb while it reads your data, voice replies, a visible **"what I know about you"** memory you can edit.
- **Nutrition**: import your diet from a document, choose between the alternatives of each meal, calories count only what you eat; shopping list; photo of a dish → calorie estimate.
- **Money**: net worth snapshots, expenses, budgets, debts, market watchlist (gold, FX…), optional open-banking link.
- **Health/body**: habits, water, weight, sleep, workouts, medicines, optional integrations.
- **Mail & tickets**: finds tickets/bookings in your mail and puts them in the calendar.
- **Sport**: your favourite football team and F1 team (you pick them in Settings), news feeds, optional ticket-sale alerts.
- **Study** (optional): study plan, spaced-repetition cards, exam countdown; an **adapter** for one university timetable is included as an *example* of how to plug in your own.
- **Tasks & calendar**: urgency bands, overdue tasks on top in red, swipe to **postpone** (it suggests the emptiest day), sub-steps, recurring tasks; one calendar that merges your iCal/Google calendars, your own appointments, lessons, exams and birthdays, flags **overlaps** and shows **travel time** between two places (OpenStreetMap, no key).
- **"When am I free?"**: the agents get your free slots already computed in code (calendar + lessons + exams), so the model never does time arithmetic.
- **Notifications that matter**: a "Now" page with the few things that count right now (next event, exams, overdue tasks, urgent mail) plus an evening recap — no AI involved.
- **Shared lists** between two linked instances (e.g. a household shopping list).
- **WhatsApp (optional)**: talk to Jarvis from WhatsApp through Meta's Cloud API — captures, questions, voice notes (guide in `docs/whatsapp.md`).
- **Security**: one password with attempt limits, reset code via Telegram, sliding sessions that **stop working when the password changes**, "log out all other devices", strict CSP with nonces, every external entry point (cron, webhooks, widget, Mac, MCP) with its own secret compared in constant time.
- **Multiple apps from one codebase**: `lib/app.js` defines *profiles* (Jarvis, Profilo2, Profilo3). Each deploy picks one with `NEXT_PUBLIC_APP`, turning features on/off per person. Fix a bug once, every profile gets it.

## Design rules (the interesting part, tell me if they're wrong)

1. **No AI call on page load.** Models are called only on a user action.
2. **Private data stays on the main model.** Money, health and mail only go to the primary model; simple public questions (markets, translations, web) may use a free one. A test enforces the split.
3. **Data only through one module** (`lib/store.js`); all tables use Row Level Security with no policies (only the server key reads/writes).
4. **Pure logic is tested** (`npm test`, ~610 tests): the "smart" parts are rules on your data, not prompts.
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

Each integration (Telegram, Google, voice, markets, bank…) is opt-in via its env vars — see `.env.example`.

## Testing without touching your real data

```bash
npm run prova:dati     # writes a fake user "prova" (refuses any other user)
npm run dev:prova      # dev server on :3005 with USER_ID=prova
npm run e2e:prova      # 10 live checks (routes + a 390 px browser)
npm run qualita        # 12 screens × phone/desktop × dark/light: overflow, tap targets < 40 px, contrast < 4.5:1, unnamed buttons, page errors
npm run velocita       # load time of every screen and its slowest API calls
```

The e2e scripts need a local Chrome (`CHROME_PATH`) and only ever talk to `localhost`.

## Personalisation

Nothing about the author is hard-coded: your name, city, favourite team, F1 team, university, diet and habits are all set in the app (Settings / first captures). Defaults are empty/neutral. The UI language is **Italian**; `Europe/Rome` is the default timezone (`USER_TIMEZONE`). Translating the UI would be a welcome contribution.

## Layout

`app/` Next.js routes and `app/api/*` · `components/` UI · `lib/` pure logic and the store · `supabase/` schema + migrations · `tests/` · `mac-companion/` (small Mac helper) · `raycast-extension/` · `design/` (static mockup) · `docs/` (guides and images) · `e2e/` (live checks) · `scripts/` (test data, migrations helper, lint config)

## Feedback welcome

What would you change? What's confusing? Is the "five-rules" design sensible? Open an Issue or Discussion. See `CONTRIBUTING.md`. Security reports: `SECURITY.md`.

## License

Apache License 2.0 — see `LICENSE` and `NOTICE`. This project is not affiliated with Marvel/Disney ("Jarvis" is a common assistant name); no logos or assets of third parties are included.

---

### In breve (italiano)

Jarvis è una dashboard personale (Next.js + Supabase) dove scrivi o dici le cose (anche da Telegram o WhatsApp) ("ho pagato 40 euro di benzina") e finiscono da sole nel posto giusto; sopra c'è un assistente a cui fare domande o chiedere azioni (che propone e aspetta il tuo tocco). È un progetto personale reso pubblico per **raccogliere consigli**: apri una Issue o una Discussion. Avvio rapido e variabili d'ambiente sono qui sopra e in `.env.example`.
