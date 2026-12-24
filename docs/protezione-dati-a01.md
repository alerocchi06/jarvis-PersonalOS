# Mark XIII.1 · A01 — Inventario dei flussi dati

Verifica effettuata sul codice alla revisione `0740456` (prima della correzione A02). Nessuna nuova dipendenza introdotta.

## Risposta alla domanda di chiusura

> *Se il Mac si spegne nel mezzo di una richiesta, chi può ricevere la domanda, il documento e il risultato?*

| Canale / Caso | Domanda | Documento sul Mac | Risultato | Classificazione |
|---|---|---|---|---|
| **1 · Domanda sul voto (Archimede + Excel/memoria)** | Browser → Vercel → Supabase (`mac_commands`) → Mac | Resta **solo sul Mac** (`~/Jarvis-Documenti` o `Application Support/Jarvis/Studio`). Nessun invio a OpenCode o NVIDIA. | **Ibrido:** dal Mac torna a Vercel (`/api/mac/esito`) → Supabase (`mac_commands` + `notifiche`) → Web Push (breve, 90 car.) + **WhatsApp via Meta Cloud API (testo intero)** se fuori fascia notturna 23–07. Se il Mac si spegne prima della risposta, il risultato non parte e resta `in_corso` in Supabase. | **Ibrido** (lettura locale, consegna via server + notifiche) |
| **2 · Domanda generica a OpenCode (bot Mac)** | Browser → Vercel → Supabase → Mac → **OpenCode → NVIDIA NIM** | Gli estratti filtrati da `jarvis-docs.mjs` (con scudo `macDocsSicuri.js`) vengono inclusi nel prompt verso **NVIDIA NIM**. | Torna da NVIDIA → Mac → Vercel (`/api/mac/esito`) → Supabase (`mac_commands` + `notifiche`) → Web Push + **WhatsApp (Meta)**. | **Esterno / Ibrido** |
| **3 · Conferma di studio (Calendario Jarvis)** | Browser → Vercel (`/api/jarvis/studio`) | Nessun documento Mac letto in questa fase (solo eventuali date estratte e inviate dal browser come elenco). | Salvato **solo su Supabase** (Calendario Jarvis, vincolo `STUDIO_OCCUPATO`). Nessuna chiamata a modelli AI, nessun invio a Google/Apple Calendar né a WhatsApp. | **Server Jarvis (Supabase)** |

---

## Diagramma dei tre flussi

```mermaid
flowchart LR
  subgraph C1["1 · Domanda sul voto (Archimede)"]
    U1["Browser (JarvisMode)"] -->|"POST /api/mausbot"| V1["Vercel + Supabase (mac_commands)"]
    V1 -->|"POST /api/mac/poll"| M1["Mac (jarvis-mausbot.mjs)"]
    M1 -->|"locale"| L1["memoriaEsami / pianoEsamiLocale (.xlsx)"]
    L1 -->|"esito testo"| M1
    M1 -->|"POST /api/mac/esito"| V2["Vercel + Supabase (notifiche)"]
    V2 -->|"07-23"| N1["Web Push + WhatsApp (Meta)"]
    V2 -->|"GET /api/mausbot?id"| U1
  end

  subgraph C2["2 · Domanda generica a OpenCode"]
    U2["Browser"] -->|"POST /api/mausbot"| V3["Vercel + Supabase"]
    V3 -->|"poll"| M2["Mac (jarvis-mausbot.mjs)"]
    M2 -->|"SOUL.md + jarvis-docs"| OC["OpenCode CLI → NVIDIA NIM"]
    OC -.->|"MCP /api/mcp?sicuro=1"| V3
    OC -->|"risposta"| M2
    M2 -->|"POST /api/mac/esito"| V4["Vercel + Supabase + Push + WhatsApp"]
  end

  subgraph C3["3 · Conferma di studio"]
    U3["Browser (JarvisMode)"] -->|"anteprima"| S1["Vercel (/api/jarvis/studio)"]
    S1 -->|"lettura cache"| DB1["Supabase + Google/iCal"]
    U3 -->|"conferma + token HMAC"| S2["Vercel (/api/jarvis/studio)"]
    S2 -->|"rilettura senza cache"| DB1
    S2 -->|"addAppointment"| DB2["Supabase (Calendario Jarvis)"]
  end
```

---

## Tabella dettagliata dei passaggi (con riferimenti al codice)

### Caso 1 — Domanda sul voto (Archimede)

| Passo | Componente e codice | Processo / Dispositivo | Dato letto | Dato inviato | Destinazione | Persistenza | Effetto | Comportamento in errore |
|---|---|---|---|---|---|---|---|---|
| 1.1 | `components/JarvisMode.js:534` | Browser (iPhone/Mac) | Testo utente | `{ bot, testo }` | `POST /api/mausbot` (Vercel) | Stato React in memoria | Mostra stato «invio sul Mac» e avvia polling ogni 2,5s | Abort/errore rete mostra avviso, nessuna scrittura locale |
| 1.2 | `app/api/mausbot/route.js:46-66` | Serverless (Vercel) | Body JSON, stato Mac | `{ comando: "mausbot", argomento }` | Supabase (`mac_commands`) | Riga DB in `mac_commands` | Blocca soldi/salute (`eDatoPrivatoPerBotMac`), accoda richiesta | 400 se dato privato o campi vuoti; 500 su errore DB |
| 1.3 | `mac-companion/jarvis-mausbot.mjs:252` + `app/api/mac/poll/route.js:12-28` | LaunchAgent Mac ↔ Vercel | Coda `mac_commands` | Header `x-mac-secret` | Mac (`jarvis-mausbot.mjs`) | Comando marcato `in_corso` su DB | Consegna al massimo 1 comando al Mac | 401 se segreto errato; se Mac spento resta in coda |
| 1.4 | `mac-companion/jarvis-mausbot.mjs:150-166`, `memoriaEsami.mjs:11-45`, `pianoEsamiLocale.mjs:16-80` | Node.js sul Mac | `~/Library/Application Support/Jarvis/Studio/esami.json` e fino a 2 `.xlsx` in `docsDirs` | **Nessun invio esterno** | Locale sul Mac | Solo in caso di comando `Correggi/Dimentica` scrive `esami.json` (0600); Excel mai modificato | Produce riepilogo locale di voti/appelli | Messaggio generico senza esporre contenuti; file assente/rotto chiede chiarimento |
| 1.5 | `mac-companion/jarvis-mausbot.mjs:262` → `app/api/mac/esito/route.js:17-74` | Mac → Vercel → Supabase | `{ id, ok, esito }` | Testo completo `esito` | Supabase (`mac_commands.esito`, `notifiche`) | Salvato in 2 tabelle Supabase | Chiude il job e chiama `notifica()` | Timeout 12s sul Mac; se Mac si spegne prima, il risultato non arriva |
| 1.6 | `lib/notifica.js:24-49` | Serverless (Vercel) | `titolo`, `testo`, `breve` | `breve` (90 car.) a Web Push; **`testo` intero a WhatsApp** | Servizio Web Push + Meta Cloud API (WhatsApp) | Cronologia chat WhatsApp e notifiche OS | Notifica utente (silenziata 23:00–07:00) | Errori push/WA catturati e loggati su console server |
| 1.7 | `components/JarvisMode.js:556-576` | Browser | Risposta `GET /api/mausbot?id=...` | Nessuno (salvo `Sessioni di studio per:` → Caso 3) | UI Browser | Stato React (+ `ricordaDialogo` se privacy spenta) | Mostra risposta a schermo | Dopo 4 minuti mostra «puoi chiudere, arriverà su WhatsApp» |

### Caso 2 — Domanda generica a OpenCode

| Passo | Componente e codice | Processo / Dispositivo | Dato letto | Dato inviato | Destinazione | Persistenza | Effetto | Comportamento in errore |
|---|---|---|---|---|---|---|---|---|
| 2.1–2.3 | Come 1.1–1.3 | Browser → Vercel → Mac | Testo utente | `{ bot, testo, fonte }` | Supabase → Mac | `mac_commands` | Accoda e consegna al Mac | Come 1.1–1.3 |
| 2.4 | `mac-companion/jarvis-mausbot.mjs:167-186` + `jarvis-docs.mjs` | Node.js sul Mac | `~/.openmausbot/bots/<id>/SOUL.md`, file opt-in in `~/Jarvis-Documenti` (filtrati da `macDocsSicuri.js`), Note Apple se abilitate | Nessuno in questo passo | Prompt assemblato in memoria | Nessuna (solo log nomi file su stdout Mac) | Esclude file sensibili e oscura IBAN/carte/CF | Se lettura docs fallisce, prosegue con contesto vuoto |
| 2.5 | `mac-companion/jarvis-mausbot.mjs:191-201` | Processo figlio `opencode run` sul Mac | Prompt completo + config `~/.config/opencode/opencode.json` | Prompt (SOUL + estratti docs + domanda) | **NVIDIA NIM** (`nvidia/nvidia/nemotron-3-ultra-550b-a55b`); eventuali tool verso `/api/mcp?sicuro=1` (Vercel) | `--archived` in OpenCode sul Mac (**ignoto** il tempo di ritenzione lato server NVIDIA) | Genera risposta JSON | Timeout 4 min o errore HTTP (es. 400 DEGRADED) → `erroreBotMac()` nasconde dettagli tecnici |
| 2.6–2.7 | Come 1.5–1.7 | Mac → Vercel → Supabase → Push/WA → Browser | Risposta testuale (max 3500 car.) | Testo risposta | Supabase, Push, WhatsApp, Browser | `mac_commands`, `notifiche`, WhatsApp | Consegna risposta | Come 1.5–1.7 |

### Caso 3 — Conferma di studio

| Passo | Componente e codice | Processo / Dispositivo | Dato letto | Dato inviato | Destinazione | Persistenza | Effetto | Comportamento in errore |
|---|---|---|---|---|---|---|---|---|
| 3.1 | `components/JarvisMode.js:454,657` → `app/api/jarvis/studio/route.js:39-55` | Browser → Vercel | `{ operazione: "anteprima", materia, dateExcel, dataScelta }`, cache Google/iCal, Supabase (`appointments`, `universita`) | Nessun invio a modelli AI | Browser (proposte + token HMAC 10 min) | Nessuna scrittura DB | Calcola 2 fasce libere prima dell'appello | 400 materia mancante; 409 appello/dati mancanti; 503 errore lettura |
| 3.2 | `lib/dialogoStudio.js` | Browser | Scelta utente («solo giovedì» / «solo la seconda») | Nessuno | Stato locale React | Nessuna | Filtra le proposte in memoria | Chiede chiarimento se selezione ambigua |
| 3.3 | `components/JarvisMode.js:747` → `app/api/jarvis/studio/route.js:56-85` | Browser → Vercel → Supabase | `{ operazione: "conferma", token }`, rilettura live `agenda(true)` (Google/iCal + Supabase) | Evento `studio-jarvis` | **Solo Supabase** (`appointments`) | Riga `appointments` con vincolo anti-sovrapposizione (migrazione 071) + token monouso in RAM | Salva la sessione e restituisce token `annulla_studio` | 400 token scaduto; 409 doppio clic, conflitto orario o `STUDIO_OCCUPATO`; 503 errore DB/rete |
| 3.4 | `components/JarvisMode.js:763` → `app/api/jarvis/studio/route.js:72-75` | Browser → Vercel → Supabase | `{ operazione: "annulla", token }` | ID evento firmato | **Solo Supabase** (`appointments`) | Rimozione riga mirata | Elimina solo la sessione appena creata | 400 token scaduto; 409 sessione già modificata o rimossa |

---

## Punti «ignoto» e discrepanze trovate

1. **Ignoto — Ritenzione lato NVIDIA NIM e OpenCode:** la politica di conservazione dei prompt sui server NVIDIA NIM e la durata dei log locali `--archived` di OpenCode non sono verificabili dal codice di Jarvis.
2. **Discrepanza critica trovata per A02 (`LOCAL_LLM_PRIVATE=1`):** `lib/iaLocale.js:53` espone il flag `privato: env?.LOCAL_LLM_PRIVATE === "1"`, ma **né `lib/agents.js` (`freeLlmChain`) né `lib/agent.js` (`streamAgentAnswer`) lo rispettano**. Se il motore locale è spento o lento in modalità `LOCAL_LLM_PRIVATE=1`, il codice ripiega silenziosamente sui servizi cloud gratuiti (Groq/NVIDIA/OpenRouter/Gemini) e poi su Anthropic (Claude). Corretto nel blocco A02.
3. **Flusso ibrido confermato sul voto:** la lettura Excel in `pianoEsamiLocale.mjs` è locale sul Mac, ma la consegna del risultato transita oggi da Vercel, Supabase, Web Push e WhatsApp (Meta). Da tenere presente in A03 e A05.
