# Mark XIII.1 · A06 — Revisione sicurezza prima del rilascio

Revisione sui cinque ambiti ricavati dai quattro Reel sulla protezione dei dati (`docs/roadmap-jarvis.md`, sez. 11). Il testo completo dei 27 controlli dell’ottavo Reel non era disponibile; la verifica usa il materiale effettivamente letto e i controlli eseguiti sul codice locale il 20 dicembre 2026.

## Matrice di chiusura del Blocco A

| Ambito | Voce / Controllo | Stato | Prova e motivazione |
|---|---|---|---|
| **1 · Chiavi e dati riservati** | Segreti nel codice tracciato | **Coperta** | Scansione su `lib/`, `app/`, `components/`, `mac-companion/`, `scripts/`: 0 chiavi o token esposti (`docs/protezione-dati-a05.md`). |
| **1 · Chiavi e dati riservati** | Variabili inviate al browser (`NEXT_PUBLIC_*`) | **Coperta** | Solo 4 chiavi pubbliche (`NEXT_PUBLIC_APP`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`). Nessun segreto lato client. |
| **1 · Chiavi e dati riservati** | Registri agenti, errori e metriche | **Coperta** | `lib/registriSicuri.js` collegato a `recordAgentRun` (`lib/storeParts/registro.js`): omette domande sensibili, oscura percorsi privati e header auth (`tests/registriSicuriA05.test.mjs`). |
| **2 · Identità e sessioni** | Password, hashing e limite tentativi | **Coperta** | PBKDF2/SHA-256 (210.000 iterazioni) in `lib/auth.js`; blocco HTTP 429 dopo 10 tentativi errati in 15 min in `app/api/auth/login/route.js`. |
| **2 · Identità e sessioni** | Cookie, revoca e uscita browser | **Coperta** | Cookie HMAC `httpOnly`, `secure`, `sameSite: "lax"`, revoca immediata al cambio impronta password (`tests/accessiProfiliA04.test.mjs`). Pulizia completa `clearLogoutCache()` su `TopBar.js` e `SettingsProfilo.js`. |
| **3 · Database e permessi** | Isolamento tra profili e gettoni | **Coperta** | Tutte le query filtrano `user_id`; gettoni studio legati a `USER_ID` (`lib/actionToken.js`, `app/api/jarvis/studio/route.js`); provato su 3 profili sintetici (`tests/accessiProfiliA04.test.mjs`). |
| **3 · Database e permessi** | Regole RLS su Supabase live | **Parziale** | Jarvis, Profilo2 e Profilo3 usano database separati e accesso server con chiave di servizio + filtro `user_id`. Le policy RLS live non sono interrogabili dal sandbox offline: da ricontrollare in caso di futuro multi-utente sullo stesso DB (Blocco I). |
| **4 · Documenti e IA** | Cartelle opt-in, filtri file e MCP sicuro | **Coperta** | Solo `~/Jarvis-Documenti`, blocco nomi sensibili e oscuramento IBAN/carte/CF (`lib/macDocsSicuri.js`), `/api/mcp?sicuro=1` esclude soldi/salute/posta (`tests/mcpSicuro.test.mjs`). |
| **4 · Documenti e IA** | Regola unica destinatari e blocco solo locale | **Coperta** | `lib/politicaDestinazione.js` blocca destinazioni sconosciute, fa prevalere allegati privati su testi generici e blocca uscite cloud in `LOCAL_LLM_PRIVATE=1` (`tests/protezioneDatiA02.test.mjs`, `tests/politicaDestinazione.test.mjs`). |
| **4 · Documenti e IA** | Consegna esito voto dal Mac (flusso ibrido) | **Parziale** | Lettura Excel locale sul Mac, ma la consegna passa oggi da Vercel, Supabase e WhatsApp (`docs/protezione-dati-a01.md`). Classificato esplicitamente come flusso **ibrido**; nessuna chiusura bloccante finché non si passa a un canale solo locale. |
| **5 · Pubblicazione** | HTTPS, intestazioni, CSP e validazione | **Coperta** | HSTS, `nosniff`, `DENY`, `COOP`, `Permissions-Policy`, `poweredByHeader: false` (`next.config.mjs`), CSP con nonce per richiesta (`proxy.js`), validazione input e SSRF su `LOCAL_LLM_URL` (`tests/iaLocale.test.mjs`, `tests/registriSicuriA05.test.mjs`). |
| **5 · Pubblicazione** | Vulnerabilità dipendenze (`npm audit`) | **Da verificare** | Non eseguibile nel sandbox senza rete; da lanciare dal Mac con rete (mai usare `npm audit fix --omit=dev`). |
| **5 · Pubblicazione** | Servizi esterni di revisione (es. Strix) | **Non applicabile** | Esclusi per regola di roadmap: nessun servizio esterno riceve il progetto privato. |

## Esito di rilascio per il Blocco A

- **Nessun blocco critico di rilascio rilevato:** nessun profilo può leggere o modificare dati di un altro, e nessuna richiesta in modalità `LOCAL_LLM_PRIVATE=1` può uscire verso servizi esterni.
- **Come tornare indietro:** se servisse disattivare la modalità solo locale basta rimuovere `LOCAL_LLM_PRIVATE=1` dall’ambiente; i percorsi privati restano comunque protetti dalle regole esistenti (`looksSensitive`, `eDatoPrivatoPerBotMac`, `AGENTI_SOLO_ANTHROPIC`).
- **Prossimo blocco:** **B01** (Mark XIII.2 · IA locale, continuità e hardware).
