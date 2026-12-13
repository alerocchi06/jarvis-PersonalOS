# Guida completa all'installazione di Jarvis

Questa guida ti porta da zero a Jarvis funzionante in locale, online su Vercel, con database Supabase, sveglie automatiche (ricerche, offerte, **check-in voli ogni 15 minuti**), WhatsApp e ponte Mac opzionale.

---

## 1. Requisiti

- **Node.js 20+** (`node -v`)
- Un account gratuito **[Supabase](https://supabase.com)** (database Postgres + sveglie `pg_cron`)
- Una chiave API **[Anthropic](https://console.anthropic.com)** (usata per la classificazione delle catture e per i dati privati: soldi, salute, posta)
- *(Consigliato, gratuito)* Una chiave **[Groq](https://console.groq.com)** (AI gratuita + ricerca web gratuita per voli, biglietti, notizie e compiti non sensibili)
- *(Opzionale per andare online)* Un account **[Vercel](https://vercel.com)**

---

## 2. Scarica e installa le dipendenze

```bash
git clone <URL-DEL-REPOSITORY>
cd jarvis
npm install
cp .env.example .env.local
```

---

## 3. Configura il database (Supabase)

1. Crea un nuovo progetto su **Supabase**.
2. Apri **Project Settings → API** e copia in `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` *(solo lato server, mai nel browser)*
3. Apri **SQL Editor** su Supabase e lancia in ordine:
   - **`supabase/schema_jarvis.sql`** (schema base, idempotente — crea tutte le tabelle con Row Level Security attiva senza policy pubbliche)
   - Le migrazioni numerate più recenti in `supabase/migration_*.sql` (puoi vedere una singola migrazione con `npm run migrazione -- 070`).

### Attivare le sveglie frequenti (gratis con Supabase `pg_cron`)
Il piano gratuito di Vercel permette al massimo 1 lavoro automatico al giorno per rotta. Per le funzioni che girano più spesso (ricerche approfondite, offerte e **controllo check-in voli ogni 15 minuti**), usa la sveglia gratuita integrata in Supabase:

1. In **Supabase → Database → Extensions**, attiva **`pg_cron`** e **`pg_net`**.
2. Genera un segreto dedicato dal Terminale:
   ```bash
   openssl rand -hex 32
   ```
3. Salva questo segreto:
   - in `.env.local` e su **Vercel (Environment Variables → Production)** come **`RICERCHE_CRON_SECRET`**;
   - nel Vault di Supabase (una sola volta, nell'SQL Editor):
     ```sql
     select vault.create_secret('IL_TUO_SEGRETO_GENERATO', 'jarvis_cron_secret', 'Segreto per le rotte /api/cron di Jarvis');
     ```
4. Attiva le sveglie che ti servono lanciando nell'SQL Editor i file corrispondenti (sostituendo l'URL con il tuo dominio Vercel):
   - **`supabase/cron_voli.sql`** → controlla ogni 15 minuti i voli in calendario e in Viaggi, cerca il terminal mancante (Ivy sul Mac o paracadute cloud entro 24h) e manda notifica + WhatsApp appena apre il check-in.
   - **`supabase/cron_offerte.sql`** → controlla ogni 15 minuti le offerte che stai monitorando.
   - **`supabase/cron_ricerche.sql`** → fa avanzare le ricerche approfondite a pagina chiusa.

---

## 4. Configura `.env.local`

Genera le chiavi casuali con `openssl rand -hex 32` e compila almeno il blocco **Required** in `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...
DASHBOARD_PASSWORD=una-password-robusta
AUTH_SECRET=stringa-casuale-lunga
CRON_SECRET=stringa-casuale-lunga
RICERCHE_CRON_SECRET=stringa-casuale-lunga
API_SECRET=stringa-casuale-lunga
ANTHROPIC_API_KEY=sk-ant-...

NEXT_PUBLIC_APP=jarvis
NEXT_PUBLIC_APP_URL=http://localhost:3000
USER_ID=me
USER_TIMEZONE=Europe/Rome
```

*(Opzionali ma consigliate)*:
- **`GROQ_API_KEY`**: attiva l'AI gratuita e la ricerca web gratuita (anche per il paracadute voli quando il Mac è spento).
- **`CALENDAR_ICAL_URLS`**: link iCal di Apple Calendar / Google Calendar separati da virgola — Jarvis li unisce nel calendario e riconosce automaticamente anche i voli che segni lì!
- **`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI`**: collega Gmail (import automatico biglietti e voli) e scrittura su Google Calendar.

---

## 5. Avvio in locale e ambiente di prova isolato

```bash
npm run dev       # apre Jarvis su http://localhost:3000
npm test          # esegue tutti i test automatici (nessun server/DB richiesto)
```

Per provare nuove modifiche o testare la grafica senza mai toccare i tuoi dati reali:

```bash
npm run prova:dati   # popola dati finti isolati per USER_ID=prova
npm run dev:prova    # avvia l'app di prova su http://localhost:3005
npm run e2e:prova    # prove dal vivo su rotte e browser a 390 px
npm run qualita      # controllo automatico sbordi, tasti >= 40 px e contrasto >= 4,5:1
```

---

## 6. Pubblicazione online (Vercel)

1. Importa il repository su **[Vercel](https://vercel.com/new)** (oppure usa il pulsante *Deploy with Vercel* nel README).
2. Copia in **Vercel → Settings → Environment Variables** le stesse variabili di `.env.local`, aggiornando `NEXT_PUBLIC_APP_URL` con il tuo dominio `https://tuo-jarvis.vercel.app`.
3. I cron giornalieri definiti in `vercel.json` (riepilogo mattutino, sera, biglietti Gmail, promemoria pasti/medicine, abbonamenti, backup) si attivano automaticamente.
4. Verifica che la sveglia voli risponda senza inviare messaggi chiamando (con il tuo segreto):
   ```bash
   curl -H "Authorization: Bearer $RICERCHE_CRON_SECRET" \
     "https://tuo-jarvis.vercel.app/api/cron/voli?prova=1"
   ```
   Deve rispondere `{"ok":true,"prova":true,...}`.

---

## 7. Integrazioni opzionali

| Funzione | Guida dedicata |
|---|---|
| **WhatsApp Cloud API** (catture, vocali, `/podcast`, `/agenti`, `/doc`, notifiche e check-in voli su WhatsApp) | [docs/whatsapp.md](whatsapp.md) |
| **Bot AI locali sul Mac + Secondo Cervello** (PDF, Office, Note Apple, ricerca terminal voli con Ivy a 0% batteria a riposo) | [mac-companion/README.md](../mac-companion/README.md) |
| **Agenti interni e politica privacy** | [lib/agenti/README.md](../lib/agenti/README.md) |
