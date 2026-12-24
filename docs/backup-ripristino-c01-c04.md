# Mark XIV · C01–C04 — Backup, ripristino e recupero codice

**Data:** 24 dicembre 2026  
**Stato:** C01–C03 verificati in isolamento con convalida preventiva aggiunta; C04 documentato sul Mac.

## 1. Mappa dei campi (`componiBackup` → `restoreState`)

### Inclusi nel backup e ripristinati
- `profile` (campi profilo, dieta, lista spesa, watchlist, ticketWatchlist, università, letture, viaggi, budget, ricette + extra `weightGoal`, `expenseRules`, `automationRules`).
- `tasks`, `people`, `captures`, `memory`, `registry`, `daily_logs`, `goals` (`week` + `month`), `debts`, `debt_movements`, `expenses`, `finance_snapshots`, `appointments` (inclusi `documents`), `assignments`.

### Fuori dal backup (da non dare mai per inclusi)
- **Segreti e OAuth:** `google_refresh_token`, `google_connected_email` (protetti intenzionalmente: un ripristino non scollega Gmail), `.env.local`, `~/.jarvis-mac.json`, variabili Vercel.
- **File locali sul Mac:** `~/Jarvis-Documenti`, `~/Jarvis-Memoria`, correzioni esami in `~/Library/Application Support/Jarvis/Studio`, LaunchAgent (`~/Library/LaunchAgents/com.jarvis.mausbot.plist`).
- **Tabelle di servizio/log:** `notifiche`, `api_calls`, `agent_runs`, `ticket_deliveries`, `bank_connections`, `restaurants`, `links`.

## 2. Criticità trovata in C03 e risolta
Prima della modifica, `restoreState()` in `lib/store.js` svuotava tutte le 13 tabelle prima di verificare che ogni riga del file fosse valida: un backup danneggiato a metà avrebbe lasciato il database parzialmente svuotato.

**Fix applicato:** introdotta `validaBackupPerRipristino()` in `lib/storeParts/ripristino.js` (chiamata all'inizio di `restoreState()`), che controlla tipi, elenchi, `id` e numeri (`amount`, `saldo`) **prima** di cancellare una sola riga.  
**Prova automatica:** `tests/backupRipristinoC01C03.test.mjs` verifica ambiente origine/destinazione separati, sentinella sostituita, saldi/movimenti/decimali/accenti/mezzanotte, rotazione 9→8 copie e rifiuto di file senza `confirm: true` o corrotti senza toccare la destinazione.

## 3. Recupero del programma (C04)
- Il repository privato `~/Developer/Jarvis` **non ha un remote git**: la cronologia completa esiste solo su questo Mac.
- **Cosa serve per ricostruire da zero su un altro Mac:**
  1. Copia offline cifrata (es. disco esterno o Time Machine) di `~/Developer/Jarvis` (inclusa `.git/`), `~/Jarvis-Documenti`, `~/Jarvis-Memoria` e `~/Library/Application Support/Jarvis/Studio`.
  2. File `.env.local` (separato dal codice) e `~/.jarvis-mac.json` (solo `MAC_SECRET`).
  3. Installazione dipendenze con `npm ci` (usa `package-lock.json`), verifica con `npm test` e `npm run pubblica -- --solo-controlli`.
- **Mai caricare il repository privato su servizi esterni pubblici.** La copia pubblica ripulita (`~/Developer/jarvis-public`) resta gestita solo tramite `scripts/copia-pubblica.mjs`.
