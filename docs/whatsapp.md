# Jarvis su WhatsApp — la guida

Ci sono due strade. **Quella in uso è Meta WhatsApp Cloud API** (attiva dal 10 dic 2026): gratis, senza parola "join" da ripetere e con supporto completo a testi, vocali, immagini e notifiche.
La strada **Twilio** resta pronta più sotto come alternativa di riserva.

---

## Cosa sa fare Jarvis su WhatsApp

- **Catture naturali (testo o vocale):** «ho speso 12 euro di pizza», «devo chiamare Marco», «domani alle 15 dentista», «ricordami tra 2 ore di…» → finiscono nel posto giusto da sole.
- **Domande:** «che lezioni ho domani?», «quanto ho speso questo mese?» → risponde con i tuoi dati.
- **Comandi rapidi istantanei (0 token AI, risposta diretta dai dati):**
  - `oggi` → riepilogo della giornata (impegni e task)
  - `/sera` → riepilogo veloce della sera
  - `/libero` → fasce libere senza esporre titoli di impegni privati
  - `/spese` → spese e budget del mese
  - `/debiti` → debiti e crediti in sospeso
  - `/calorie` → calorie e macro mangiati oggi
  - `/abitudini` → abitudini e acqua di oggi
  - `/prestiti` → chi ha le mie cose e cosa restituire
  - `/esami` → prossimi esami e conto alla rovescia
  - `/incarichi` (o `tieni d'occhio <cosa>`) → incarichi attivi di monitoraggio
  - `/podcast` → mini-podcast vocale del mattino inviato come vera nota vocale audio WhatsApp (include anche eventuali voli di oggi/domani ed esami vicini)
  - `/voli` (o `voli`, `check-in`) → prossimi voli con terminal, PNR, stato/orario apertura check-in e link diretto
  - `spesa` / `spesa latte, uova` → legge o aggiunge alla lista della spesa
  - `peso 82,4` → registra il peso di oggi
  - `/agenti` → mostra la lista live dei bot AI attivi sul Mac e come chiamarli (es. `Archimede: …`, `Clover: …`)
  - `/doc` (o `doc`, `/file`, `/documenti`) → mostra i documenti indicizzati nel Secondo Cervello sul Mac (`~/Jarvis-Documenti`)
  - `aiuto` → elenco comandi
- **Risposta vocale automatica & foto (ideale per cuffie e Ray-Ban Meta):**
  - Se mandi un **vocale** (o chiedi di risponderti a voce), Jarvis risponde anche con una **nota vocale audio** (usando la catena TTS configurata, inclusa la voce Gemini Charon con scudo privacy).
  - Se mandi una **foto** di un **piatto**, di una **lavagna/appunti**, o di una **scena**, Jarvis la analizza e può risponderti anche a voce.
- **Screenshot di chat e messaggi inoltrati → Calendario:** se mandi uno screenshot di una conversazione (es. un appuntamento preso su WhatsApp) o inoltri un messaggio con data/ora, Jarvis estrae l'appuntamento e lo salva direttamente in calendario.
- **Notifiche di Jarvis su WhatsApp:** tutte le notifiche di Jarvis (promemoria, avvisi automatici, risposte dei bot Mac, regole AI) vengono recapitate anche su WhatsApp.
  > **Trucco per la finestra gratuita di 24 ore di Meta:** Meta lascia mandare messaggi gratuiti illimitati per 24 ore dopo ogni tuo messaggio. Con un Comando Rapido (iOS Shortcuts) che invia automaticamente `oggi` ogni mattina alle 9, la finestra resta sempre aperta e ricevi sia il piano della giornata sia tutte le notifiche gratis.

---

# Strada Meta WhatsApp Cloud API (quella in uso)

Ci vogliono circa **20 minuti**, una volta sola. È gratis: Meta fa pagare solo i messaggi iniziati da un'azienda fuori dalla finestra di 24 ore, e con un messaggio al giorno (es. `oggi` al mattino) resti sempre dentro la finestra gratuita.

> I nomi dei pulsanti di Meta cambiano un po' nel tempo e tra italiano e inglese: tra parentesi c'è il nome inglese.

## 1. Crea l'app su Meta

1. Vai su **developers.facebook.com** ed entra con il tuo account Facebook (registrati come sviluppatore: è gratis).
2. In alto: **Le mie app** (My Apps) → **Crea app** (Create App).
3. Scegli caso d'uso **Altro** (Other) → tipo **Business** → nome **Jarvis** → **Crea app**.
4. Nella pagina dell'app, alla voce **WhatsApp** premi **Configura** (Set up). Se chiede un account Business, lascia che ne crei uno nuovo.

## 2. Il numero di prova e il tuo numero

1. A sinistra: **WhatsApp → Configurazione API** (API Setup).
2. Meta ti dà già un **numero di prova** (Test number): è il numero di Jarvis. Non serve una SIM.
3. Alla voce **A** (To) → **Gestisci elenco numeri** → aggiungi **il tuo numero di WhatsApp** e inserisci il codice che ti arriva. (Con il numero di prova Jarvis può parlare solo con i numeri in questo elenco: perfetto per uso personale.)
4. Copia e tieni da parte l'**ID del numero di telefono** (Phone number ID): un numero lungo, tipo `123456789012345`.

## 3. La chiave permanente (System User)

Il token temporaneo nella pagina API Setup dura solo 24 ore. Per averne uno che non scade:

1. Vai su **business.facebook.com/settings** → **Utenti** → **Utenti di sistema** (System users) → **Aggiungi**: nome `jarvis`, ruolo **Amministratore**.
2. Selezionalo → **Assegna risorse** (Assign assets) → **App** → **Jarvis** → attiva **Controllo totale** → Salva.
3. **Genera nuovo token** (Generate new token) → app **Jarvis** → scadenza **Mai** (Never) → spunta **whatsapp_business_messaging** e **whatsapp_business_management** → **Genera**.
4. Copia il token (`EAA…`). Si vede una volta sola: conservalo al sicuro.

## 4. Chiave segreta dell'app e parola di verifica

1. Sul sito degli sviluppatori: **Impostazioni app → Di base** (App settings → Basic) → **Chiave segreta** (App secret) → **Mostra** → copiala.
2. Scegli una **parola di verifica**, per esempio `jarvis-whatsapp-2026`.

## 5. Metti le variabili in Jarvis

Su **vercel.com** → progetto **jarvis** → **Settings → Environment Variables** (ambiente **Production**):

| Nome | Cosa ci va |
|---|---|
| `WHATSAPP_TOKEN` | il token permanente del passo 3 (`EAA…`) |
| `WHATSAPP_PHONE_NUMBER_ID` | l'ID del numero del passo 2 |
| `WHATSAPP_APP_SECRET` | la chiave segreta dell'app del passo 4 |
| `WHATSAPP_VERIFY_TOKEN` | la parola di verifica del passo 4 |
| `WHATSAPP_MIO_NUMERO` | il **tuo** numero WhatsApp col prefisso, solo cifre: es. `393331234567` |

Poi ripubblica Jarvis su Vercel (redeploy dell'ambiente Production).

## 6. Collega il webhook su Meta

1. Sul sito degli sviluppatori: **WhatsApp → Configurazione** (Configuration) → **Webhook** → **Modifica** (Edit):
   - **URL di callback**: `https://IL-TUO-JARVIS.vercel.app/api/whatsapp/webhook`
   - **Token di verifica**: la parola del passo 4
   - **Verifica e salva** (Verify and save).
2. Sotto, in **Campi del webhook** (Webhook fields) → accanto a **messages** premi **Iscriviti** (Subscribe).

## 7. Prova

1. Salva il numero di prova tra i contatti come **Jarvis** (puoi anche impostare la foto profilo dal pannello WhatsApp Business).
2. Scrivigli **aiuto**: risponde con l'elenco dei comandi.
3. Prova «ho speso 3 euro di caffè», «che impegni ho oggi?», `/agenti`, `/doc`, un vocale o uno screenshot di una chat con un appuntamento.

### Se qualcosa non va
- **Nessuna risposta**: controlla che `WHATSAPP_MIO_NUMERO` sia il tuo numero con il prefisso senza spazi né `+`, e che il campo **messages** sia iscritto nel webhook.
- **Notifiche che non arrivano fuori dalle 24 ore**: scrivi `oggi` (o automatizzalo con iOS Shortcuts ogni mattina) per riaprire la finestra di 24 ore.
- **Un numero dedicato**: in **Configurazione API → Aggiungi numero di telefono** puoi collegare una SIM o un fisso non su WhatsApp e aggiornare solo `WHATSAPP_PHONE_NUMBER_ID`.

### Sicurezza, in breve
Jarvis accetta solo messaggi firmati da Meta (`X-Hub-Signature-256` verificato con `WHATSAPP_APP_SECRET` in tempo costante) e risponde **solo al tuo numero**: chiunque altro scriva viene ignorato in silenzio. Le chiavi stanno solo su Vercel, mai nel codice.

---

# Strada Twilio (alternativa di riserva)

Utile se non vuoi creare un account Meta Developer. Circa **10 minuti**, una volta sola.

1. Su **twilio.com** crea un account e recupera **Account SID** (`AC…`) e **Auth Token**.
2. In **Messaging → Try it out → Send a WhatsApp message** manda al numero sandbox (`+1 415 523 8886`) la frase `join …` dal tuo WhatsApp.
3. Su Vercel (ambiente **Production**) imposta `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` e `WHATSAPP_MIO_NUMERO` (`393331234567`), poi ripubblica.
4. In **Sandbox settings → When a message comes in** imposta `https://IL-TUO-JARVIS.vercel.app/api/whatsapp/webhook/twilio` (**POST**) → **Save**.
5. Se non scrivi per 3 giorni Twilio scollega la sandbox: basta rimandare la frase `join …`.
