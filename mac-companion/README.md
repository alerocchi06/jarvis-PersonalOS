# Jarvis sul Mac — Comandi, Bot AI locali e Secondo Cervello

Questa cartella contiene i micro-programmi gratuiti che girano sul tuo Mac in background e collegano il computer a Jarvis:

1. **Comandi Mac (`jarvis-mac.mjs`)**: esegue sul Mac le azioni che confermi da Jarvis (aprire un'app, musica, volume, notifica, Comando rapido, e opzionalmente statistiche senza testo dei Messaggi).
2. **Bot AI locali (`jarvis-mausbot.mjs`)**: micro-ponte leggero e headless (0% batteria a riposo, zero finestra grafica) che collega i bot locali del Mac a Jarvis, alla Casa Pixel e a WhatsApp (`/agenti`).
3. **Secondo Cervello (`jarvis-docs.mjs`)**: legge localmente i documenti che metti nella cartella sicura `~/Jarvis-Documenti` (PDF, Word, PowerPoint, **Excel `.xlsx`**, testo/Markdown) e le cartelle opt-in delle Note di Apple con filtro privacy automatico, così i bot possono riassumere slide, controllare piani esami/contratti e salvare flashcard direttamente in Jarvis.
4. **Scorciatoia schermo (`jarvis-schermo.mjs`)**: si avvia solo quando premi la scorciatoia globale sul Mac (es. `⌘ + Shift + J`, **0% batteria a riposo**), cattura lo schermo o un'area, invia la domanda a Jarvis (`/api/siri`, solo Anthropic) e mostra/copia subito la risposta. Vedi [docs/installazione.md — Step 7.7](../docs/installazione.md#77-scorciatoia-globale-sul-mac-chiedi-a-jarvis-su-ciò-che-hai-sullo-schermo-jarvis-schermomjs).

---

## 1. Bot AI locali sul Mac (`jarvis-mausbot.mjs`)

Funziona tramite **OpenCode CLI** in modalità headless (`opencode run --standalone --archived --format json`) con modello gratuito (es. NVIDIA Nemotron 3 Ultra). Non apre nessuna app grafica: a riposo consuma praticamente zero batteria e risponde in pochi secondi quando lo chiami da Jarvis o da WhatsApp.

### Privacy blindata
- I bot del Mac si collegano a Jarvis **solo** attraverso l'endpoint MCP sicuro (`/api/mcp?sicuro=1`, definito in `lib/mcpSicuro.js`).
- Strumenti consentiti: lettura agenda/impegni, task, università, note, e scrittura di flashcard FSRS (`aggiungi_ripasso` → Università → Ripasso).
- **Mai esposti ai bot esterni:** soldi, spese, conti bancari, salute, peso, sonno, farmaci ed email personali.
- **Ricerche automatiche sui voli (Ivy):** quando a un volo manca il terminal o la regola del check-in, Jarvis passa a Ivy **solo i dati pubblici** (compagnia, numero volo, tratta e data — mai PNR, nome o documenti locali del Secondo Cervello). Se il Mac non si accende entro 24 ore dalla partenza, Jarvis usa automaticamente la ricerca web cloud.

### Avvio automatico al login (LaunchAgent)
> Per la procedura completa copia-incolla (installazione OpenCode CLI, chiave gratuita NVIDIA, `opencode.json` con MCP sicuro, creazione `bots.json` + `SOUL.md` e `~/.jarvis-mac.json`), vedi **[docs/installazione.md — Step 7](../docs/installazione.md#7-ponte-mac-per-i-bot-ai-locali-jarvis-mausbotmjs--mcp-sicuro)**.

1. Configura `~/.jarvis-mac.json` con `url` (il tuo Jarvis su Vercel), `secret` (lo stesso valore di `MAC_SECRET`), `docsDirs` e `appleNotesFolders`.
2. Configura `~/.config/opencode/opencode.json` con il server MCP sicuro `jarvis` (`https://IL-TUO-JARVIS.vercel.app/api/mcp?sicuro=1`, Bearer `MCP_TOKEN`).
3. Crea il plist partendo dal template `com.jarvis.mausbot.plist.template` e avvia il servizio in background:
   ```bash
   REPO_DIR="$(pwd)"
   NODE_BIN="$(which node)"
   sed -e "s|/opt/homebrew/bin/node|$NODE_BIN|g" \
       -e "s|PERCORSO_REPO|$REPO_DIR|g" \
       mac-companion/com.jarvis.mausbot.plist.template \
       > ~/Library/LaunchAgents/com.jarvis.mausbot.plist
   launchctl load ~/Library/LaunchAgents/com.jarvis.mausbot.plist
   # per riavviarlo dopo aggiornamenti:
   launchctl kickstart -k gui/$(id -u)/com.jarvis.mausbot
   ```
4. Log in `/tmp/jarvis-mausbot.log`.
5. Su WhatsApp scrivi **`/agenti`** per vedere i bot online e invocarli (es. `Archimede: …`). Nella Casa Pixel di Jarvis i bot compaiono direttamente dentro le stanze.

---

## 2. Secondo Cervello sul Mac (`jarvis-docs.mjs`)

Permette ai bot Mac di leggere i documenti veri che scegli di condividere con loro, **senza mai dare accesso a tutto il disco o a iCloud**.

### Cartella sicura (opt-in)
- Cartella predefinita: **`~/Jarvis-Documenti`** (con sottocartelle consigliate `Università/`, `Contratti/`, `Appunti/`).
- Puoi personalizzare l'elenco cartelle aggiungendo `"docsDirs": ["~/Jarvis-Documenti"]` in `~/.jarvis-mac.json`.
- Formati letti in locale (senza dipendenze esterne):
  - **PDF** → Apple PDFKit nativo via JXA (`/usr/bin/osascript -l JavaScript`, <100 ms)
  - **Word / RTF / ODT** (`.docx`, `.doc`, `.rtf`, `.odt`) → `/usr/bin/textutil`
  - **PowerPoint** (`.pptx`) → estrazione slide XML con Python stdlib
  - **Excel** (`.xlsx`) → estrazione con coordinate celle, ordine fogli, date reali e avviso tagli (supporto locale al piano esami/libretto in `pianoEsamiLocale.mjs` e `memoriaEsami.mjs`)
  - **Testo / Markdown / CSV** (`.txt`, `.md`, `.csv`) → lettura diretta

### Filtro privacy automatico (`lib/macDocsSicuri.js`)
Prima che un file venga indicizzato o letto:
- Vengono **bloccati automaticamente** i nomi file sensibili (carta d'identità, passaporto, patente, codice fiscale, tessera sanitaria, bonifici, estratti conto, buste paga, 730, ISEE, referti medici, analisi del sangue, password/credenziali).
- Nel testo estratto vengono **oscurati in automatico** IBAN (`[IBAN omesso]`), numeri di carta (`[carta omessa]`) e codici fiscali (`[codice fiscale omesso]`).
- Su WhatsApp scrivi **`/doc`** per vedere l'elenco live dei file visibili ai bot.

### Flashcard automatiche in Jarvis
Chiedendo a un bot (es. `Archimede: riassumi le slide di Analisi 1 e creami 5 flashcard`), il bot legge il PDF locale e chiama lo strumento MCP sicuro `aggiungi_ripasso` salvando le carte FSRS direttamente in **Università → Ripasso**.

---

## 3. Comandi Mac (`jarvis-mac.mjs`)

Esegue le azioni che confermi con un tocco da Modalità Jarvis (lista chiusa in `lib/macCommands.js`: `apri_app`, `musica`, `volume`, `notifica`, `comando_rapido`). Non scrive file, non cancella e non apre shell. Un comando non ritirato entro 2 minuti scade.

### Installazione (una volta)
1. **Tabella sul database:** esegui `supabase/migration_058_mac_commands.sql` nello SQL Editor di Supabase.
2. **Segreto:** crea una stringa casuale con `openssl rand -hex 32` e usa la stessa in `.env.local` (`MAC_SECRET=...`), su Vercel (`MAC_SECRET` in Production) e in `~/.jarvis-mac.json`:
   ```json
   { "url": "https://IL-TUO-JARVIS.vercel.app", "secret": "LA-STESSA-STRINGA", "musicApp": "Music" }
   ```
   (`musicApp` può essere `Music` o `Spotify`.)
3. **Prova senza rete:** `node mac-companion/jarvis-mac.mjs --prova` — compare una notifica sul Mac.
4. **Avvio:** `node mac-companion/jarvis-mac.mjs` (oppure via `com.jarvis.mac.plist.template` in `~/Library/LaunchAgents/`).

### Messaggi del telefono (facoltativo, spento di default)
Se lo accendi (`"messaggi": true` in `~/.jarvis-mac.json`), ogni 10 minuti legge dal database Messaggi del Mac **solo tre colonne: quando, chi ha scritto, con quale numero**. Il testo dei messaggi **non viene mai selezionato** (garantito da `tests/messaggiMac.test.mjs`). Richiede `supabase/migration_065_messaggi_contatti.sql` e il permesso *Accesso completo al disco* per `node`/Terminale. Prova locale senza invio: `node mac-companion/jarvis-mac.mjs --prova-messaggi`.
