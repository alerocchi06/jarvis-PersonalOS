# Jarvis sul Mac

Un programma che gira sul tuo Mac e fa le cose che Jarvis ti propone (e che tu confermi con un tocco):
aprire un'app, musica (play/pausa, avanti, indietro), volume, una notifica, un tuo Comando rapido.

**È gratis.** Funziona solo a Mac acceso e con il programma avviato: se è spento, Jarvis non può fare niente sul Mac.

## Cosa può fare (e basta)
Lista chiusa in `lib/macCommands.js`: `apri_app`, `musica`, `volume`, `notifica`, `comando_rapido`.
Non scrive file, non cancella, non apre una shell. Non vede i tuoi dati, salvo i messaggi del telefono se li accendi tu (sezione in fondo: solo numeri e orari, mai il testo). Ogni comando viene ricontrollato
dal programma sul Mac prima di partire. Un comando non ritirato entro 2 minuti scade.

## Installazione (una volta)
1. **Tabella sul database:** esegui `supabase/migration_058_mac_commands.sql` nello SQL Editor di Supabase.
2. **Segreto:** crea una stringa lunga e casuale con `openssl rand -hex 32` (nel Terminale) e usa la STESSA in tre posti, mai in chat:
   - in `~/Developer/Jarvis/.env.local`, riga `MAC_SECRET=...`
   - su Vercel (Production): `vercel env add MAC_SECRET production` (ti chiede il valore), poi `vercel --prod --yes`
   - sul Mac, in `~/.jarvis-mac.json`:
     ```json
     { "url": "https://IL-TUO-JARVIS.vercel.app", "secret": "LA-STESSA-STRINGA", "musicApp": "Music" }
     ```
     (`musicApp` può essere `Music` o `Spotify`.)
3. **Prova senza rete:** `node mac-companion/jarvis-mac.mjs --prova` — deve comparire una notifica sul Mac.
   La prima volta macOS può chiedere il permesso per le notifiche e per controllare le app: consentilo.
4. **Avvio:** `node mac-companion/jarvis-mac.mjs` (resta in ascolto, Ctrl+C per fermarlo).

## Farlo partire da solo al login (facoltativo)
Copia `com.jarvis.mac.plist.template` in `~/Library/LaunchAgents/com.jarvis.mac.plist`, sostituisci i due
percorsi con i tuoi (Node e questa cartella), poi: `launchctl load ~/Library/LaunchAgents/com.jarvis.mac.plist`.
Per fermarlo: `launchctl unload ~/Library/LaunchAgents/com.jarvis.mac.plist`.

## Come si usa
In Modalità Jarvis scrivi per esempio «metti in pausa la musica» o «apri Spotify»: compare la proposta,
tocchi **Conferma**, e dopo pochi secondi il Mac la esegue.

## Messaggi del telefono (facoltativo, spento di default)
Se lo accendi, ogni 10 minuti il programma legge dal database dei Messaggi del Mac **solo tre colonne: quando, chi ha scritto, con quale numero**.
Il testo dei messaggi **non viene mai selezionato** (lo garantisce un test in `tests/messaggiMac.test.mjs`). Per ogni numero manda a Jarvis:
l'ultimo scambio, quanti messaggi negli ultimi 30 giorni e in quanto tempo rispondi di solito. In Jarvis compare accanto alla persona (se ha il numero salvato).
1. **Tabella:** esegui `supabase/migration_065_messaggi_contatti.sql` nello SQL Editor di Supabase.
2. **Permesso del Mac:** Impostazioni di Sistema → Privacy e sicurezza → Accesso completo al disco → aggiungi il Terminale (o `node`). Senza, macOS blocca la lettura.
3. **Prova locale (non manda niente):** `node mac-companion/jarvis-mac.mjs --prova-messaggi` — dice solo quanti contatti ha trovato.
4. **Accendi:** in `~/.jarvis-mac.json` aggiungi `"messaggi": true`, poi riavvia il programma.
Per spegnerlo basta togliere la riga (o metterla a `false`). Le righe già inviate restano in Jarvis finché non le cancelli.
