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
