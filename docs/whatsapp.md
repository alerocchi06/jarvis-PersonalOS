# Jarvis su WhatsApp — la guida

Ci sono due strade. **Quella in uso è Twilio** (dal 5 dic 2026): Meta non mandava l'SMS per verificare l'account sviluppatore.
La strada Meta resta pronta più sotto, se un giorno si vuole un numero tutto per Jarvis senza "join".

---

# Strada Twilio (quella in uso)

Circa **10 minuti**, una volta sola. La prova di Twilio è gratuita.

## 1. Account Twilio
1. Vai su **twilio.com** → **Sign up** e crea l'account (ti chiede di confermare email e numero di telefono).
2. Alle domande iniziali rispondi come vuoi (es. "WhatsApp", "With code"): non cambiano niente.
3. Nella pagina principale (**Console**) trovi **Account SID** (inizia con `AC…`) e **Auth Token** (premi *Show*). Tienili da parte.

## 2. La sandbox di WhatsApp
1. Nel menu a sinistra: **Messaging → Try it out → Send a WhatsApp message**.
2. La pagina mostra un numero (**+1 415 523 8886**) e una parola d'ordine tipo **join cane-rosso**.
3. Dal tuo WhatsApp manda quella frase a quel numero. Twilio risponde che sei collegato. Salva il numero tra i contatti come **Jarvis**.

## 3. Le chiavi in Jarvis
Su **vercel.com** → progetto **jarvis** → **Settings → Environment Variables**, ambiente **Production**:

| Nome | Cosa ci va |
|---|---|
| `TWILIO_ACCOUNT_SID` | l'Account SID (`AC…`) |
| `TWILIO_AUTH_TOKEN` | l'Auth Token |
| `WHATSAPP_MIO_NUMERO` | il **tuo** numero WhatsApp col prefisso, solo cifre: es. `393331234567` |

Poi ripubblica (`npm run pubblica -- jarvis`, o dimmelo).

## 4. Dì a Twilio dove mandare i messaggi
1. Sempre in **Send a WhatsApp message** → scheda **Sandbox settings**.
2. In **When a message comes in** incolla `https://IL-TUO-JARVIS.vercel.app/api/whatsapp/webhook/twilio`, metodo **POST** → **Save**.

## 5. Prova
Scrivi **aiuto** a Jarvis: deve risponderti con l'elenco di cosa sa fare.

### Il "join" ogni tanto
Se per **3 giorni** non scrivi niente a Jarvis, Twilio ti scollega: il primo messaggio dopo non riceve risposta.
Rimanda la stessa frase **join …** (la trovi anche nella pagina della sandbox) e riprendi. Non serve altro.

### Se qualcosa non va
- **Nessuna risposta**: controlla il join, che `WHATSAPP_MIO_NUMERO` sia il tuo numero col 39 davanti senza spazi, e che l'indirizzo
  del passo 4 sia esattamente quello (Jarvis controlla la firma di Twilio su quell'indirizzo: se è diverso, ignora i messaggi).
- **Risponde "Qualcosa è andato storto"**: Jarvis ha ricevuto il messaggio ma qualcosa dopo non è andato; dimmelo e guardo i log.
- La prova gratuita di Twilio ha un credito iniziale; i messaggi della sandbox costano pochi millesimi l'uno.

---

# Strada Meta (pronta, non in uso)

Alla fine avrai un contatto **Jarvis** su WhatsApp: gli scrivi o gli mandi un vocale e lui fa quello che fa su Telegram
(salva spese, task, impegni; risponde alle domande; «oggi», «spesa», «peso 82,4», «aiuto»).

Ci vogliono circa **20 minuti**, una volta sola. È gratis: WhatsApp fa pagare solo i messaggi che un programma manda per primo
dopo 24 ore di silenzio, e Jarvis risponde soltanto quando scrivi tu.

> I nomi dei pulsanti di Meta cambiano un po' nel tempo e tra italiano e inglese: tra parentesi c'è il nome inglese.

---

## 1. Crea l'app su Meta

1. Vai su **developers.facebook.com** ed entra con il tuo account Facebook (se te lo chiede, registrati come sviluppatore: è gratis).
2. In alto: **Le mie app** (My Apps) → **Crea app** (Create App).
3. Quando chiede cosa vuoi fare, scegli **Altro** (Other) → tipo **Business** → nome **Jarvis** → **Crea app**.
4. Nella pagina dell'app, alla voce **WhatsApp** premi **Configura** (Set up). Se chiede un "account Business", lascia che ne crei uno nuovo.

## 2. Il numero di prova e il tuo numero

1. A sinistra: **WhatsApp → Configurazione API** (API Setup).
2. Meta ti ha già dato un **numero di prova** (Test number): è il numero di Jarvis. Non serve una SIM.
3. Nella stessa pagina, alla voce **A** (To) → **Gestisci elenco numeri** → aggiungi **il tuo numero di WhatsApp** e inserisci il codice
   che ti arriva. (Con il numero di prova Jarvis può parlare solo con i numeri in questo elenco: va benissimo, sei tu.)
4. Copia e tieni da parte l'**ID del numero di telefono** (Phone number ID): un numero lungo, tipo `123456789012345`.

## 3. La chiave che non scade

La chiave che si vede in quella pagina dura solo 24 ore. Serve quella permanente:

1. Vai su **business.facebook.com/settings** → **Utenti** → **Utenti di sistema** (System users) → **Aggiungi**:
   nome `jarvis`, ruolo **Amministratore**.
2. Selezionalo → **Assegna risorse** (Assign assets) → **App** → **Jarvis** → attiva **Controllo totale** → Salva.
3. **Genera nuovo token** (Generate new token) → app **Jarvis** → scadenza **Mai** (Never) → spunta i permessi
   **whatsapp_business_messaging** e **whatsapp_business_management** → **Genera**.
4. Copia la chiave (una stringa lunghissima che inizia con `EAA…`). Si vede una volta sola: tienila da parte.

## 4. La chiave segreta dell'app e la parola di verifica

1. Sul sito degli sviluppatori: **Impostazioni app → Di base** (App settings → Basic) → **Chiave segreta** (App secret) → **Mostra** → copiala.
2. Inventa una **parola di verifica**, per esempio `jarvis-whatsapp-2026` (non serve ricordarla, solo copiarla due volte).

## 5. Metti i codici in Jarvis

Su **vercel.com** → progetto **jarvis** → **Settings → Environment Variables**. Aggiungi queste cinque (ambiente **Production**):

| Nome | Cosa ci va |
|---|---|
| `WHATSAPP_TOKEN` | la chiave permanente del passo 3 (`EAA…`) |
| `WHATSAPP_PHONE_NUMBER_ID` | l'ID del numero del passo 2 |
| `WHATSAPP_APP_SECRET` | la chiave segreta del passo 4 |
| `WHATSAPP_VERIFY_TOKEN` | la parola di verifica del passo 4 |
| `WHATSAPP_MIO_NUMERO` | il **tuo** numero WhatsApp col prefisso, solo cifre: es. `393331234567` |

Poi dimmelo: ripubblico Jarvis così le legge (o, se vuoi farlo tu: `npm run pubblica -- jarvis`).

## 6. Collega WhatsApp a Jarvis

1. Sul sito degli sviluppatori: **WhatsApp → Configurazione** (Configuration) → **Webhook** → **Modifica** (Edit):
   - **URL di callback**: `https://IL-TUO-JARVIS.vercel.app/api/whatsapp/webhook`
   - **Token di verifica**: la parola del passo 4
   - **Verifica e salva** (Verify and save). Se dà errore, di solito Jarvis non è ancora stato ripubblicato col passo 5.
2. Sotto, in **Campi del webhook** (Webhook fields) → accanto a **messages** premi **Iscriviti** (Subscribe).

## 7. Prova

1. Salva il numero di prova tra i contatti come **Jarvis**.
2. Scrivigli **aiuto**: deve risponderti con l'elenco di cosa sa fare.
3. Poi prova «ho speso 3 euro di caffè», «che impegni ho oggi?», un vocale.

---

### Se qualcosa non va

- **Nessuna risposta**: controlla che `WHATSAPP_MIO_NUMERO` sia il tuo numero con il 39 davanti e senza spazi, e che nel passo 6 il campo **messages** sia iscritto.
- **Risponde "Qualcosa è andato storto"**: Jarvis ha ricevuto il messaggio ma qualcosa dopo non è andato; dimmelo e guardo i log.
- **Un numero "vero" per Jarvis** (invece di quello di prova): serve una SIM o un fisso che non sia già su WhatsApp; in **Configurazione API → Aggiungi numero di telefono**. Poi si cambia solo `WHATSAPP_PHONE_NUMBER_ID`.

### Sicurezza, in breve
Jarvis accetta solo messaggi firmati da Meta (la chiave segreta) e risponde **solo al tuo numero**: se qualcun altro scrive al
numero di Jarvis, viene ignorato in silenzio. Le chiavi stanno solo su Vercel, mai nel codice.
