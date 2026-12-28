# L’assistente sul tuo Mac

Serve un Mac Apple Silicon con macOS 14 o successivo e una tua installazione HTTPS aggiornata di Jarvis, con il profilo principale. Configura prima il sito seguendo la guida nel repository. L’app usa il sito per l’accesso, i dati e le risposte.

## Installazione

1. Scarica **Installa-Mac.zip** dalla versione per Mac su GitHub e apri lo ZIP.
2. Apri **Installa.command**. Nel Terminale scegli il nome dell’app, per esempio Luna Blu. Usa fino a 30 caratteri con lettere, spazi o trattini. Invio conferma il nome Jarvis.
3. Scrivi l’indirizzo del tuo sito, per esempio `https://assistente.example.org`. Usa solo un sito sotto il tuo controllo. L’app consente a questo sito di avviare l’ascolto con i permessi che concedi.
4. L’app viene creata in Applicazioni nella tua cartella utente. Accedi e autorizza il microfono e il riconoscimento vocale.
5. Di’ «Luna Blu, che ho oggi?» usando il nome che hai scelto. Il nome vale per l’app Mac, i menu e il richiamo. Il sito mantiene il suo marchio.

La firma è locale. Il pacchetto non è autenticato da Apple e macOS può bloccarlo. Puoi compilare dai sorgenti con gli strumenti da riga di comando di Xcode. Dalla radice del progetto esegui `bash desktop-mac/Installa.command`. Per creare uno ZIP personalizzato senza installarlo usa `bash desktop-mac/build.sh "Luna Blu" https://assistente.example.org`. I pacchetti sono in `desktop-mac/build/`. Distribuisci solo lo ZIP generico se vuoi lasciare a chi installa la scelta del sito.

## Ascolto e privacy

Il richiamo viene riconosciuto in italiano sul Mac. Una breve coda audio in memoria conserva l’inizio della parola. Il riconoscitore si attiva sopra la soglia del rumore e si ferma dopo tre secondi di quiete. Il comando riconosciuto passa al sito. Chiunque nelle vicinanze può pronunciare il richiamo. Se manca il riconoscimento locale, l’ascolto resta disattivato.

Il pulsante rosso nasconde la finestra. L’icona nella barra dei menu permette di riaprirla, sospendere il microfono o uscire. In primo piano puoi usare ⇧⌘M. La pausa manuale rimane anche al riavvio. Il blocco dello schermo sospende l’ascolto. Evita di tenere aperta anche la versione browser con il microfono attivo.

## Aggiornamenti

Esci dall’app e sposta la versione precedente in una cartella di riserva. Ripeti l’installazione con lo stesso indirizzo. L’installatore si ferma se trova già un’app con il nome scelto. Per disinstallare, esci dall’app e spostala nel Cestino. I dati online rimangono nel tuo account.

## Mark VIII · Freefall
Apri Freefall · Assistente schermo dal menu e seleziona una finestra. La registrazione schermo serve per acquisire una singola immagine, comprese le parti coperte della finestra. La voce resta indipendente.

- Leggi e copia testo usa Vision sul Mac. Copiare trasferisce il testo agli appunti di sistema.
- Chiedi all’IA sul Mac richiede macOS 27 e un modello Apple pronto e compatibile con le immagini.
- Chiedi a Jarvis online richiede una sessione attiva. Solo dopo conferma invia l’immagine e la domanda ad Anthropic tramite Jarvis, a consumo.
- Per agire abilita Accessibilità e scegli un controllo supportato. Controlla app, titolo, azione e testo. La conferma scade dopo 30 secondi. Nessun comando automatico dalle risposte. Alcune app non espongono i controlli necessari.

Il filtro di Freefall (FreefallCore.swift, MIT) verifica il processo e la visibilità. ScreenCaptureKit acquisisce senza audio. Il lettore Vision termina dopo la richiesta, con limite di 10 secondi. Per le prove sintetiche eseguire il binario del pacchetto con --test-schermo.

## Mark IX · Memoria automatica sul Mac
Le affermazioni riconosciute nella barra della Home, come «Oggi ho conosciuto Marco, lavora in negozio» e «Per il progetto Apollo abbiamo deciso di iniziare», creano schede locali in ~/Jarvis-Memoria. Puoi sospendere la scrittura automatica dal menu del Mac. Per prendere una nota esplicita usa «Ricordati che…». I file Markdown sono leggibili anche con Obsidian chiuso.

«Dove eravamo rimasti con Apollo?» mostra i risultati recenti sul Mac. Memoria permette di cercare, aprire la fonte e spostarla nel Cestino. Il pulsante Invia dell’anteprima esistente usa il servizio online a consumo. La consultazione locale non richiede questo passaggio.

Il diario collega le note aggiornate per data. Le schede collegate usano i nomi di persone, progetti e materie già presenti. Un aggiornamento dello stesso progetto richiede conferma. La ricerca usa parole, collegamenti e, per domande senza riscontri precisi, il modello italiano di Apple se disponibile su un massimo di 36 candidati. Nessun servizio di indicizzazione residente. Le frasi non riconosciute seguono il normale percorso della chat. Evita segreti nelle note. Il filtro dei dati sensibili è euristico.

## 1.7.3 · Ricordi dalle conversazioni
Su Mac, nella Home e in modalità Jarvis, il testo dell’utente può lasciare fino a due ricordi per turno dopo la risposta. Il motore usa il confronto semantico italiano di NaturalLanguage e controlli grammaticali locali. Non invia altro testo a servizi di estrazione, non usa le risposte del modello come fonte e non richiede un servizio sempre attivo. La conversazione normale continua a usare i servizi di Jarvis. Il primo utilizzo può richiedere più tempo per caricare il modello italiano.

Sono escluse dall’analisi automatica le richieste in modalità Privacy, le frasi riconosciute come sensibili, le citazioni, gli esempi e le ipotesi riconoscibili. Per escludere un messaggio puoi scrivere «non memorizzare». Per escludere tutti i salvataggi automatici disattiva Memoria automatica dal menu del Mac. Le regole possono sbagliare e non coprono tutte le espressioni. Il classificatore valuta ciascun messaggio separatamente. Per correggere o eliminare un fatto apri Memoria dalla Home. Per garantire il salvataggio di un fatto importante usa la funzione esplicita «Ricordati che…».

## 1.8.9 · VoceMotore v2, Mini-HUD vetro e batteria Mac
- **VoceMotore v2 + scudo audio (`AudioSicuro.m`):** cancellazione eco hardware Apple (`VoiceProcessingIO`), gestione più fluida di pause microfono e richieste multiple, voce locale Kokoro (`voce_locale.py`) più rapida su Apple Silicon.
- **Mini-HUD vetro (`⌘⇧U` / menu «Mini-HUD vetro»):** finestra flottante compatta in alto al centro che si espande solo quando mostra risposte o menu.
- **Allarme batteria Mac (`IOKit.ps`):** comunica al sito la percentuale di batteria e segnala lo stato di carica / batteria bassa (`< 20%`).
- **Verifica locale dopo compilazione:** usa `bash desktop-mac/verifica.sh` dalla radice del progetto.
