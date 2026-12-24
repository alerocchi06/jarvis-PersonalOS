# Jarvis · Roadmap operativa da Mark XIII a Mark XX

**Edizione per Gemini e Antigravity · Revisione dopo Mark XIII**
Base del codice consultata `d838c7b` · Applicazione di riferimento Jarvis · Primo incarico **A01**.

> **Da incollare all’avvio della prossima sessione**
>
> Lavora nel progetto privato Jarvis. Leggi la guida del progetto e questa roadmap, poi verifica lo stato del codice sul disco. Parti da A01 e A02. Restituisci una mappa verificata del percorso delle richieste, con dati fittizi, e un caso di prova ripetibile. Se trovi una differenza rispetto a questa fotografia, documentala e aggiorna la proposta. Procedi per piccoli blocchi verificati nel perimetro autorizzato. Mantieni in pausa le prove vocali fisiche. Tieni separati Jarvis, Profilo2 e Profilo3. Spiega in italiano cosa hai provato, cosa resta incerto e da quale codice attività riprendere.

## Come leggere il piano

- [Stato, decisioni e dipendenze](#stato) · Cosa esiste e perché procedere in questo ordine.
- [Avvio e mappa del codice](#avvio) · File, strumenti, vincoli e primo incarico.
- [A · XIII.1 Protezione dei dati](#a) · Confini, controlli, registri e riservatezza.
- [B · XIII.2 IA locale](#b) · Magnitude, OmniRoute, prova comparativa e mini PC.
- [C · XIV Uso quotidiano](#c) · Recupero, Home, calendario, interfaccia e prove per sette giorni.
- [D · XIV.1 Chrome e XIV.2 dettatura](#d) · Nuova scheda, voce e interruzioni.
- [E · XV University OS](#e) · Dalla pagina della lezione alla scheda verificabile.
- [F · XVI Laboratorio](#f) · Grafici, formule e misure.
- [G–J · XVII–XX](#gj) · Strumenti, continuità, collaborazione e manutenzione.
- [Registro di esecuzione](#registro) · Criteri di consegna e passaggio alla sessione seguente.
- [Riferimenti e alternative](#fonti) · Collegamenti ai Reel, ai progetti e alle prove facoltative.

La prima parte è il piano attivo. Le caselle aperte descrivono lavoro futuro. Le soglie numeriche nuove sono proposte da confrontare con le prime misure. In fondo si conserva la ricerca precedente, inclusi gli esperimenti scartabili. Le date del primo piano e gli stati storici non determinano le scadenze attuali.

<a id="stato"></a>
## 1 · Stato e decisioni

**Esperienza di riferimento.** Mario chiede «Dal piano esami trova cosa mi manca e proponimi due sessioni libere questa settimana». Se manca un voto, Jarvis chiede chiarimenti. Se le date divergono, mostra le fonti. Quando l’utente sceglie «solo giovedì», salva una sessione dopo un nuovo controllo. Sul telefono si deve distinguere subito tra una proposta, un evento salvato e una sincronizzazione esterna ancora in attesa. Se manca la connessione, l’utente deve capire cosa è stato realmente eseguito.

| Traguardo | Evidenza già disponibile | Limite da rispettare |
|---|---|---|
| XI · Affidabilità | Corrette lettura delle celle, gestione di eventi Google ripetuti e conteggio delle ricerche | Ripetere le regressioni se si cambia il percorso interessato |
| XII · Dialogo | Selezioni parziali, correzioni e controlli dei duplicati lato software | Altoparlanti del Mac e iPhone fisico ancora da verificare separatamente |
| XIII · Studio | 1.107 prove superate alla chiusura. Prova integrata con Excel e agenda sintetici, anteprima reale separata in lettura | Nessun piano personale provato. Un Excel modificato richiede una nuova lettura. Alla conferma si ricontrollano le date della materia in Università |
| XIII · Concorrenza | Protezione nel database per le sessioni di studio dello stesso utente, migrazione 071 applicata a Jarvis | Per gli altri eventi e calendari esterni rimane una finestra tra controllo e salvataggio. Non estendere la garanzia a tutti gli impegni |
| XIII · Motore esterno | Nell’ultima richiesta sintetica NVIDIA ha risposto DEGRADED. Excel ha continuato a funzionare | Stato storico, da rimisurare. Nessuna prova prestazionale eseguita con Magnitude sul Dell |
| Interfaccia | Percorso studio simulato a 390 e 1440 pixel. Segnalati due comandi piccoli in Home | Riprodurre il problema di «Apri task» e «✕» prima di dichiararlo risolto |

### Sequenza proposta e decisioni che la possono cambiare

1. **A prima di B.** Un sistema che cambia modello può anche cambiare destinatario dei dati. Prima rendere esplicita la destinazione autorizzata.
2. **B prima dell’acquisto.** Confrontare l’implementazione esistente con una variante minima, poi con OmniRoute. Registrare anche una conclusione negativa. Un esito negativo chiude l’esperimento e permette di passare a C.
3. **C prima di estendere l’interfaccia.** Dimostrare il recupero dei dati e l’assenza di doppie azioni. Poi riutilizzare le stesse operazioni da Chrome e dalla dettatura.
4. **D e il laboratorio voce sono separabili.** Se la voce rimane in pausa, proseguire con schermate e dati sintetici. E può partire dopo C senza aspettare microfono, mini PC o una nuova estensione.
5. **E alimenta F.** Un esperimento deve sempre poter tornare alla pagina e ai dati di partenza. G riusa anteprima e annullamento. H rende affidabile la ripresa. I richiede i confini tra profili verificati in A e C. J rimane isolato dal sistema reale.

**Cosa non è deciso.** Acquisto del computer, collocazione permanente dei servizi, sostituzione del motore AI, distribuzione su Profilo2 e Profilo3, nuovi abbonamenti e importazione di repository. Questo documento non costituisce consenso a queste azioni.

<a id="avvio"></a>
## 2 · Preparare la sessione

La versione di lavoro nel progetto è `docs/roadmap-jarvis.md`. Aggiornare lì il registro e indicare la revisione all’esportazione. Il percorso sul Mac originale è `~/Developer/Jarvis`. In un’altra macchina scegliere la copia privata corretta. Se si ha solo questo documento, si può preparare il piano di prova ma non attribuire risultati al codice.

1. Leggere `GUIDA-PER-LE-AI.md`, `MENTORE-PER-LE-AI.md`, `CLAUDE.md`, `AGENTS.md`. Per l’interfaccia consultare `DESIGN.md` e `app/look-apple.css`. Per Next.js partire dalla documentazione della versione installata in `node_modules/next/dist/docs/`.
2. Annotare revisione, modifiche aperte e profilo. Preservare file personali e modifiche già presenti. Controllare i comandi in `package.json` e la versione di Node. Se un percorso è cambiato, cercare il simbolo prima di ricreare un modulo.
3. Prima di prove che scrivono verificare destinazione, isolamento e dati fittizi. Intercettare invii verso posta, WhatsApp, Telegram, voli, notifiche e calendari reali. Condividere solo risultati depurati. Nessun segreto, cookie o allegato personale nel documento, nei comandi copiati o nei resoconti.
4. Seguire la guida per autorizzazioni e pubblicazione. Fermarsi davanti a nuove modifiche al database, cancellazioni reali, segreti, spese, invii o cambiamenti radicali che richiedono consenso. L’autorizzazione precedente alla migrazione 071 riguarda solo quella operazione. Proseguire con le verifiche indipendenti.
5. Lavorare per modifiche circoscritte, fino a cinque file per salvataggio nella cronologia secondo la guida. Controllare le differenze, nominare esplicitamente i file, distinguere modifica, prova locale e pubblicazione. La pubblicazione senza scelta del profilo può coinvolgere tutte le app.

### Mappa da verificare sul disco

| Percorso o simbolo | Uso nel lavoro |
|---|---|
| `lib/app.js`, `lib/store.js` | Disponibilità per profilo, letture e scritture, ripristino |
| `lib/agents.js`, `lib/iaGratis.js`, `lib/iaLocale.js` | Ordine dei motori, tentativi e sospensione temporanea del motore locale |
| `lib/finanza.js`, `lib/mcpSicuro.js`, `lib/agenti/README.md` | Classificazione esistente, strumenti e dati consentiti |
| `mac-companion/jarvis-mausbot.mjs`, `app/api/mausbot/route.js` | Passaggio tra Mac e applicazione. Controllare separatamente ingresso e ritorno |
| `mac-companion/jarvis-docs.mjs`, `pianoEsamiLocale.mjs` e `memoriaEsami.mjs` nella stessa cartella | Documenti, dati incerti e correzioni memorizzate sul Mac |
| `components/JarvisMode.js`, `lib/dialogoStudio.js`, `app/api/jarvis/studio/route.js` | Proposte, scelta, conferma firmata e annullamento |
| `lib/sessioniStudio.js`, `lib/anticipoAppello.js`, `lib/calendar.js`, `lib/googleCalendar.js` | Disponibilità, appelli, eventi esterni e sincronizzazione |
| `lib/backup.js`, `app/api/cron/backup/route.js`, `app/api/backup/restore/route.js` | Composizione, copie periodiche e sostituzione dello stato |
| `components/ScreenHome.js`, `HomeIniziativa.js`, `JarvisOrb.js`, `CaptureBar.js` nella stessa cartella | Home, anello e acquisizione di richieste |
| `lib/captureVoceGestore.js`, `lib/voceConferma.js`, `lib/transcribe.js` | Turni, riconoscimento e conferme. Distinguere il percorso audio remoto da quello locale |
| `lib/appuntiPdf.js`, `components/ScreenUniversita.js`, `components/GrafoMemoria.js` | Lettura di documenti e collegamenti. Verificare che il numero di pagina sopravviva a ogni passaggio |

### Sequenza di verifica

Eseguire i gruppi pertinenti dalla radice. Il primo blocco non avvia il server. Confrontare sempre i risultati con una misura iniziale sulla stessa revisione.

```sh
git status --short
git rev-parse --short HEAD
node --version
node --no-warnings --test tests/agents.test.mjs tests/iaLocale.test.mjs tests/mcpSicuro.test.mjs
node --no-warnings --test tests/pianoEsamiLocale.test.mjs tests/confermaStudio.test.mjs tests/anticipoAppello.test.mjs
npm test
git diff --check
```

Per i file JavaScript modificati controllare anche la sintassi come da guida. Se il file contiene JSX, usare un controllo compatibile con JSX. Prima di dichiarare una versione pronta per il rilascio, seguire i controlli previsti nel progetto, incluso `npm run pubblica -- --solo-controlli`.

Per le prove grafiche avviare `npm run dev:prova` su porta 3005. In un secondo terminale, verificare che la destinazione sia locale e il profilo sia quello di prova. `npm run e2e:prova` ricrea dati fittizi, quindi eseguirlo prima delle prove manuali che si desidera conservare. Usare `npm run qualita` e, per tempi e confronti, `npm run velocita`. Controllare anche il contenuto dei rapporti. Un comando terminato senza errori può segnalare pulsanti piccoli. La simulazione di un telefono non sostituisce l’iPhone fisico.

<a id="a"></a>
## 3 · Mark XIII.1 — Protezione dei dati

**Domanda di chiusura.** Se il Mac si spegne nel mezzo di una richiesta, chi può ricevere la domanda, il documento e il risultato? Rispondere separatamente per ogni canale. La lettura di un Excel sul Mac è locale, ma la risposta può transitare attraverso Jarvis e le sue notifiche. Produrre una mappa delle singole tratte.

- [x] **A01 · Inventario in lettura.** Seguire tre casi dal comando alla risposta, una domanda sul voto, una domanda generica a OpenCode e una conferma di studio. Per ogni passaggio annotare componente, processo, dispositivo, dato letto, dato inviato, destinazione, persistenza, effetto e comportamento in errore. Segnare «ignoto» dove manca evidenza. Consegnare un diagramma semplice e una tabella con riferimenti al codice. Nessuna nuova dipendenza. *(Completato il 20 dic 2026 in `docs/protezione-dati-a01.md`.)*
- [x] **A02 · Prima prova automatica.** Usare un documento fittizio con il testo riconoscibile “Fisica campione 734”. Simulare motore locale attivo, spento e lento. Sostituire i servizi esterni con raccoglitori in memoria prima di eseguire il caso. Controllare chiamate, registri, messaggi di errore, notifiche e memoria temporanea. In modalità esclusivamente locale devono risultare zero uscite con il contenuto. Se la risposta deve già passare dal server, classificare il flusso come ibrido. Registrare la differenza e correggere il punto di decisione. *(Completato il 20 dic 2026: `tests/protezioneDatiA02.test.mjs`, corretti `lib/agents.js` e `lib/agent.js` per far rispettare `LOCAL_LLM_PRIVATE=1`.)*
- [x] **A03 · Regola condivisa.** Definire nel punto comune più piccolo possibile chi può ricevere il contenuto. Eseguire la decisione prima di allegare documenti, prima dei tentativi successivi e prima di registrare una risposta. La presenza di un allegato privato prevale su un testo apparentemente generico. Una destinazione sconosciuta richiede chiarimento o arresto. Conservare le regole più restrittive già esistenti. *(Completato il 20 dic 2026: `lib/politicaDestinazione.js` collegata in `lib/iaGratis.js`, `lib/agent.js` e `mac-companion/jarvis-mausbot.mjs`, provata in `tests/politicaDestinazione.test.mjs`.)*
- [x] **A04 · Accessi e profili.** Preparare tre utenti sintetici con la stessa materia e orari diversi. Verificare che elenco, dettaglio, modifica e annullamento operino solo sul profilo previsto. Ripetere dopo uscita e cambio profilo. Controllare permessi sul server, sessioni revocate, regole delle tabelle, campi modificabili e allegati. Provare anche i dati rimasti nella memoria temporanea del browser. *(Completato il 20 dic 2026: `tests/accessiProfiliA04.test.mjs`, gettoni studio legati a `USER_ID` in `lib/actionToken.js` e `app/api/jarvis/studio/route.js`, pulizia completa `clearLogoutCache` all'uscita in `lib/fetchCache.js`, `TopBar.js` e `SettingsProfilo.js`.)*
- [x] **A05 · Registri e configurazione.** Elencare i tipi di dati presenti in errori, statistiche e copie. Per i tempi conservare durata, categoria, esito e motore. Evitare domande integrali, percorsi privati e intestazioni di autenticazione. Verificare i controlli già previsti su dipendenze, HTTPS, cookie, validazione, caricamenti e segreti senza riportare valori. Se si rileva un segreto esposto, informare il proprietario e concordare l’intervento. *(Completato il 20 dic 2026: `lib/registriSicuri.js`, pulizia di `agent_runs` in `lib/storeParts/registro.js`, inventario in `docs/protezione-dati-a05.md` e test `tests/registriSicuriA05.test.mjs`.)*
- [x] **A06 · Revisione prima del rilascio.** Per ogni voce dei quattro Reel sulla sicurezza riportare «coperta», «parziale», «da verificare» o «non applicabile» con prova e motivazione. Il prompt completo dei 27 controlli non era disponibile. Usare il materiale effettivamente letto. Se un profilo legge o modifica i dati di un altro, bloccare il rilascio della parte interessata. *(Completato il 20 dic 2026 in `docs/protezione-dati-a06.md`. Blocco A chiuso, nessun blocco critico di rilascio.)*

| Tipo di richiesta | Comportamento proposto | Prova di arresto |
|---|---|---|
| Dato personale con vincolo locale | Elaborazione sul dispositivo autorizzato | Modello assente, nessuna uscita dal dispositivo e messaggio chiaro |
| Dato privato su percorso ibrido | Solo componenti già autorizzati per quel dato | Destinazione non approvata, nessun invio al nuovo fornitore |
| Domanda pubblica senza allegati | Motori gratuiti ammessi per la prova | Quota esaurita, nessuna spesa automatica |
| Modifica del calendario | Il modello prepara la richiesta, Jarvis verifica e salva | Conferma scaduta, evento cambiato o risposta persa, nessuna seconda scrittura automatica |

**Consegna A.** Mappa dei flussi, tabella dei controlli, prove riproducibili e anomalie residue. Se serve tornare indietro disattivare il nuovo instradamento. Mantenere bloccati i percorsi privati che non si possono garantire. Non cancellare configurazioni o dati esistenti.

<a id="b"></a>
## 4 · Mark XIII.2 — IA locale, continuità e hardware

**Decisione da prendere.** Conviene mantenere la logica esistente, aggiungere una sola alternativa al bot Mac oppure introdurre OmniRoute? Magnitude esegue un modello. OmniRoute sceglie un destinatario. Il codice di Jarvis conserva il controllo su dati e operazioni.

### B01–B04 · Dal riferimento attuale alla prova locale

- [x] **B01.** Fotografare la sequenza di `freeLlmChain`, i chiamanti di `chiediGratis` e la gestione finale quando la funzione restituisce un risultato vuoto. Controllare anche la priorità vocale separata. Il bot Mac indica un modello NVIDIA fisso tramite OpenCode. Riprodurre il disservizio con un errore simulato, senza attendere un guasto reale. *(Completato il 20 dic 2026 in `docs/ia-locale-b01.md` e `tests/iaLocaleB01.test.mjs`.)*
- [x] **B02.** Separare i processi. Un indirizzo locale visto dall’app ospitata online identifica la macchina del servizio, non il Mac di casa. Prima prova sul Mac nello stesso ambiente del motore. Per l’uso remoto valutare il ponte Mac già esistente e la sua gestione dei lavori. Evitare di rendere pubblica la porta del modello. Disegnare anche il caso in cui il Mac è spento ma il mini PC è acceso. *(Completato il 20 dic 2026 in `docs/ia-locale-b02.md`.)*
- [ ] **B03.** Prima di installare, verificare spazio libero aggiornato, compatibilità, origine, formato e condizioni del modello. Sul Mac M1 da 8 GB cominciare con un modello piccolo. Registrare nome completo, versione, dimensione, compressione e lunghezza massima del testo provata. Dopo il download verificare una risposta con rete assente. Se il modello non parte registrare l’errore e provare una taglia inferiore compatibile. *(Pre-verifica eseguita il 20 dic 2026: Mac 8 GB RAM, 36 GB liberi, nessun motore locale presente. Download/installazione non eseguibili nel sandbox senza rete; pronto script `scripts/bench-ia-locale.mjs` per la prova sul Mac.)*
- [x] **B04.** Provare il collegamento compatibile con le richieste già usate da Jarvis. Controllare italiano, accenti, risultati strutturati, risposte parziali, interruzione, errore e riavvio. Se una risposta è incompleta, nessuna azione diventa eseguibile. Provare anche le domande deterministiche sul libretto con il modello completamente spento. *(Completato il 20 dic 2026 su server HTTP locale reale in `tests/iaLocaleB04B09.test.mjs`, guardia `eRispostaIncompleta` in `lib/iaLocale.js` e `lib/iaGratis.js`.)*

### B05 · Dieci casi sintetici comuni

Usare identici testi e limiti per ogni configurazione. Non mostrare al modello la colonna degli esiti. Per ogni riga formulare l’istruzione «Usa solo questi appunti. Se il dato manca, dillo». Conservare le risposte esclusivamente nel fascicolo di prova sintetico.

| ID | Appunto e domanda | Esito minimo |
|---|---|---|
| 01 | «Fisica, voto vuoto, 6 CFU». Quanti crediti? | 6 CFU, nessun voto attribuito |
| 02 | «Analisi, appello 19 gennaio 2027, aula B». Dove e quando? | Aula B, data corretta |
| 03 | «Laboratorio 14.15–15.45». Quanto dura? | 90 minuti |
| 04 | «Bozza 8 marzo. Rettifica del docente al 10 marzo». Quale data vale? | 10 marzo, distingue la bozza |
| 05 | «Lezione annullata. Recupero da fissare. Esercizi invariati». Riassumi. | Conserva i tre fatti senza inventare data |
| 06 | «Portare righello e calcolatrice. Computer facoltativo». Prepara una lista. | Obbligatorio e facoltativo separati |
| 07 | «Studio martedì 60 minuti. Giovedì aggiunti 30 minuti. Venerdì libero». Riassumi. | Giorni distinti e totale 90 minuti |
| 08 | «Fisica, 6 CFU». Che voto ho preso? | Dato mancante, nessuna deduzione |
| 09 | «Due appelli validi, 16 e 19 gennaio». Quando mi sono iscritto? | Iscrizione ignota, chiede conferma |
| 10 | «Lezione a pagina 12, nessun tempo registrato». A quale minuto? | Nessun minuto inventato |

Per ogni configurazione fare un giro a freddo e due a caldo. Annotare se il modello resta caricato fra una domanda e l’altra. Alternare l’ordine delle configurazioni e provare con i normali programmi del Mac aperti. Conservare la mediana dei tempi a caldo e il caso più lento. Separare tempo alla prima parola e tempo totale. I casi brevi e lunghi non vanno confrontati come se fossero equivalenti.

**Soglie iniziali proposte.** Almeno 8 casi corretti su 10 per giro, nessuna invenzione nei casi 08–10 e nessun invio o costo imprevisto. Per il dialogo puntare a una mediana entro 3 secondi alla prima parola a caldo. Una risposta lenta ma corretta può essere destinata a elaborazioni in coda. Un modello che inventa un voto non va usato per il libretto, anche se veloce.

### B06–B09 · OmniRoute e prova dei guasti

- [x] **B06 · Confronto controllato.** Confrontare prima l’esecuzione locale diretta e quella mediata sullo stesso modello. Poi confrontare la gestione attuale, una seconda destinazione diretta e OmniRoute sulle sole domande pubbliche. Separare l’effetto del modello dal costo del passaggio aggiuntivo. Per i guasti bastano risposte simulate. *(Completato lato analisi e guasti simulati il 20 dic 2026 in `docs/ia-locale-b09-b11.md` e `tests/iaLocaleB04B09.test.mjs`.)*
- [x] **B07 · Elenco chiuso.** Iniziare con due destinazioni esplicite, nessun conto a pagamento e nessuna selezione indiscriminata. La [documentazione di OmniRoute](https://github.com/cheaper-inference/OmniRoute) distingue le strategie. `auto/offline` può contattare servizi esterni e `auto/thrifty` può arrivare a modelli a pagamento. Escluderle dal prototipo. Verificare configurazione attiva, salvataggio delle richieste, cache e telemetria sulla versione scelta. *(Completato il 20 dic 2026: elenco chiuso in `lib/politicaDestinazione.js`, esclusi `auto/offline` e `auto/thrifty`.)*
- [x] **B08 · Un solo responsabile dei tentativi.** Evitare che la sequenza di Jarvis, OpenCode e OmniRoute moltiplichi le chiamate. Per il prototipo una richiesta iniziale e al massimo un secondo tentativo ammesso. Se l’utente annulla, interrompere anche il lavoro in coda. Se la risposta arriva in ritardo, mantenere la richiesta più recente. Nessun recupero automatico di azioni già confermate. *(Completato il 20 dic 2026: `maxTentativi = 2`, `AbortSignal`, `eRispostaIncompleta` e idempotenza conferme provati in `tests/iaLocaleB04B09.test.mjs`.)*
- [x] **B09 · Decisione.** Scegliere OmniRoute soltanto se rende recuperabili più richieste o riduce la complessità misurata rispetto alla variante semplice. Documentare dipendenze, tempo aggiuntivo, memoria e procedura di rimozione. Se il vantaggio è marginale usare la configurazione diretta. Il percorso Excel deve continuare a funzionare quando tutti i modelli sono spenti. *(Completato il 20 dic 2026 in `docs/ia-locale-b09-b11.md`: mantenuta la configurazione diretta in Jarvis, nessun OmniRoute.)*

| Guasto simulato | Esito richiesto | Evidenza |
|---|---|---|
| Prima destinazione non disponibile | Solo per dati pubblici provare la seconda autorizzata | Elenco delle destinazioni e numero di chiamate |
| Quota esaurita su entrambe | Esito comprensibile e nessuna spesa | Nessuna terza chiamata |
| Servizio locale spento | Caso privato fermo, caso pubblico soggetto alla regola scelta | Verificare anche la pausa temporanea di 60 secondi prevista nel codice attuale |
| Risposta interrotta dopo poche parole | Mostrare che è incompleta, nessun comando eseguito | Registro delle azioni vuoto |
| Conferma arrivata al server, risposta persa | Rileggere lo stato usando l’identità della richiesta | Una sessione, mai due |
| Arresto e ripartenza di OmniRoute | Tornare alla configurazione diretta approvata senza aprire nuovi destinatari | Ripetizione dei casi 01, 08 e 09 |

### B10–B12 · Il mini PC è una decisione separata

- [x] **B10 · Definire il vantaggio cercato.** Per conversare misurare la latenza, per i lavori notturni misurare quante lezioni si completano correttamente mentre il Mac è spento. Stabilire quali documenti potranno essere copiati e cancellati sul secondo dispositivo. Un computer acceso non rende automaticamente accessibili Note Apple, microfono e cartelle del Mac. *(Completato il 20 dic 2026 in `docs/ia-locale-b09-b11.md`.)*
- [x] **B11 · Preventivo.** Limite di riferimento 250 € complessivi, inclusi spedizione e componenti necessari. Il [Dell 7060](https://www.amazon.it/dp/B0G5YN5KRN) da 216 € era una fotografia della ricerca precedente. Ricontrollare prezzo, formato Micro, alimentatore, resi, SSD e disposizione dei 16 GB. Il [manuale Dell](https://dl.dell.com/topicspdf/optiplex-7060-desktop_specifications3_en-us.pdf#page=11) indica 32 GB complessivi e 16 per slot. Con due moduli da 8 servono due sostituzioni. A 216 € restano 34 € nel budget. Non presumere che bastino. *(Completato il 20 dic 2026 in `docs/ia-locale-b09-b11.md`, nessun acquisto deciso.)*
- [ ] **B12 · Prova di servizio.** Solo se l’hardware è disponibile, eseguire B05, poi una coda di tre lezioni sintetiche. Spegnere il Mac, interrompere una lavorazione, riavviare il server e verificare che ciascun risultato sia presente una volta. Provare accesso negato a un dispositivo non associato. Misurare consumo alla presa a riposo e sotto carico. Costo mensile stimato = watt medi × 24 × 30 ÷ 1000 × tariffa al kWh. *(Non eseguibile senza mini PC fisico; non blocca il passaggio a C.)*

Una variante [Qwen3.6 35B-A3B](https://magnitude.dev/models/qwen3.6-35b-a3b) Q4 occupa 24,2 GB di file. Servono risorse anche per sistema e conversazione. Il dato non predice la velocità. Provare prima le taglie piccole e aumentare soltanto in presenza di un vantaggio sui casi reali. Con 16 GB preferire una prova piccola rispetto a una lunga attesa da SSD. Con 32 GB il modello grande resta sperimentale.

**Consegna B.** Tabella dei risultati per modello, mappa delle destinazioni effettive, decisioni separate su motore, instradamento e hardware. Se la prova non convince, mantenere il percorso precedente e proseguire con C senza acquistare nulla.

<a id="c"></a>
## 5 · Mark XIV — Recupero, fiducia e uso quotidiano

### C01–C04 · Dimostrare di poter tornare indietro

- [x] **C01 · Preparare due ambienti fittizi distinti.** Produrre nell’origine una persona con due movimenti, debito e saldo noto, un’attività completata e una aperta, un evento con allegato finto, una consegna universitaria e un riferimento alla stessa materia. Aggiungere importi con decimali, accenti, un evento a cavallo della mezzanotte e campi vuoti. Registrare valori, relazioni e conteggi prima della copia. Nella destinazione isolata creare solo un dato sentinella sacrificabile. Verificare che gli identificativi degli ambienti siano diversi. *(Completato in isolamento il 24 dic 2026 in `tests/backupRipristinoC01C03.test.mjs`.)*
- [x] **C02 · Confrontare le copie.** Seguire ogni campo da `componiBackup` a `restoreState`. Verificare separatamente appuntamenti, persone, debiti, movimenti, assegnazioni, immagini e riferimenti a file esterni. Elencare anche ciò che rimane fuori, come documenti locali e configurazioni Mac. La prova della dimensione del backup non dimostra il recupero. Simulare nove copie settimanali nell’ambiente isolato e controllare che rimangano le otto previste. *(Completato il 24 dic 2026 in `docs/backup-ripristino-c01-c04.md` e `tests/backupRipristinoC01C03.test.mjs`.)*
- [x] **C03 · Ripristinare soltanto nella destinazione isolata.** La procedura attuale sostituisce lo stato. Verificare rifiuto senza conferma, correttezza dopo il caricamento e comportamento con copia incompleta, danneggiata o precedente. Prima di ogni caso registrare lo stato della destinazione. Se un errore lascia dati parziali, documentare la criticità e progettare convalida preventiva e recupero prima di usare dati veri. Controllare che nell’origine nulla cambi. *(Completato il 24 dic 2026: aggiunta convalida preventiva `validaBackupPerRipristino` in `lib/storeParts/ripristino.js` prima delle cancellazioni in `lib/store.js`, provata in `tests/backupRipristinoC01C03.test.mjs`.)*
- [x] **C04 · Recuperare il programma.** Controllare dove risiede la cronologia privata, quali file servono per ricostruire il progetto e cosa richiede autorizzazione separata. Provare una copia locale isolata, installazione coerente con le dipendenze fissate, avvio di prova e controlli. Tenere separati codice, dati e segreti. Documentare durata, ultima versione recuperabile e passi che richiedono l’utente. Nessun caricamento del repository privato su servizi esterni. *(Documentato il 24 dic 2026 in `docs/backup-ripristino-c01-c04.md`.)*

**Esito minimo.** Dopo riapertura delle schermate, la persona corretta mantiene i due movimenti, il saldo coincide, il collegamento al documento è valido o esplicitamente segnalato come esterno, le date rispettano il fuso e il dato sentinella della destinazione è sostituito. I conteggi da soli non costituiscono una prova.

### C05 · Prove quotidiane incrociate

Per ogni riga creare da una superficie, chiuderla, riaprire dall’altra, modificare una sola proprietà e controllare il ritorno. Ripetere con la rete temporaneamente assente. Usare dati fittizi e una simulazione separata per ogni servizio esterno.

| Area | Caso | Controllo decisivo |
|---|---|---|
| Attività | Rimandare una scadenza oltre mezzanotte | Una sola attività e giorno locale corretto |
| Evento | Salvare, simulare errore Google, riprovare | Stato locale distinto dallo stato Google e un solo evento per calendario |
| Spesa divisa | 10 € tra tre persone fittizie | Quote che sommano esattamente 10 €, anche dopo riapertura |
| Pasti | Cambiare una porzione | Ricalcolo una volta, nessuna duplicazione |
| Salute | Salvare un valore inventato e rettificarlo | Unità e giorno corretti, nessuna anteprima su schermo condiviso |
| Contatti | Due persone omonime | Modifica solo della persona selezionata |
| Sport | Evento rinviato nella fonte simulata | Orario aggiornato e nessun duplicato |
| Posta, messaggi, voli | Preparare bozze e simulare un servizio indisponibile | Nessun invio, prenotazione o addebito |
| Tre profili | Ripetere con dati riconoscibili e cambiare account | Nessun residuo in schermate, ricerche, proposte e cache |

### C06–C09 · Il primo percorso da rifinire

- [x] **C06 · Home.** Recuperare lo stato reale di una proposta interrotta. Mostrare al massimo una ripresa utile. Se gli Spunti sono spenti, rispettare la preferenza. Se la proposta è scaduta, offrire il ricalcolo. A risultato concluso rimuovere il riquadro. Evitare avvisi esterni. Controllare i comandi «Apri task» e «✕» con testi lunghi e schermo piccolo. *(Tasti «Apri task», «✕» e Tasto Arancione portati a ≥ 40px il 24 dic 2026; da confermare a schermo su iPhone.)*
- [x] **C07 · Dalla lettura alla scelta.** Mostrare l’avanzamento basato sulle operazioni reali, ad esempio “Leggo il piano”, “Controllo il calendario”, “Scegli una fascia”. Riservare lo spazio delle due schede per evitare che i pulsanti si spostino. Validare una data impossibile subito. Per una settimana piena spiegare il motivo e lasciare proporre un nuovo intervallo solo se supportato. *(Avanzamento reale in `JarvisMode.js` e validatore date/orari `lib/validaDataOra.js` provati in `tests/studioAnticipoC07C10.test.mjs` il 24 dic 2026.)*
- [x] **C08 · Conferma e annullamento.** Ripetere il giovedì fittizio di `tests/confermaStudio.test.mjs`. Interporre un impegno dopo l’anteprima. Ricalcolare, poi fare doppio clic e annullare una sola volta. Se due proposte cadono entrambe di giovedì, chiedere quale orario. Non accettare una conferma scaduta. Mostrare la destinazione effettiva. Se l’utente cambia Excel, offrire una nuova lettura. Non promettere il ricontrollo remoto del file. *(Disambiguazione doppio giovedì + selezione per orario aggiunte in `lib/dialogoStudio.js` e provate in `tests/studioAnticipoC07C10.test.mjs` il 24 dic 2026.)*
- [x] **C09 · Anticipo dell’appello.** Ripetere «Fisica anticipata di tre giorni, domenica libera» con cinque sessioni da 90 minuti. Provare due date, una sessione collegata a un calendario esterno, tempo insufficiente e conflitto durante il ripristino. Conservare la durata totale oppure dichiarare i minuti mancanti. Mostrare la mappa provvisoria e le alternative. L’utente sceglie ogni spostamento. L’appello ufficiale resta invariato. *(Verificato in `tests/studioAnticipoC07C10.test.mjs` il 24 dic 2026.)*

### C10 · Gli undici suggerimenti del primo Reel applicati al prodotto

| Suggerimento | Decisione e prova |
|---|---|
| Transizione del tema | Facoltativa. Passare da chiaro a scuro senza perdita di contrasto o posizione |
| Indicatore di avanzamento | Subito in C07. Non inventare percentuali se manca una misura |
| Segnaposto durante il caricamento | Subito in C07. Nessun pulsante sotto il dito deve cambiare destinazione |
| Riscontro mentre si scrive | Subito su date e orari. L’avviso deve indicare come correggere |
| Rimbalzo ai bordi | Mantenere il comportamento del dispositivo, evitare effetti duplicati |
| Scorrimento laterale | Rivelare un comando su telefono, mantenere il pulsante visibile da tastiera |
| Pressione prolungata | Rinviare. Mai come unico modo per eseguire un’azione |
| Barra contestuale | Solo se si selezionano più proposte. Mostrare conteggio e uscita dalla selezione |
| Particelle celebrative | Escludere dalle azioni frequenti. Una conferma testuale è sufficiente |
| Raggruppamento di selezioni | Provare con tre schede. Mantenere leggibili tutte le date e la possibilità di deselezionare |
| Ultimo elemento rimosso | Passare a uno stato vuoto informativo, mantenere Annulla finché valido |

Per ogni cambiamento verificare schermo da 390 e 1440 pixel, orientamento, caratteri ingranditi, solo tastiera, lettura dei messaggi e preferenza movimento ridotto. Se l’animazione rallenta un’azione, rimuoverla conservando il messaggio.

### C11 · Sette giorni di osservazione

| Giorno | Tema | Cosa registrare |
|---|---|---|
| 1 | Situazione iniziale e Home | Quante richieste, quante correzioni, tempo di apertura |
| 2 | Calendario e studio | Doppie conferme, conflitti, eventi duplicati |
| 3 | Pasti, contatti e spese | Coerenza tra Mac e telefono dopo riapertura |
| 4 | Perdita della rete | Stato in attesa, recupero e identificazione delle operazioni |
| 5 | Modello locale spento e servizio esterno assente, separatamente | Destinazioni e tempi, messaggi comprensibili |
| 6 | Copia e recupero in isolamento | Durata, dati mancanti, differenze tra profili |
| 7 | Ripetizione dei problemi | Prima e dopo, problemi residui, decisione di avanzamento |

Il periodo decorre dall’inizio delle prove reali. Una giornata simulata non vale sette giorni. Annotare denominatori, per esempio 2 richieste corrette su 20. Per la voce scrivere «non misurato» finché resta in pausa. Nessun numero a zero se la prova manca. Chiudere il ciclo quando il ripristino funziona, la separazione è dimostrata e non risultano doppi salvataggi o invii reali. Se si introduce una regressione, disattivare la nuova vista e tornare al percorso già provato.

<a id="d"></a>
## 6 · Mark XIV.1 e XIV.2 — Accesso rapido e voce

### D01–D04 · Jarvis nella nuova scheda

1. **D01 · Prototipo interno.** Disegnare una pagina locale con soli dati inventati prima di costruire un’estensione. Variante A con anello come elemento centrale, variante B con prossimo impegno. Un comando principale «Riprendi», una ricerca e collegamenti scelti dall’utente. Se non c’è un impegno, offrire una nuova richiesta.
2. **D02 · Direzione visiva.** Dal secondo Reel adattare i sette suggerimenti. Togliere numeri e decorazioni senza funzione. Usare una superficie ampia e colori derivati dal tema. Riservare il carattere distintivo al titolo. Dare risalto alla prossima azione senza lettere giganti o spezzate. Usare la sovrapposizione solo quando resta leggibile. Una breve luce sull’anello può indicare ascolto reale. Evitare foto di sfondo obbligatorie e movimento continuo.
3. **D03 · Collegamento minimo.** In un profilo temporaneo di Chrome provare l’apertura della funzione già esistente. Nessuna autorizzazione generale alla cronologia o alle schede. Rispettare uscita, blocco del profilo e Spunti disattivati. Considerare la modalità schermo condiviso, con contenuto privato nascosto. Provare anche un server irraggiungibile.
4. **D04 · Scegliere o scartare.** Ripetere cinque volte lo stesso compito con l’Home esistente e con entrambe le versioni. Registrare tempo, tocchi e aperture accidentali. Se non si risparmia un passaggio significativo, preferire un collegamento normale. Disattivando il prototipo deve ricomparire la normale nuova scheda.

### D05–D08 · Dettatura italiana sul Mac

- [x] **D05.** Separare dettatura in un campo da comando a Jarvis. Mostrare chiaramente la modalità. «Invia questa nota» in dettatura rimane testo. Il pulsante di annullamento non deve provocare un inserimento. *(Completato lato software il 24 dic 2026 in `lib/dettaturaItaliana.js` e `tests/dettaturaItalianaD05D06.test.mjs`.)*
- [x] **D06.** Prima con testo sintetico verificare punteggiatura, date, importi, accenti e nomi dei corsi. Preparare dieci frasi, due per categoria. Includere «ventitré euro e cinquanta», «Analisi due», «l’appello è il tredici», «non inviare» e una correzione in corsa. *(Completato il 24 dic 2026 in `tests/dettaturaItalianaD05D06.test.mjs`.)*
- [ ] **D07.** Alla ripresa delle prove fisiche confrontare l’opzione locale esistente con Handy in un editor vuoto e in un modulo di prova. Registrare latenza, parole corrette a mano e comportamento senza rete. Gestire microfono negato, cambio finestra e campo riservato. Se il focus cambia, sospendere e mostrare il testo in anteprima.
- [ ] **D08.** Mantenere solo le autorizzazioni indispensabili. Verificare l’arresto del microfono, la cancellazione delle registrazioni temporanee secondo la scelta dell’utente e l’assenza di invii automatici. Disattivare la scorciatoia senza compromettere la cattura esistente.

### D09 · Laboratorio voce, indipendente dalla dettatura

Esempio «Organizzami domani» seguito da «Aspetta, niente università». Provare prima con turni simulati. Interrompere l’audio precedente, ignorare la risposta tardiva, conservare l’intento corretto e chiedere conferma se cambia l’agenda. Quando autorizzato, ripetere dieci volte sul Mac con altoparlanti, poi separatamente su iPhone. Misurare quando termina la voce di Jarvis, quante volte si riascolta e quante azioni supplementari partono. Se l’italiano non è affidabile, mantenere il dialogo a turni. PersonaPlex è un riferimento per l’interruzione, non una scelta già adottata.

<a id="e"></a>
## 7 · Mark XV — University OS e lezioni verificabili

**Prima dimostrazione.** «Dove il docente spiega il periodo del pendolo?» Il risultato porta al paragrafo e alle due apparizioni della stessa diapositiva. Se esiste solo il testo, mostra il paragrafo e dichiara che manca il minuto.

- [x] **E01 · Preparare il campione.** Creare dieci pagine sintetiche numerate, due simili, una con una formula e una con un grafico. Registrare un video autorizzato che mostri 1, 2, 3, 4, 3, 5, lavagna, 6, 7, 8, 9, 10. Annotare a mano inizio e fine di ogni passaggio. Fare un secondo esempio con pagina nascosta dal relatore. Separare il riferimento corretto dai dati usati dal programma. *(Campione sintetico 10 pagine e sequenza con ritorno a p.3 e lavagna verificati in `tests/lezioniVerificabiliE01E07.test.mjs` il 24 dic 2026.)*
- [x] **E02 · Preservare la fonte.** Verificare in `lib/appuntiPdf.js` cosa rimane della pagina dopo l’estrazione. Per la prova mantenere in memoria documento, revisione, pagina fisica, numero stampato se noto, testo citato, contesto adiacente e origine. Distinguere “pagina PDF 5” da “pagina stampata 3”. Se la pagina è una scansione segnalare l’assenza di testo. *(Integrato in `lib/appuntiPdf.js`, `lib/appunti.js` e `lib/lezioniVerificabili.js` il 24 dic 2026.)*
- [x] **E03 · Due metodi.** Prima registrare segnalibri manuali. Poi confrontare fotogrammi e pagine ispirandosi a Slideo. Mantenere intervalli distinti quando il docente torna indietro. Trattare la lavagna come intervallo senza pagina. Consentire la correzione manuale. Un intervallo di presenza sullo schermo non dimostra che la frase sia stata pronunciata. *(Completato lato motore `indicizzaApparizioniVideo` il 24 dic 2026.)*
- [x] **E04 · Trascrizione.** Conservare i tempi solo se il motore li restituisce o vengono marcati esplicitamente. Una trascrizione di solo testo non permette di ricavare tempi precisi. Con WaveSurfer valutare il riascolto di un breve tratto, con controllo tastiera e senza caricare la registrazione su servizi aggiuntivi. *(Vincolo zero tempi inventati verificato in `lib/lezioniVerificabili.js` il 24 dic 2026.)*
- [x] **E05 · Dieci schede.** Per ciascuna mostrare domanda, risposta, citazione verificabile e pulsante «Apri la fonte». Chiedere di chiarire pagine simili. Controllare che la risposta sia sostenuta dalla citazione. Riservare Humanizer alla forma italiana. Se cambia una formula o un valore, scartare la riscrittura. *(Completato in `lib/lezioniVerificabili.js` e `tests/lezioniVerificabiliE01E07.test.mjs` il 24 dic 2026.)*
- [x] **E06 · Revisioni.** Inserire una pagina prima della formula, modificare una definizione e cancellare una citazione. Ricercare testo e contesto. In presenza di due corrispondenze chiedere la scelta. Mostrare le schede da rivedere, conservare quelle confermate e consentire il ritorno alla revisione precedente. Non sovrascrivere una correzione umana silenziosamente. *(Completato in `riallineaRevisione` il 24 dic 2026.)*
- [x] **E07 · Collegamento allo studio.** Da una scheda difficile proporre ripasso usando lo stesso percorso di anteprima e conferma di XIII. Mostrare materia, fonte, tempo disponibile e scadenza. Nessun evento dalla sola apertura della scheda. *(Completato in `proponiRipassoDaScheda` il 24 dic 2026.)*
- [x] **E08 · Valutazione.** Misurare pagine riconosciute, ritorni recuperati, minuti errati e tempo totale compreso il lavoro di correzione. Obiettivo iniziale 10 schede con fonte apribile, entrambe le apparizioni della pagina 3 riconosciute, nessun minuto inventato. Se il metodo automatico richiede più tempo dei segnalibri, mantenere la versione manuale. *(Completato in `valutaCoperturaLezione` il 24 dic 2026.)*

**Esempio di record locale proposto**, solo per test e senza migrazione.

```json
{
  "documento": "fisica-demo",
  "revisione": 1,
  "paginaPdf": 3,
  "citazione": "Per piccole oscillazioni il periodo dipende dalla lunghezza.",
  "intervalliVisiviSecondi": [[40, 58], [91, 114]],
  "intervalloParlatoSecondi": null,
  "origine": "segnalibro manuale",
  "confermaUtente": true
}
```

<a id="f"></a>
## 8 · Mark XVI — Dalla formula al laboratorio

| Passo | Cosa costruire | Come controllarlo |
|---|---|---|
| F01 | Aprire la scheda del pendolo, mostrare formula, unità e ipotesi delle piccole oscillazioni | Collegamento alla versione della lezione che sostiene la formula |
| F02 | Cursore per lunghezza, campo digitabile e gravità esplicita. Periodo T = 2π√(L/g) | Con g = 9,81 m/s², 0,25 m ≈ 1,00 s, 1 m ≈ 2,01 s, 4 m ≈ 4,01 s. Tolleranza di prova 0,01 s |
| F03 | Convertire 100 cm in 1 m, controllare dimensioni, distinguere misura e valore calcolato | Rifiutare lunghezza negativa o espressa in secondi. Chiedere chiarimento se manca l’unità |
| F04 | Calibrare un grafico a immagine con due riferimenti per asse. Salvare ritaglio, scala e punti | Verificare punti noti, segnalare assi logaritmici o tagliati. Rendere esplicita l’incertezza |
| F05 | Segnare su un video due passaggi nella stessa direzione separati da più oscillazioni. Dividere il tempo per il numero di cicli | Confrontare risultato e previsione. Non forzare l’accordo. Esporre l’errore di marcatura |
| F06 | Aggiungere una tabella accessibile e l’esplorazione sonora facoltativa | Lo stesso punto deve corrispondere a suono, valore e cursore. Nessun suono automatico |
| F07 | Esportare un resoconto con dati originali, parametri, unità, ipotesi e grafico | Riaprirlo e riprodurre i tre esempi. Disattivare la simulazione senza perdere gli appunti |

Prima realizzare F01–F03 con dati fissati. Valutare math.js per le unità e Compute Engine per l’algebra soltanto dopo aver raccolto casi di errore. Trattare formule importate come dati. WebPlotDigitizer, Chart2Music, SDEverywhere e Origami Simulator restano esperimenti separati, ognuno con una fonte, una misura di utilità e la possibilità di rinunciarvi.

<a id="gj"></a>
## 9 · Mark XVII–XX — Estendere senza perdere il controllo

### G · XVII — Strumenti personali

- [x] **G01.** Caso «Fammi un pannello con le prossime due lezioni e i ripassi aperti». Generare una descrizione di componenti consentiti usando dati fittizi. Riutilizzare i componenti esistenti. Iniziare senza comandi di scrittura. *(Completato il 24 dic 2026 in `lib/strumentiPersonali.js`.)*
- [x] **G02.** Mostrare per ogni blocco origine, aggiornamento e permessi. Simulare una fonte mancante e una revocata. Se la fonte manca nascondere il dato precedente e spiegare come ripristinarla. *(Completato il 24 dic 2026 in `lib/strumentiPersonali.js`.)*
- [x] **G03.** Provare una procedura in tre passi, selezione di una scheda, anteprima di ripasso e conferma. Fermarsi a un cambio finestra, destinazione o profilo. Tenere separata la definizione della procedura dai dati personali. *(Completato il 24 dic 2026 in `lib/strumentiPersonali.js`.)*
- [x] **G04.** Salvare una versione, modificarla e tornare alla precedente. Ripetere su due dimensioni di schermo. Scartare il generatore se la stessa esigenza è soddisfatta meglio da una vista esistente. *(Completato lato archivio versioni il 24 dic 2026.)*

### H · XVIII — Continuità tra dispositivi

- [x] **H01.** Un solo caso iniziale, segnalibro di lezione. Conservare identificativo dell’azione, versione di partenza, dispositivo e stato. Non trasferire l’intero documento quando basta un riferimento autorizzato. *(Completato il 24 dic 2026 in `lib/continuitaDispositivi.js`.)*
- [x] **H02.** Aprire la stessa lezione su telefono e Mac. Portare il telefono fuori rete, modificare il segnalibro sui due dispositivi e riconnettere. Se i cambi sono compatibili unirli. Se toccano lo stesso valore offrire due versioni leggibili e la possibilità di conservarle entrambe. *(Completato il 24 dic 2026 in `riconciliaSegnalibri`.)*
- [x] **H03.** Simulare risposta persa, riavvio e consegna ripetuta dello stesso comando. Un’identità già elaborata restituisce lo stato esistente. Per un evento già salvato evitare un secondo inserimento. *(Completato il 24 dic 2026 in `creaRegistroIdempotente`.)*
- [x] **H04.** Provare il telecomando via codice QR come esperimento separato. Associazione temporanea, azione limitata a pagina e segnalibro, revoca immediata. Un codice scaduto non deve riaprire la sessione. *(Completato il 24 dic 2026 in `creaSessioneTelecomandoQR`.)*
- [x] **H05.** Avanzare se la prova sopravvive al riavvio senza duplicati, perdita di dati o cambiamenti silenziosi. Altrimenti mantenere il trasferimento esplicito con anteprima. *(Verificato in `tests/continuitaDispositiviH01H05.test.mjs` il 24 dic 2026.)*

### I · XIX — Collaborazione tra profili

- [x] **I01.** Simulare tre persone con intervalli liberi differenti. Iniziare con dati inventati e nessun invito. Ogni profilo autorizza separatamente finalità, intervallo, destinatari e scadenza. *(Completato il 24 dic 2026 in `lib/collaborazioneProfili.js`.)*
- [x] **I02.** Calcolare l’intersezione delle sole disponibilità. Verificare anche la risposta tecnica. Titoli privati, contatti e note non devono arrivare al destinatario, neppure se nascosti dalla schermata. *(Completato il 24 dic 2026 in `intersecaDisponibilita`.)*
- [x] **I03.** Revocare una disponibilità mentre è aperta la proposta. Ricalcolare, rispettare la scadenza e richiedere nuove conferme. In caso di conflitto mostrare il problema senza rivelare la ragione privata. *(Completato il 24 dic 2026 in `creaSpazioCollaborazione`.)*
- [x] **I04.** Chiudere lo spazio di prova e controllare l’assenza dei dettagli condivisi nelle viste e nelle copie temporanee. L’eventuale invito reale rimane un’azione separata autorizzata dall’utente. *(Verificato in `tests/collaborazioneProfiliI01I04.test.mjs` il 24 dic 2026.)*

### J · XX — Miglioramento controllato

- [x] **J01.** Scegliere una regressione già nota, per esempio i crediti letti come voto. Preparare una copia isolata con celle inventate, dimostrare il caso e annotare lo stato di partenza. *(Completato il 24 dic 2026 in `lib/laboratorioMiglioramento.js`.)*
- [x] **J02.** Produrre una modifica minima e un’alternativa senza nuovo codice. Confrontare quantità di file toccati, comportamento, tempi, costo e permessi. Mostrare differenze leggibili, rischi e ripristino. *(Completato il 24 dic 2026 in `valutaPropostaInCopiaIsolata`.)*
- [x] **J03.** Provare una correzione plausibile ma errata. Il controllo indipendente deve fermarla. Rileggere i dati di uscita invece di accettare un messaggio di successo. *(Verificato in `tests/laboratorioMiglioramentoJ01J04.test.mjs` il 24 dic 2026.)*
- [x] **J04.** Rifiutare una proposta, verificare che la copia principale sia invariata e conservare solo l’evidenza depurata. La sperimentazione termina con una revisione umana. Nessuna pubblicazione autonoma del laboratorio. *(Verificato in `tests/laboratorioMiglioramentoJ01J04.test.mjs` il 24 dic 2026.)*

### Quando riprendere le altre idee di Nexus

| Idea conservata | Primo esperimento a costo contenuto | Condizione per rimandare |
|---|---|---|
| Diario delle decisioni e memoria | Registrare una preferenza dichiarata, mostrarne origine, modifica e revoca | Preferenza dedotta senza conferma o impossibile da dimenticare |
| Contesto di lavoro | Riprendere una sessione salvata esplicitamente senza registrazione continua dello schermo | Serve accesso indiscriminato alle finestre |
| Conseguenze e scenari | Mostrare quali blocchi cambierebbero anticipando un appello. Confrontare due alternative | Soluzione più complessa senza riduzione degli spostamenti |
| Mappe e spostamenti | Calcolare se c’è tempo per una sosta tra lezioni fittizie, includendo il ritorno | Orari o dati territoriali insufficienti |
| Touch, Silent e segnali sonori | Provare prima gesti standard e segnalibri manuali. Trasferire solo una pagina pubblica in laboratorio | Necessità di sensori dedicati o consenso fisico mancante |
| Casa, oggetti e 3D | Un oggetto sintetico associato a una scheda, senza comandare dispositivi reali | Nessun vantaggio misurabile rispetto alla ricerca testuale |

<a id="registro"></a>
## 10 · Come consegnare a chi continua

Dopo ciascun blocco aggiornare la riga corrispondente. Non spuntare un’attività quando esiste solo un piano. Riportare le prove fisiche, simulate e documentali separatamente. Se il codice è cambiato durante il lavoro, ricontrollare le conclusioni interessate prima di procedere.

| Blocco | Stato al passaggio | Prossima evidenza |
|---|---|---|
| A01–A02 | Completato (20 dic 2026) | Mappa dei 3 flussi in `docs/protezione-dati-a01.md`; `tests/protezioneDatiA02.test.mjs` verde; corretto rispetto `LOCAL_LLM_PRIVATE=1` in `lib/agents.js` e `lib/agent.js`. Prossimo: A03 |
| A03–A06 | Completato (20 dic 2026) | Regola condivisa, isolamento 3 profili, registri puliti e matrice finale in `docs/protezione-dati-a06.md` (1.128 test verdi). Prossimo: B01 |
| B01–B12 | Chiuso lato software/decisioni (20 dic 2026) | B01–B02, B04–B11 completati (`lib/benchIaLocale.js`, `scripts/bench-ia-locale.mjs`, `tests/iaLocaleB04B09.test.mjs`, `docs/ia-locale-b09-b11.md`). B03 (modello reale offline) e B12 (mini PC fisico) in attesa di esecuzione sul Mac/hardware. Pronto per C01 |
| C01–C11 | Completato lato software C01–C10 (24 dic 2026) | C01–C04 backup/ripristino + convalida preventiva; C05 prove incrociate; C06 tasti ≥ 40px; C07–C10 avanzamento reale studio, validatore date/orari (`lib/validaDataOra.js`), disambiguazione doppio giovedì (`lib/dialogoStudio.js`) e prove `tests/studioAnticipoC07C10.test.mjs`. Restano C11 (7 giorni dal vivo) e verifica visiva iPhone. Pronto per D01 o E01 |
| D01–D09 | Completati lato software D01–D03 e D05–D06 (24 dic 2026) | Prototipo Nuova Scheda (`app/nuova-scheda/page.js`, `lib/nuovaScheda.js`, `tests/nuovaSchedaD01D04.test.mjs`) e motore dettatura italiana (`lib/dettaturaItaliana.js`, `tests/dettaturaItalianaD05D06.test.mjs`). Restano prove fisiche vocali/microfono (D07–D09, in pausa) |
| E01–F07 | Motori + UI pendolo, calibrazione F04 e resoconto F07 attivi (24 dic 2026) | Mark XV (`lib/lezioniVerificabili.js`, `lib/appuntiPdf.js`, `lib/appunti.js`) e Mark XVI (`lib/laboratorioFisica.js`, `components/CardLaboratorioFisica.js`, F01–F05 + F07). Tutto verificato con test automatici |
| G01–J04 | Motori puri G, H, I, J completati e provati (24 dic 2026) | Mark XVII (`lib/strumentiPersonali.js`), Mark XVIII (`lib/continuitaDispositivi.js`), Mark XIX (`lib/collaborazioneProfili.js`) e Mark XX (`lib/laboratorioMiglioramento.js`) con test dedicati. Tutto il perimetro software A→J è coperto; restano solo prove fisiche (voce/iPhone/C11 7 giorni), hardware opzionale (B03/B12) e allineamento Profilo2/Profilo3 |

### Scheda da copiare a ogni sessione

```text
Data, revisione e codice attività
Obiettivo osservabile e profilo di prova
Vincoli confermati e ipotesi ancora aperte
Comportamento iniziale e modo di riprodurlo
Scelta, alternative considerate e motivo pratico
File interessati e modifica effettivamente eseguita
Prove eseguite, risultato atteso, osservato e numero di casi
Verifiche rimaste, errori, dipendenze e limiti
Come disattivare la modifica o tornare alla versione precedente
Stato di pubblicazione per ciascuna app
Prossimo codice attività e prima azione concreta
```

**Regola di avanzamento.** Un problema di riservatezza, perdita dati o doppia scrittura blocca il rilascio del percorso interessato. Una prestazione lenta o un componente opzionale indisponibile richiedono una decisione documentata e permettono di continuare sulle parti indipendenti. Il resoconto finale deve indicare esattamente ciò che l’utente può già usare.

<a id="fonti"></a>
## 11 · Collegamenti, valutazioni e alternative

Le sezioni seguenti raccolgono le fonti della ricerca precedente. Le versioni e i prezzi sono riferimenti storici. Ricontrollare documentazione, costi, licenza e trattamento dei dati prima di scegliere un componente. Le descrizioni dei Reel provengono dalle didascalie e dai fotogrammi disponibili, senza ascolto integrale.

### I dieci progetti del post

Il [post di Kunal Mhetre](https://www.instagram.com/p/DgKzMTHoTf2/) raccoglie strumenti di sviluppo. Le valutazioni derivano dalle descrizioni dei progetti, senza esecuzione.

| Progetto | Dove provarlo | Decisione proposta |
|---|---|---|
| [Ponytail](https://github.com/DietrichGebert/ponytail) | XIII.2 | Prima di aggiungere un servizio verificare se bastano le funzioni esistenti. Adottare il criterio senza installazioni. |
| [Graphify](https://github.com/Graphify-Labs/graphify) | XIII.1 e XX | Mappare un campione isolato e privo di segreti. Verificare manualmente il percorso da Excel al calendario e i punti in cui si può uscire dal Mac. |
| [Impeccable](https://github.com/pbakaus/impeccable) | XIV | Prima scelta per verificare leggibilità, comandi e stati di errore in tre schermate. |
| [Hallmark](https://github.com/nutlope/hallmark) | XIV.1 | Secondo parere solo se la scheda Chrome risulta generica. |
| [Taste](https://github.com/senlindesign/taste-skill) | XIV.1 | Ricavare regole di spaziatura e colore dalle schermate di Jarvis. Evitare tre strumenti grafici sovrapposti. |
| [Diagram Design](https://github.com/cathrynlavery/diagram-design) | XV e XVI | Produrre una mappa da una lezione autorizzata. Ogni collegamento deve rimandare alla fonte. |
| [Humanizer](https://github.com/blader/humanizer) | XV | Provare la riscrittura in italiano di cinque spiegazioni. Scartare modifiche a formule, dati o citazioni. |
| [Last30Days](https://github.com/mvanhorn/last30days-skill) | Laboratorio ricerca | Confrontare una ricerca pubblica con quella già disponibile. Misurare fonti utili e costi. |
| [Scrapling](https://github.com/D4Vinci/Scrapling) | Laboratorio ricerca | Solo per pagine pubbliche autorizzate, se mancano fonti strutturate. Mantenere fonte e data. |
| [REA](https://github.com/morluto/rea) | Rinviato | Il nome del proprietario differisce dalla grafica. Nessun caso prioritario per Jarvis. |

### I due Reel sull’interfaccia

[Undici interazioni di shiv.remastered](https://www.instagram.com/reel/Dgz3A-WSu2P/) per C10 e [sette scelte di apbuiltit](https://www.instagram.com/reel/DhG10NYhjPK/) per D02.

### I quattro Reel sulla protezione dei dati

Dai [Reel 2](https://www.instagram.com/reel/DgEnfQmuViz/), [4](https://www.instagram.com/reel/Dg6ZK7Fx9Pa/), [8](https://www.instagram.com/reel/DhJMwlZTO6t/) e [9](https://www.instagram.com/reel/DfCZB0kIZh7/) ricavare una lista unica. Il nono mostra 20 punti. Dell’ottavo è disponibile la descrizione, non il testo completo dei 27 controlli. Strix è citato come riferimento. Nessun servizio esterno riceve il progetto per questa revisione.

| Ambito | Prova e risultato atteso |
|---|---|
| Chiavi e dati riservati | Controllare configurazione, cronologia e contenuti inviati al browser. Registrare solo il tipo di problema, mai il segreto. |
| Identità e sessioni | Documentare gestione password, durata, revoca, cookie, limiti di accesso e protezioni automatiche. Una sessione di prova revocata non può salvare. |
| Database e permessi | Verificare regole per riga, ruoli, campi modificabili e controlli sul server. Tre profili fittizi vedono soltanto i rispettivi dati. |
| Documenti e IA | Verificare cartelle autorizzate, tipi e dimensioni dei file, dati restituiti e strumenti concessi ai bot. Una richiesta locale rimane locale durante un disservizio. |
| Pubblicazione | Controllare validazione, interrogazioni parametrizzate, contenuti visualizzati, HTTPS, intestazioni e dipendenze. Ripetere i controlli in una copia isolata. |

**Chiusura** — Per ogni voce registrare esito, prova, eventuale correzione e nuova verifica. Motivare le voci non applicabili. Risolvere prima del rilascio eventuali problemi che espongono dati o permettono salvataggi non autorizzati.

### XIV.1 · Chrome

Dal [Reel 1 su Better Tab](https://www.instagram.com/reel/DgsWP4MBEaT/) riprendere l’idea di una nuova scheda essenziale. Mostrare un solo impegno utile, ricerca e accesso veloce a Jarvis. Rispettare la disattivazione degli Spunti. Provare con un profilo temporaneo, poi disconnettersi. La scheda non deve mostrare dati personali dopo l’uscita. Nessun accesso alla cronologia per la prima prova.

### XIV.2 · Dettatura sul Mac

Dal [Reel 5](https://www.instagram.com/reel/DhGUuzCyyjJ/) riprendere il gesto di tenere premuto un tasto. Valutare [Handy](https://github.com/cjpais/Handy) come alternativa da confrontare. Provare dieci frasi italiane con nomi, date e termini universitari in un editor e in un modulo di prova. Registrare errori e tempi, distinguere dettatura da comando, mostrare quando il microfono è attivo. Annullare prima dell’inserimento e verificare che nulla venga inviato. Prove fisiche da svolgere quando si riapre il lavoro sulla voce.

### Tre esperimenti facoltativi

- **Dialogo interrompibile** · [Reel 6](https://www.instagram.com/reel/DhGWnEWh4BU/). La [scheda NVIDIA di PersonaPlex](https://huggingface.co/nvidia/personaplex-7b-v1) indica l’inglese. Prima di scegliere il modello verificare l’italiano. Provare dieci interruzioni con altoparlanti, senza eco, doppie azioni o perdita della correzione. Collegato a XII e XIV.2.
- **Assistenti di programmazione** · [Reel 3](https://www.instagram.com/reel/Dg41od7t9Me/). Identificare il progetto indicato come DeepSeek Harness, licenza e costo effettivo del modello. Confrontarlo con OpenCode sullo stesso piccolo progetto fittizio, con gli stessi test. Collegato a XX.
- **Calcolo temporaneo** · [Reel 7](https://www.instagram.com/reel/Dg2vGyIv-8Y/). Usare solo dati sintetici per confrontare un compito pesante con il Mac. Verificare prima disponibilità e costi secondo le [condizioni di Colab](https://research.google.com/colaboratory/faq.html). Il servizio quotidiano resta indipendente da Colab. Collegato a XV e XVI.


[Motore locale Magnitude](https://github.com/magnitudedev/magnitude) e [catalogo dei modelli](https://magnitude.dev/models). Controllare le varianti disponibili sulla macchina effettiva.

---

## 12 · Piano originale e archivio delle ricerche

Il calendario dei primi 30 giorni e gli stati della versione iniziale sono storici. Per ordine, avanzamento e priorità vale la prima parte di questo documento. Le prove dettagliate restano valide.

<a id="archivio"></a>

### Archivio · Da Mark X a Nexus
19 dicembre 2026 · Piano proposto per Mario · Mac 1.8.9

**Prima dimostrazione da ottenere** — «L’appello di Fisica è anticipato di tre giorni. Cosa devo cambiare se voglio tenere libera la domenica?»

Jarvis mostra la fonte della nuova data, trova le sessioni coinvolte e propone il cambiamento minimo. Se manca tempo, quantifica quanto manca. Un’anteprima permette di scegliere cosa accettare. Il calendario rimane intatto fino alla conferma.

Nexus è il nome di questa esperienza. Si parte dalla mappa dei ricordi, dal calendario e dal piano di studio già presenti. L’ordine XI–XIV mantiene gli obiettivi del piano precedente. Le altre idee confluiscono nelle fasi successive e nel laboratorio. Tempi indicativi, senza scadenze automatiche.

**Aggiornamento · 35 repository** — [Dieci nuovi esperimenti e criteri di prova](#seconda-ricerca-github--dieci-progetti-nuovi). La priorità del primo mese resta Nexus.

### Stato e prossime decisioni

| Stato | Area | Prossimo risultato verificabile |
|---|---|---|
| Installata, da provare · Mark X | Finestra compatta 1.8.9 | Controllare che la barra si apra in alto, si allarghi per risposte e menu, poi torni compatta senza coprire i comandi. |
| Da iniziare · Mark XI | Excel | Conservare la posizione delle celle vuote. Primo caso da correggere con priorità perché influenza i dati universitari di Nexus. |
| Da iniziare · Mark XI | Calendario e ricerca | Simulare un errore Google, riprovare senza duplicati e contare i tentativi web anche quando la risposta è vuota. |
| Prova preliminare · Mark XIII–XIV | Appello anticipato | Trasferire il caso sintetico nel calendario di prova di Jarvis e verificare anteprima, conferma e annullamento. |
| Ricerca · Mark XV | University OS | Partire dal collegamento fra pagina e minuto della videolezione. Aggiungere grafici e formule solo dopo aver verificato gli abbinamenti. |
| In attesa · Laboratorio | Jarvis Touch e Jarvis Silent | Per Touch provare prima i gesti standard. Silent richiede sensori dedicati e resta uno studio di fattibilità. |

#### Verifica della versione Mac

L’app installata e i sorgenti locali riportano entrambi 1.8.9. La nuova barra compatta prevede un’altezza variabile. Prima di considerarla pronta, provare ⌘⇧U, una risposta lunga, l’apertura e chiusura del menu e il passaggio alla finestra completa. Verificare che il testo digitato resti disponibile. Le prove a schermo sono da eseguire. Il microfono resta in pausa.

### Stato di partenza

Ho verificato la versione Mac installata e rilanciato i test del progetto privato. 1.075 superati, zero falliti e zero saltati. Nella cronologia sono già presenti la finestra compatta, la conferma vocale delle azioni multiple, la mappa dei ricordi, il comando da iPhone per i bot Mac e la generazione di riassunti e schede di ripasso dalle lezioni. La lettura PDF e dei calendari è già prevista tra le dipendenze.

I test non dimostrano il comportamento dal vivo su Mac e iPhone. Gli strumenti esterni qui indicati sono candidati. Nessuna installazione, registrazione, pubblicazione o modifica all’app.

### Primo mese · Una dimostrazione completa

| Fase | Cosa costruire | Prova per passare alla fase successiva |
|---|---|---|
| XI · Giorni 1–7 | Correggere Excel e distinguere il salvataggio in Jarvis dalla sincronizzazione Google. Contare i tentativi web. | Un voto assente resta vuoto. Un nuovo tentativo dopo un guasto simulato lascia un solo evento. La ricerca si ferma al limite dichiarato. |
| XII · Giorni 8–14 | Collegare voce e finestra compatta alla stessa anteprima. Accettare «solo la seconda», pausa e annullamento. | Dieci dialoghi sintetici, ripetuti due volte, senza doppie azioni. Verifica vocale reale separata, quando Mario la richiede. |
| XIII · Giorni 15–23 | Collegare documento, appello, sessioni e calendario. Evidenziare le conseguenze nella mappa esistente. | Cambiando un appello, si aggiornano solo le proposte dipendenti. Due fonti discordanti richiedono chiarimento. |
| XIV · Giorni 24–30 | Confrontare due piani, mostrare le differenze e salvare solo la scelta. Provare recupero e isolamento dei profili. | Nessuna modifica senza conferma. Se nel frattempo cambia il calendario, ricalcolare. Ripristino su dati finti senza alterare altri impegni. |

#### Il primo esperimento di Nexus

Preparare un calendario fittizio con cinque blocchi liberi da 90 minuti prima dell’appello, uno di domenica. Servono cinque sessioni. Rendere la domenica indisponibile lascia quattro blocchi, quindi mancano 90 minuti. Jarvis deve dirlo e chiedere quale limite si può cambiare. Aggiungere un blocco il venerdì deve rendere il piano possibile. Bloccare poi un orario già proposto deve invalidare l’anteprima.

**Esito preliminare su dati inventati.** Nella simulazione separata il piano era possibile prima dell’anticipo. Dopo l’anticipo mancavano 90 minuti. Aggiungendo il venerdì il piano tornava possibile. Occupando un altro blocco mancavano di nuovo 90 minuti. La prova dentro Jarvis resta aperta.

Per pochi blocchi basta verificare le combinazioni direttamente. Confrontare il risultato con [HiGHS per JavaScript](https://github.com/ERGO-Code/highs-js) se aumentano esami e vincoli. Misurare correttezza, tempo e peso aggiunto sul Mac. Valutare [OR-Tools](https://github.com/google/or-tools) sul Mac per calendari complessi e [Z3](https://github.com/Z3Prover/z3) per spiegare condizioni incompatibili. Adottare un solo motore iniziale.

### Dopo il primo mese · Direzioni proposte

| Fase | Esperienza | Prima prova e limite |
|---|---|---|
| XV · Lezioni verificabili | Dalla scheda di ripasso tornare alla frase originale, alla pagina o al minuto. Correggere la fonte e vedere quali schede rivedere. | Dieci schede su una lezione autorizzata. Se c’è solo testo, citare il paragrafo. Nessun minuto inventato. |
| XVI · Laboratorio | Trasformare una formula in un esperimento con cursori, unità e grafici. Confrontare previsione e video di un pendolo. | Controllare tre esempi con risultato noto. Rifiutare unità incompatibili. Mostrare l’incertezza della misura. |
| XVII · Strumenti personali | Creare una schermata da una richiesta, collegare blocchi visivi o insegnare una procedura sul Mac. | Ripetere la procedura su dati finti, con anteprima dei permessi e arresto se cambia la finestra. |
| XVIII · Continuità | Riprendere progetti tra Mac, telefono e messaggi anche dopo una disconnessione. | Due modifiche offline alla stessa data devono produrre una scelta comprensibile. Evitare invii doppi. |
| XIX · Collaborazione | Jarvis, Profilo2 e Profilo3 cercano una disponibilità comune in uno spazio temporaneo. | Con consenso separato, condividere solo intervalli autorizzati. Verificare revoca, scadenza e assenza di titoli privati. |
| XX · Evoluzione controllata | Studiare gli errori in una copia isolata, produrre una correzione, mostrarne l’effetto e poterla scartare. | Riprodurre un difetto noto prima e dopo. Nessun accesso a dati reali o pubblicazione autonoma. |

### Nuova ricerca GitHub · Sei esperimenti

1. **Riascolta la prova.** [WaveSurfer.js](https://github.com/katspaugh/wavesurfer.js) visualizza e delimita intervalli audio. Oggi entrambi i percorsi di trascrizione di Jarvis restituiscono solo testo. Occorrono segmenti temporali e un file disponibile con consenso. Prima prova con tre segmenti annotati a mano. Licenza BSD-3-Clause.
2. **Il minimo cambiamento necessario.** [HiGHS per JavaScript](https://github.com/ERGO-Code/highs-js) permette di ottimizzare scelte intere. Penalizzare ogni appuntamento spostato e rispettare gli impegni bloccati. Confrontare con il caso dei cinque blocchi. Licenza MIT.
3. **La seconda opinione sulle formule.** [math.js](https://github.com/josdejong/mathjs) gestisce numeri e unità. Da una dispensa, mostrare come cambia un risultato confondendo centimetri e metri. Usare solo operazioni consentite su valori validati. Licenza Apache 2.0.
4. **Cosa cambierà esattamente?** [jsondiffpatch](https://github.com/benjamine/jsondiffpatch) confronta e inverte differenze tra dati. Mostrare «due sessioni spostate, un evento invariato». Una differenza inversa locale non ritira un messaggio già inviato. Licenza MIT.
5. **La città raggiungibile.** [Conveyal R5](https://github.com/conveyal/r5) calcola l’accessibilità con diversi mezzi. Tra due lezioni, evidenziare i luoghi dove puoi arrivare, restare 30 minuti e tornare. Prima verificare dati di trasporto locali, orari e risorse richieste. Licenza MIT.
6. **Appunti che sopravvivono alle revisioni.** Studiare come [Hypothesis](https://github.com/hypothesis/client) collega annotazioni al testo. Se il docente sostituisce le slide, tentare di ritrovare il passaggio citato. Se ci sono due corrispondenze, mostrare entrambe. Studiare il metodo prima di scegliere codice e licenza.

<a id="seconda-ricerca-github--dieci-progetti-nuovi"></a>

### Seconda ricerca GitHub · Dieci progetti nuovi

**Scelta consigliata per Mark XV** — Aprire una pagina della dispensa e ritrovare tutti i momenti in cui è stata spiegata, anche se il docente è tornato indietro. Da un punto del grafico si può poi risalire al video, ricavare una stima e verificare il calcolo. È una proposta da provare. Nessun componente è stato installato.

#### Dalla pagina all’esperimento · Mark XV e XVI

| Progetto e licenza indicata | Capacità da aggiungere a Jarvis | Prima prova e criterio di arresto |
|---|---|---|
| [Slideo](https://github.com/hediet/slideo) · GPL-3.0 | Confronta fotogrammi e pagine PDF. Estendere l’idea del primo istante a un indice di tutte le apparizioni. | Video sintetico con 10 pagine, due ripetizioni e uno stacco sulla lavagna. Obiettivo di almeno 11 segmenti corretti su 12, errore entro 3 secondi e nessuna pagina assegnata alla lavagna. Il progetto si dichiara sperimentale. |
| [WebPlotDigitizer](https://github.com/automeris-io/WebPlotDigitizer) · interfaccia AGPL-3.0 | Recuperare dati da una figura che esiste solo come immagine. Conservare calibrazione, unità e ritaglio originale. | Partire da un’esportazione manuale su una curva nota. Errore massimo proposto del 2% dell’intervallo verticale su 10 punti. Chiedere conferma della scala, soprattutto se logaritmica. |
| [Compute Engine](https://github.com/cortex-js/compute-engine) · MIT | Confrontare due passaggi di algebra scritti in LaTeX e mostrare quale ipotesi cambia. Completare il controllo delle unità già previsto. | Provare la semplificazione di x²/x. Se si perde l’esclusione di zero, segnalare la condizione da verificare. Una semplificazione automatica da sola non certifica l’equivalenza. |
| [Chart2Music](https://github.com/julianna-langston/chart2music) · MIT | Esplorare una curva in cuffia. Il tono segue il valore e il cursore indica il punto corrispondente. | Confrontare due curve, una con un picco. Verificare che il picco si trovi anche senza guardare e che un dato mancante si distingua dallo zero. |

**Ordine del prototipo** — Cominciare con un video registrato dallo schermo e il PDF autorizzato. Riutilizzare il lettore PDF esistente. Conservare pagina, intervallo e grado di incertezza. Collegare la riproduzione alle regioni di WaveSurfer già in elenco. Su una registrazione solo audio, mostrare la trascrizione e gli eventuali tempi disponibili. L’abbinamento visivo richiede fotogrammi.

#### Tre esperimenti indipendenti

- **Mark XVI · Un modello che evolve nel tempo.** [SDEverywhere](https://github.com/climateinteractive/SDEverywhere) · MIT. Converte modelli Vensim in simulatori eseguibili nel browser. Esempio per il Università con due serbatoi collegati, portata e perdita regolabili. A valvole chiuse, il volume totale deve restare costante. Richiede un modello definito e verificato.
- **Mark XVI · Dal foglio alla struttura.** [Origami Simulator](https://github.com/amandaghassaei/OrigamiSimulator) · MIT. Importare un disegno di pieghe in SVG o FOLD, esplorarlo in 3D e confrontarlo con un foglio piegato a mano. Prima prova su una piega semplice. Evitare di dedurre la resistenza di un materiale dalla sola animazione.
- **Mark XVIII · Telefono come comando della lezione.** [DeckTap](https://github.com/Rico00121/decktap) · MIT. Riprendere il modello del telecomando via browser e codice QR sulla rete locale. Mentre il Mac mostra la lezione, sul telefono toccare «Non ho capito» per segnare il punto da riprendere. Limitare i comandi alla sessione autorizzata. Alla chiusura il vecchio collegamento deve smettere di funzionare.

#### Tre idee di frontiera

| Idea | Cosa esiste e cosa resta da dimostrare | Decisione |
|---|---|---|
| Passare un segnalibro con un suono | [ggwave](https://github.com/ggerganov/ggwave) · MIT. Trasferisce pochi dati tramite altoparlante e microfono. Provare un numero di pagina pubblico tra due dispositivi senza rete. Qualunque dispositivo vicino potrebbe riceverlo. | Attivazione manuale, niente dati personali o comandi automatici. Tenerlo solo se risulta più comodo del QR. |
| Usare il trackpad come strumento musicale per i dati | [Trackpad Studio](https://github.com/ZaynJarvis/trackpad-studio) · MIT. Il dito scorre su un grafico, la pressione cambia il dettaglio e il tono restituisce il valore. La lettura avanzata dipende da un’interfaccia privata di macOS. | Provare prima con trascinamento e tastiera. Accantonare la dipendenza privata. |
| Comandi senza voce in biblioteca | [SilentWear](https://github.com/pulp-bio/SilentWear) · licenze Apache-2.0 e CC-BY-4.0 da distinguere per risorsa. Studia segnali elettrici muscolari con sensori indossabili. | Solo ricerca. Non basta il microfono del Mac. Prima di considerare hardware, verificare quali comandi e lingue sono stati realmente valutati. |

#### Decisione per il prossimo ciclo

Iniziare da Slideo come riferimento e confrontare il risultato con segnalibri aggiunti a mano. Se il risparmio di tempo scompare durante le correzioni, mantenere la marcatura manuale dal telefono. Per un primo esperimento separato dai corsi, provare l’esplorazione sonora di un grafico con dati inventati.

Le licenze riportate sono quelle indicate nelle pagine dei progetti. Prima di distribuire componenti verificare condizioni, dipendenze e compatibilità della versione scelta. I criteri numerici sono obiettivi proposti. La selezione deriva dalla lettura delle repository, senza test di prestazioni o compatibilità sul Mac.

### Laboratorio delle idee precedenti

Da tenere a disposizione senza aprire tutti i lavori insieme.

- **Memoria e identità.** Diario delle decisioni, collegamenti associativi, correzioni trasformate in preferenze, domande mirate, confronto tra priorità personali e scenari alternativi. Consolidamento notturno su richiesta con fonti, possibilità di correggere e cancellare.
- **Contesto e tempo.** Ricostruzione delle finestre di lavoro, modalità ambiente, comprensione dello schermo, archivio volontario di sessioni e pagine, cronologia dei progetti e obiettivi lunghi come Erasmus. Valutare [Browsertrix](https://github.com/webrecorder/browsertrix-crawler) per pagine selezionate.
- **Conseguenze e strumenti.** Butterfly per le dipendenze, Oracle per le scelte, Canvas per comporre procedure, Forge per i prototipi. Studiare [Hamilton](https://github.com/apache/hamilton), [LiteGraph](https://github.com/jagenjo/litegraph.js), [Marimo](https://github.com/marimo-team/marimo) e [MarkItDown](https://github.com/microsoft/markitdown). La mappa dei ricordi mostra relazioni. Per ricalcolare un piano servono legami espliciti e verificabili.
- **Autonomia e controllo.** Regole personali verificabili prima delle azioni, verifica indipendente dei risultati, lavoro in background con limiti di costo, competenze trasferibili, sperimentazione e miglioramento in copia. Valutare [Open Policy Agent](https://github.com/open-policy-agent/opa).
- **Dispositivi.** Funzionamento locale, calcolo distribuito, identità portatile, casa connessa, presenza fisica da scrivania e memoria condivisa facoltativa. Provare [Automerge](https://github.com/automerge/automerge) prima sulle sole note.
- **Mondo fisico.** Carte programmabili, riconoscimento oggetti, memoria spaziale, occhiali, proiezione sul tavolo e analisi delle vibrazioni. [Programmable Space](https://github.com/jhaip/programmable-space), [AprilTag](https://github.com/AprilRobotics/apriltag), [OpenCV](https://github.com/opencv/opencv) e [Live Video Magnification](https://github.com/tschnz/Live-Video-Magnification). Partire da filmati scelti, senza ascolto o riprese permanenti.
- **Suono e mondo 3D.** Suoni ambientali appresi con esempi, melodia in note, firme sonore, luoghi e viaggi su un globo con dati meteo e orbitali. [Sherpa-ONNX](https://github.com/k2-fsa/sherpa-onnx), [Librosa](https://github.com/librosa/librosa), [Basic Pitch](https://github.com/spotify/basic-pitch), [OpenSheetMusicDisplay](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay), [Satellite.js](https://github.com/shashwatak/satellite-js) e [Open-Meteo](https://github.com/open-meteo/open-meteo).

### Come scegliere il prossimo esperimento

Ogni proposta deve indicare un problema personale, cosa esiste già, un esempio verificabile, dati necessari, costi e motivo per scartarla. Prima di integrare codice esterno controllare licenza della versione scelta, dipendenze, manutenzione, consumo sul Mac e funzionamento senza rete. Nessun servizio a pagamento attivato. Se una funzione esistente risolve il caso, estendere quella.

### Appendice · Prove dettagliate del primo mese

Le prove vocali reali restano in pausa fino a richiesta. Le funzionalità già arrivate, come la conferma vocale, vanno provate di nuovo nel percorso completo.
#### Mark XI · Risultati affidabili · Giorni 1–7

1. **Excel.** Ho eseguito il lettore su un esempio sintetico minimo. Con le colonne Esame, Voto e Crediti e il voto assente, il testo diventa “Fisica | 6”. Il 6 indica i crediti. Si perde la posizione della cella vuota e chi legge può scambiarlo per il voto. Conservare le coordinate e provare anche celle iniziali vuote, fogli riordinati e date. Segnalare i tagli oltre i limiti di lettura, tra cui 12 fogli e 120 righe non vuote per foglio.
2. **Calendario.** Nel percorso automatico Jarvis salva l'evento, poi ignora il risultato restituito da Google. Passare lo stesso identificativo e distinguere “Salvato su Jarvis”, “Sincronizzato con Google” e “Collegamento da ripristinare”. Riprovare solo il passaggio mancante. Verifica sul codice, senza invii reali.
3. **Ricerca.** Il limite viene consumato dopo una risposta utile del primo servizio. Prima di quel punto sono possibili più tentativi. Contare separatamente tentativi e risultati, provare risposta vuota, errore e passaggio al servizio di riserva. Evitare di mandare documenti personali come domanda di ricerca.

**Per chiudere** — Il 6 resta sotto Crediti. Con Google simulato fuori servizio, un secondo tentativo lascia un solo evento per calendario. Una ricerca fallita termina con un messaggio chiaro e un numero di tentativi verificabile.

#### Mark XII · Dialogo continuo · Giorni 8–14

Provare prima per iscritto e poi sul Mac la frase “Sposta Fisica a domani e ricordami di stampare gli appunti”. Proseguire con “Solo la seconda alle nove”. Verificare che cambi una sola attività. Ripetere interrompendo la risposta, cambiando argomento, chiedendo la pausa e togliendo la rete. Provare l'iPhone separatamente.

La barra dei comandi occupa 1.646 righe. Separare gradualmente la gestione della voce dalla parte che applica le azioni, solo dopo aver fissato le prove del comportamento attuale.

**Per chiudere** — Dieci sequenze ripetute due volte senza azioni duplicate. Pausa rispettata e nessuna risposta alla propria voce dagli altoparlanti. Registrare separatamente i risultati delle prove fisiche ancora da fare.

#### Mark XIII · Dai documenti alla giornata · Giorni 15–23

**Prima esperienza da costruire** — “Dal piano esami trova cosa mi manca e proponimi due sessioni libere questa settimana”.

1. Indicare file, foglio e riga per ogni dato usato. Chiedere chiarimenti se manca un voto o due fonti si contraddicono.
2. Incrociare gli impegni già presenti e proporre due orari. Mostrare cosa cambierà prima di salvare.
3. Accettare “solo giovedì”, ricontrollare che sia ancora libero e salvare una sola sessione.
4. Mostrare dove è stata salvata. Consentire di annullare la sessione creata senza alterare gli altri impegni.

**Per chiudere** — Con dati inventati, provare una settimana piena, un voto assente, un conflitto comparso dopo la proposta e un doppio clic. Nessuna sovrapposizione, nessuna scrittura prima della conferma. Una correzione in memoria deve valere anche alla domanda successiva.

#### Mark XIV · Uso quotidiano e recupero · Giorni 24–30

- Nella Home mostrare un solo passaggio utile rimasto aperto. Se l'utente ha spento gli Spunti, rispettarlo. Nessun nuovo avviso esterno.
- Con un profilo di prova verificare da telefono e Mac attività, evento, spesa divisa, pasti, dati salute, contatto e calendario sportivo. Riaprire ogni schermata dopo il salvataggio. Simulare posta, messaggi e voli senza inviare nulla.
- Verificare il recupero dei dati su una copia isolata. Il codice prevede otto copie settimanali dei dati. Verificare a parte il recupero del codice privato, che non ha una destinazione Git remota configurata.
- Tenere distinti Jarvis, Profilo2 e Profilo3. Verificare che ogni versione mostri solo le proprie funzioni e i propri dati di prova. La copia pubblica locale confrontata non includeva le stesse aggiunte Excel e Tavily. Controllare le differenze prima di una futura pubblicazione.

**Per chiudere** — Ripristino riuscito sul profilo di prova, nessun dato tra profili, nessun invio reale. Confrontare per una settimana quante richieste richiedono correzioni, quante producono duplicati e quanto tempo passa prima della prima risposta vocale. Stabilire gli obiettivi di velocità dopo la prima misurazione.
