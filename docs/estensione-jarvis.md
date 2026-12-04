# Estensione di Jarvis — mappa, fonti, 20 voci per area

Documento di lavoro (25 nov 2026), collegato dal README. Si aggiorna man mano che le voci vengono costruite: la colonna **Stato**
è la checklist (✅ fatto, ⏳ da fare).

**Filtro applicato prima di scegliere** (preferenze dell'utente già espresse): niente promemoria o notifiche proattive; niente
avatar/voce; niente previsioni sullo studio né "compagno di studio con l'AI"; niente idee proposte e non scelte in passato
(libretto voti, "perché è qui?", cronometro di studio, piano esportato nel calendario, grafici del patrimonio, statistiche delle
abitudini, spese per categoria, storico nutrizione, dispensa, icone, schede allenamento con record, "il mese in una pagina").
Regole di casa: JavaScript, dati solo via `lib/store.js`, nessuna chiamata al modello al caricamento, AI gratuita di default e
Anthropic per soldi/salute/posta.

## 1. Mappa del progetto

| Area | Dove | Cosa c'è già (riassunto) |
|---|---|---|
| A. Università e studio | `ScreenUniversita`, `PianoStudioCard`, `components/pianoStudio/`, `lib/pianoStudio*.js`, `InterrogazioneCard`, `RipassoCard`, `AppuntiCard` | piano a mano o automatico, riassestamento a cascata, prestiti fra materie, giorni liberi, trascinamento (sposta, togli, scambia giorni), fatto a metà, tracce, bozza salvata, annulla salvataggio, esami con argomenti, orario, ripasso FSRS, interrogazione simulata, appunti |
| B. Home e giornata | `ScreenHome`, `HomeRiquadri`, `CardDailyPlanner`, `lib/homeFase.js`, `lib/pianoGiornata.js` | Home per ora del giorno, riquadri, giro del mattino, casa pixel, "La tua giornata" con tratti liberi, Pianifica, studio trascinabile negli orari |
| C. Task | `ScreenCRM`, `lib/taskFrase.js`, `lib/crmHelpers.js` | fasce, temperatura, ricorrenze, orari, progetti, persone, ordine |
| D. Corpo | `ScreenCorpo`, `CardNutrizione`, `CardSalute`, `CardSonno`, `CardAbitudini`, `CardPalestra`, `CardObiettivoPeso`, `CardWatch` | dieta a tre viste, spesa, foto del piatto, farmaci, sonno, peso con obiettivo, abitudini, acqua, palestra, Watch |
| E. Soldi | `ScreenFinanze`, `CardSpese`, `CardBanca`, `CardMercati`, `lib/budget.js`, `lib/subscriptions.js` | spese con categorie che imparano, debiti, banca, abbonamenti, budget, mercati |
| F. Cattura, agenti, Jarvis | `CaptureBar`, `lib/classify*.js`, `lib/agents.js`, `lib/agenti/`, `JarvisMode`, `ScreenAgenti` | cattura in 9 destinazioni, voce, agenti, squadra, esecutore con conferma, registro, Telegram |
| G. Review, memoria, documenti, ricerca | `ScreenReview`, `CardDocumenti`, `lib/memory.js`, `lib/searchAll.js`, `lib/semantica.js` | review settimanale, note, memoria, posta dei documenti, ricerca ovunque e per significato |
| H. Incarichi, biglietti, offerte, viaggi | `ScreenIncarichi`, `CardIncarichi`, `CardCanale`, `CardViaggi`, `lib/ticket*.js`, `lib/offerte*.js` | incarichi in background, biglietti dalla posta, offerte, viaggio completo, ricerche approfondite |
| I. Calendario e persone | `CardCalendario`, `lib/calendar.js`, `lib/appleCalendar.js`, `lib/googleCalendar.js` | calendari iCal/Apple/Google, appuntamenti propri, inviti dalle foto, persone e compleanni |
| J. Impostazioni, sicurezza, offline | `ScreenSettings`, `proxy.js`, `lib/auth.js`, `public/sw.js` | password, sessione scorrevole, CSP con nonce, modalità privata, offline con coda, backup/export |
| K. Infrastruttura e prestazioni | `lib/fetchCache.js`, `lib/giro.js`, `app/api/insieme`, `tests/`, `e2e/` | pacchetto delle letture, letture condivise, Server-Timing, test, e2e, Speed Insights, tre app da un codice |

## 2. Fonti consultate

- Todoist, changelog 2026 (tabella, note → task, descrizioni di progetto, filtri): https://www.todoist.com/help/todoist/product-updates/2026-changelog-HD3jJAtLd
- Anki, opzioni del mazzo e FSRS (retention desiderata, distribuzione del carico): https://docs.ankiweb.net/deck-options.html — https://github.com/open-spaced-repetition/fsrs4anki-helper
- RemNote: https://www.remnote.com/blog/best-anki-alternatives
- YNAB vs Monarch: https://www.ynab.com/blog/ynab-vs-monarch — https://robberger.com/ynab-vs-monarch-money/
- Bearable (correlazioni, farmaci): https://apps.apple.com/app/bearable/id1482581097
- Sunsama, Akiflow, Motion: https://sunsama.com/compare — https://www.morgen.so/blog-posts/sunsama-vs-akiflow — https://dev.to/pickuma/motion-vs-akiflow-vs-sunsama-ai-calendar-planners-compared-in-2026-525h
- Reflect, Obsidian: https://reflect.app/changelog — https://fabric.so/comparison/reflect-vs-obsidian
- Prodotti noti citati come ispirazione senza ricerca dedicata: Things 3, Fantastical, Splitwise, Expensify, Zapier, TripIt, PackPoint, Keepa, Clay/Dex, MyFitnessPal, Cronometer, Happy Scale, Streaks, Strong, Open Food Facts.

## 3. Classificazione — 20 voci per area

Importanza: **A** alta, **M** media, **B** bassa.

### A. Università e studio

| # | Nome | Tipologia | Reparto | Apporto | Importanza | Fonte | Stato |
|---|---|---|---|---|---|---|---|
| A1 | Aggiungi una voce dal calendario (+ su un giorno) | nuova feature | piano | scrivere una voce senza la chat | A — oggi serve la chat | analisi interna | ✅ |
| A2 | Filtro per materia nel calendario | UX | piano | vedere solo la materia che prepari | A — calendario affollato | Todoist (filtri) | ✅ |
| A3 | Avanzamento per materia (fatte / totali) | nuova feature | piano | quanto manca per ogni esame | A — decisione quotidiana | Todoist Insights | ✅ |
| A4 | Incolla un piano scritto (testo → voci, con conferma) | integrazione | piano | il piano a mano in calendario in un colpo | A | Todoist notes → tasks | ✅ |
| A5 | Nota breve su una voce | nuova feature | piano | "pag. 50 difficile" dove serve | M | Todoist commenti | ⏳ |
| A6 | Solo da fare (nascondi le fatte) | UX | piano | calendario leggibile | M | analisi interna | ⏳ |
| A7 | Giorni troppo pieni segnalati | UX | piano | accorgersi del sovraccarico | M | Sunsama | ⏳ |
| A8 | Sposta tutto un giorno a un altro | nuova feature | piano | un gesto invece di N | M | analisi interna | ⏳ |
| A9 | Copia la settimana sulla successiva | automazione | piano | settimana tipo | M | analisi interna | ⏳ |
| A10 | Ctrl+Z / Ctrl+Shift+Z nella bozza | UX | piano | annulla e rifai da tastiera | M | convenzione desktop | ⏳ |
| A11 | Calendario navigabile da tastiera | accessibilità | piano | senza mouse | M | WCAG | ⏳ |
| A12 | Avviso: voce fissata dopo un esame anticipato | logica | piano | niente voci impossibili | M | analisi interna | ⏳ |
| A13 | Cerca nel piano | UX | piano | trovare una voce | M | Todoist | ⏳ |
| A14 | Duplica una voce | nuova feature | piano | ripetere un esercizio | B | analisi interna | ⏳ |
| A15 | Legenda dei colori delle materie | UX | piano | colori chiari | B | analisi interna | ⏳ |
| A16 | Giorni all'esame nella testata della settimana | UX | piano | tempo che resta | B | analisi interna | ⏳ |
| A17 | Stampa della settimana (A4) | nuova feature | piano | il foglio come quello a mano | B | analisi interna | ⏳ |
| A18 | Retention del ripasso regolabile | miglioramento | ripasso | più o meno ripassi | B | Anki FSRS | ⏳ |
| A19 | Limite di carte nuove al giorno | miglioramento | ripasso | niente picchi | B | Anki | ⏳ |
| A20 | Selezione multipla di voci | UX | piano | spostare un blocco | B | analisi interna | ⏳ |

### B. Home e giornata

| # | Nome | Tipologia | Reparto | Apporto | Importanza | Fonte | Stato |
|---|---|---|---|---|---|---|---|
| B1 | Durata dei blocchi di studio scelta | miglioramento | giornata | tratti liberi realistici | A | Sunsama | ⏳ |
| B2 | Tre cose importanti di oggi | nuova feature | giornata | priorità chiare | A | Sunsama highlights | ⏳ |
| B3 | Trascinare i task senza ora nei tratti liberi | UX | giornata | come per lo studio | A | Akiflow | ⏳ |
| B4 | Pianificato vs fatto a fine giornata | nuova feature | giornata | com'è andata | M | Sunsama shutdown | ⏳ |
| B5 | Sposta a domani ciò che resta | automazione | giornata | chiusura pulita | M | Sunsama | ⏳ |
| B6 | Barra comandi ⌘K | UX | Home | azioni rapide | M | Akiflow | ⏳ |
| B7 | Ordine dei riquadri scelto | UX | Home | Home su misura | M | analisi interna | ⏳ |
| B8 | Modalità concentrazione | UX | giornata | meno distrazioni | M | Sunsama focus | ⏳ |
| B9 | Ore piene in percentuale | UX | giornata | carico visibile | M | Sunsama | ⏳ |
| B10 | Eventi di più giorni mostrati bene | miglioramento | giornata | niente eventi spezzati | M | analisi interna | ⏳ |
| B11 | Linea dell'ora che si aggiorna | miglioramento | giornata | adesso giusto | B | analisi interna | ⏳ |
| B12 | Tratti liberi minimi configurabili | miglioramento | giornata | meno righe inutili | B | analisi interna | ⏳ |
| B13 | Doppio tocco su tratto libero = studio | UX | giornata | più veloce | B | analisi interna | ⏳ |
| B14 | Mostra/nascondi abitudini nella giornata | UX | giornata | più pulita | B | analisi interna | ⏳ |
| B15 | Frase del giorno più varia | contenuto | Home | meno ripetizioni | B | analisi interna | ⏳ |
| B16 | Riquadro "domani" la sera | UX | Home | preparare il giorno dopo | B | Sunsama | ⏳ |
| B17 | Vista settimana della giornata | nuova feature | giornata | oltre oggi | B | Akiflow | ⏳ |
| B18 | Colori degli eventi per calendario | UX | giornata | fonte riconoscibile | B | Fantastical | ⏳ |
| B19 | Copia la giornata come testo | nuova feature | giornata | incollarla altrove | B | analisi interna | ⏳ |
| B20 | Meno animazioni con batteria scarica | prestazioni | Home | meno consumo | B | analisi interna | ⏳ |

### C. Task

| # | Nome | Tipologia | Reparto | Apporto | Importanza | Fonte | Stato |
|---|---|---|---|---|---|---|---|
| C1 | Vista a tabella | UX | task | tanti task con colonne | A | Todoist (nov 2026) | ⏳ |
| C2 | Sottotask | nuova feature | task | spezzare un lavoro | A | Todoist | ⏳ |
| C3 | Descrizione di progetto | nuova feature | task | contesto | M | Todoist | ⏳ |
| C4 | Filtri salvati | UX | task | trovare in un tocco | M | Todoist | ⏳ |
| C5 | Duplica un task | nuova feature | task | meno battute | M | Todoist | ⏳ |
| C6 | Azioni in blocco | UX | task | tanti task insieme | M | Todoist | ⏳ |
| C7 | Stima del tempo | nuova feature | task | giornata realistica | M | Sunsama | ⏳ |
| C8 | In attesa di qualcuno | nuova feature | task | risposte da seguire | M | GTD | ⏳ |
| C9 | Archivio dei chiusi con ricerca | UX | task | ritrovare | M | Things 3 | ⏳ |
| C10 | Riordino col dito | UX | task | ordine a mano | M | Things 3 | ⏳ |
| C11 | Date naturali ("entro venerdì") | miglioramento | task | cattura veloce | M | Todoist | ⏳ |
| C12 | Etichette colorate | UX | task | colpo d'occhio | B | Todoist | ⏳ |
| C13 | Foto allegata | nuova feature | task | contesto | B | Todoist | ⏳ |
| C14 | Task privato | sicurezza | task | privacy | B | analisi interna | ⏳ |
| C15 | Contatore per progetto | UX | task | carico | B | Todoist | ⏳ |
| C16 | Ripeti dopo il completamento | miglioramento | task | ricorrenze vere | B | Todoist every! | ⏳ |
| C17 | Task → evento | nuova feature | task | in calendario | B | Akiflow | ⏳ |
| C18 | Scorciatoie da tastiera | UX | task | velocità | B | Todoist | ⏳ |
| C19 | Annulla dopo completamento | UX | task | tocchi sbagliati | B | Todoist | ⏳ |
| C20 | Esporta CSV | integrazione | task | portabilità | B | Todoist | ⏳ |

### D. Corpo

| # | Nome | Tipologia | Reparto | Apporto | Importanza | Fonte | Stato |
|---|---|---|---|---|---|---|---|
| D1 | Correlazioni sonno ↔ umore (su richiesta) | nuova feature | salute | cosa aiuta davvero | A | Bearable | ⏳ |
| D2 | Pasti preferiti con un tocco | UX | nutrizione | registrare veloce | A | MyFitnessPal | ⏳ |
| D3 | Farmaci: "ha aiutato?" | nuova feature | salute | valutare un farmaco | M | Bearable | ⏳ |
| D4 | Copia i pasti di ieri | automazione | nutrizione | giornate uguali | M | MyFitnessPal | ⏳ |
| D5 | Codice a barre (Open Food Facts) | integrazione | nutrizione | valori esatti | M | Open Food Facts | ⏳ |
| D6 | Peso: media di 7 giorni | miglioramento | peso | meno ansia | M | Happy Scale | ⏳ |
| D7 | Esporta per il medico (PDF) | integrazione | salute | condividere | M | Bearable | ⏳ |
| D8 | Sintomi con intensità | nuova feature | salute | diario | M | Bearable | ⏳ |
| D9 | Abitudini in giorni scelti | miglioramento | abitudini | non quotidiane | M | Streaks | ⏳ |
| D10 | Pausa di un'abitudine | miglioramento | abitudini | serie giuste | M | Streaks | ⏳ |
| D11 | Acqua: obiettivo col caldo | miglioramento | abitudini | realistico | B | analisi interna | ⏳ |
| D12 | Note sul pasto | UX | nutrizione | contesto | B | analisi interna | ⏳ |
| D13 | Proteine per pasto | UX | nutrizione | equilibrio | B | Cronometer | ⏳ |
| D14 | Ora di andare a letto dal risveglio | nuova feature | sonno | dormire il giusto | B | Sleep Cycle | ⏳ |
| D15 | Recupero tra le serie | nuova feature | palestra | ordine | B | Strong | ⏳ |
| D16 | Misure del corpo | nuova feature | peso | oltre il peso | B | Happy Scale | ⏳ |
| D17 | Spesa per supermercato | UX | spesa | più veloce | B | AnyList | ⏳ |
| D18 | Ricette da un link | integrazione | nutrizione | pasti nuovi | B | Paprika | ⏳ |
| D19 | Farmaci di oggi in Home (riquadro, non notifica) | UX | salute | non dimenticare | B | analisi interna | ⏳ |
| D20 | Sonno: regolarità degli orari | miglioramento | sonno | abitudine al ritmo | B | Sleep Cycle | ⏳ |

### E. Soldi

| # | Nome | Tipologia | Reparto | Apporto | Importanza | Fonte | Stato |
|---|---|---|---|---|---|---|---|
| E1 | Assegna il mese (ogni euro ha un lavoro) | nuova feature | budget | budget vero | A | YNAB | ⏳ |
| E2 | Spese ricorrenti riconosciute | automazione | spese | abbonamenti scoperti | A | Monarch | ⏳ |
| E3 | Dividi una spesa | nuova feature | spese | debiti tra amici | A | Splitwise | ⏳ |
| E4 | Obiettivi di risparmio con data | nuova feature | risparmio | mettere da parte | M | YNAB | ⏳ |
| E5 | Regole nome → categoria | automazione | spese | meno correzioni | M | Monarch | ⏳ |
| E6 | Ricevute allegate | nuova feature | spese | prova d'acquisto | M | Expensify | ⏳ |
| E7 | Valuta estera al cambio del giorno | miglioramento | spese | viaggi giusti | M | analisi interna | ⏳ |
| E8 | Il mese in una frase | contenuto | Soldi | capire il mese | M | Copilot | ⏳ |
| E9 | Avviso di doppione | logica | spese | niente doppie | M | analisi interna | ⏳ |
| E10 | Cerca tra le spese | UX | spese | ritrovare | M | Monarch | ⏳ |
| E11 | Rimborsi attesi | nuova feature | spese | chi deve rimborsare | M | Expensify | ⏳ |
| E12 | Piano di rientro dei debiti | nuova feature | debiti | estinguere con ordine | B | Undebt.it | ⏳ |
| E13 | Mercati ordinabili | UX | mercati | ordine personale | B | analisi interna | ⏳ |
| E14 | Esporta CSV | integrazione | spese | portabilità | B | YNAB | ⏳ |
| E15 | Etichette libere | UX | spese | raggruppare | B | Monarch | ⏳ |
| E16 | Contanti vs carta | miglioramento | spese | metodi | B | analisi interna | ⏳ |
| E17 | Limite per categoria con barra | UX | budget | stare nei limiti | B | YNAB | ⏳ |
| E18 | Conti condivisi | nuova feature | Soldi | coppia | B | Monarch | ⏳ |
| E19 | Spese future pianificate | nuova feature | budget | prevedere | B | YNAB | ⏳ |
| E20 | Importi nascosti in pubblico | sicurezza | Soldi | privacy | B | Copilot | ⏳ |

### F. Cattura, agenti, Jarvis

| # | Nome | Tipologia | Reparto | Apporto | Importanza | Fonte | Stato |
|---|---|---|---|---|---|---|---|
| F1 | Inbox unica delle catture da confermare | UX | cattura | niente perso | A | Akiflow | ⏳ |
| F2 | Foto di appunti → task | integrazione | cattura | foto → lista | A | Todoist | ⏳ |
| F3 | Più catture in una frase con anteprima | UX | cattura | più cose insieme | M | Todoist | ⏳ |
| F4 | Risposte con fonti cliccabili | UX | agenti | fiducia | M | Perplexity | ⏳ |
| F5 | Domande salvate | UX | agenti | un tocco | M | Raycast | ⏳ |
| F6 | Cronologia delle domande cercabile | UX | agenti | ritrovare | M | ChatGPT | ⏳ |
| F7 | Coda offline per tutte le catture | miglioramento | cattura | mai perdere | M | analisi interna | ⏳ |
| F8 | Correggi la destinazione dopo | UX | cattura | errori | M | analisi interna | ⏳ |
| F9 | Costi degli agenti per settimana | trasparenza | agenti | controllo | M | analisi interna | ⏳ |
| F10 | Domande sul piano di studio all'agente Università | nuova feature | agenti | risposte sul piano | B | analisi interna | ⏳ |
| F11 | Suggerimenti dagli ultimi usi | UX | cattura | meno digitazione | B | analisi interna | ⏳ |
| F12 | Cattura da condivisione | integrazione | cattura | da altre app | B | iOS | ⏳ |
| F13 | Piano di oggi da Telegram | integrazione | Telegram | piano dal bot | B | analisi interna | ⏳ |
| F14 | Ultime risposte in alto nella Modalità Jarvis | UX | Jarvis | continuità | B | analisi interna | ⏳ |
| F15 | Limiti di spesa per agente | sicurezza | agenti | niente sorprese | B | analisi interna | ⏳ |
| F16 | Risposte corte su telefono | UX | agenti | leggibilità | B | analisi interna | ⏳ |
| F17 | Esporta una conversazione | integrazione | agenti | salvarla | B | ChatGPT | ⏳ |
| F18 | Date relative nella cattura | miglioramento | cattura | "tra 3 giorni" | B | Todoist | ⏳ |
| F19 | Ripeti l'ultima cattura | UX | cattura | ripetizioni | B | analisi interna | ⏳ |
| F20 | Test di classificazione a 150 frasi | qualità | cattura | meno errori | B | analisi interna | ⏳ |

### G. Review, memoria, documenti, ricerca

| # | Nome | Tipologia | Reparto | Apporto | Importanza | Fonte | Stato |
|---|---|---|---|---|---|---|---|
| G1 | Nota del giorno | nuova feature | note | diario leggero | A | Reflect | ⏳ |
| G2 | Scadenze dei documenti in una lista | nuova feature | documenti | niente scadenze perse | A | analisi interna | ⏳ |
| G3 | Collegamenti tra note | nuova feature | note | conoscenza collegata | M | Obsidian | ⏳ |
| G4 | Ricerca con filtri | UX | ricerca | precisione | M | Raycast | ⏳ |
| G5 | Memoria modificabile da lista | UX | memoria | controllo | M | ChatGPT | ⏳ |
| G6 | Review vs settimana prima | miglioramento | review | andamento | M | Sunsama | ⏳ |
| G7 | Documenti cercabili per testo | miglioramento | documenti | ritrovare | M | Evernote | ⏳ |
| G8 | Note in Markdown esportabili | integrazione | note | portabilità | M | Obsidian | ⏳ |
| G9 | Tag nelle note | UX | note | raggruppare | B | Mem | ⏳ |
| G10 | Note fissate | UX | note | accesso rapido | B | Apple Notes | ⏳ |
| G11 | Ultime ricerche | UX | ricerca | ripetere | B | analisi interna | ⏳ |
| G12 | Review mensile | nuova feature | review | sguardo lungo | B | analisi interna | ⏳ |
| G13 | Modelli di nota | UX | note | partire veloce | B | Notion | ⏳ |
| G14 | Scadenza → task | automazione | documenti | azione | B | analisi interna | ⏳ |
| G15 | Fonte nella memoria | trasparenza | memoria | da dove viene | B | analisi interna | ⏳ |
| G16 | Note condivisibili | integrazione | note | condividere | B | Notion | ⏳ |
| G17 | Parole cercate evidenziate | UX | ricerca | leggibilità | B | analisi interna | ⏳ |
| G18 | Cestino delle note | sicurezza | note | recuperare | B | Apple Notes | ⏳ |
| G19 | Conteggio parole | UX | note | — | B | analisi interna | ⏳ |
| G20 | Ricerca a voce | UX | ricerca | mani libere | B | analisi interna | ⏳ |

### H. Incarichi, biglietti, offerte, viaggi

| # | Nome | Tipologia | Reparto | Apporto | Importanza | Fonte | Stato |
|---|---|---|---|---|---|---|---|
| H1 | Ultima esecuzione e risultato di ogni incarico | trasparenza | incarichi | fiducia | A | Zapier | ⏳ |
| H2 | Pausa/riprendi un incarico | UX | incarichi | controllo | A | Zapier | ⏳ |
| H3 | Lista da portare per tipo di viaggio | nuova feature | viaggi | valigia completa | M | PackPoint | ⏳ |
| H4 | Documenti del viaggio collegati | integrazione | viaggi | tutto insieme | M | TripIt | ⏳ |
| H5 | Storico prezzi delle offerte | nuova feature | offerte | è un affare? | M | Keepa | ⏳ |
| H6 | Partite con stato del biglietto | UX | biglietti | colpo d'occhio | M | analisi interna | ⏳ |
| H7 | Fuso e valuta della meta | UX | viaggi | meno calcoli | M | TripIt | ⏳ |
| H8 | Esegui ora | UX | incarichi | provare subito | M | Zapier | ⏳ |
| H9 | Spese del viaggio collegate | integrazione | viaggi | budget reale | M | TravelSpend | ⏳ |
| H10 | Soglia di prezzo | miglioramento | offerte | solo affari | M | Keepa | ⏳ |
| H11 | Modelli di incarico | UX | incarichi | più veloce | B | Zapier | ⏳ |
| H12 | Itinerario stampabile | nuova feature | viaggi | in tasca | B | TripIt | ⏳ |
| H13 | Settore e prezzo nello storico biglietti | UX | biglietti | confronti | B | analisi interna | ⏳ |
| H14 | Scadenza dell'offerta | UX | offerte | agire in tempo | B | analisi interna | ⏳ |
| H15 | Limite di costo per incarico | sicurezza | incarichi | niente sorprese | B | analisi interna | ⏳ |
| H16 | Meteo dentro il programma | UX | viaggi | posto giusto | B | analisi interna | ⏳ |
| H17 | Condividi il programma | integrazione | viaggi | compagni di viaggio | B | TripIt | ⏳ |
| H18 | Errori degli incarichi leggibili | trasparenza | incarichi | capire | B | analisi interna | ⏳ |
| H19 | Offerte per negozio | UX | offerte | ordine | B | analisi interna | ⏳ |
| H20 | Checklist prima di partire | nuova feature | viaggi | niente dimenticanze | B | PackPoint | ⏳ |

### I. Calendario e persone

| # | Nome | Tipologia | Reparto | Apporto | Importanza | Fonte | Stato |
|---|---|---|---|---|---|---|---|
| I1 | Ultima volta sentito / da risentire | nuova feature | persone | relazioni curate | A | Dex / Clay | ⏳ |
| I2 | Evento da testo naturale | UX | calendario | eventi veloci | A | Fantastical | ⏳ |
| I3 | Note per incontro | nuova feature | persone | ricordare | M | Clay | ⏳ |
| I4 | Vista settimana | UX | calendario | la settimana | M | Fantastical | ⏳ |
| I5 | Tempo di viaggio verso il luogo | miglioramento | calendario | arrivare in tempo | M | Fantastical | ⏳ |
| I6 | Compleanni della settimana (riquadro) | UX | persone | non dimenticare | M | analisi interna | ⏳ |
| I7 | Modifiche e cancellazioni propagate a Google | integrazione | calendario | niente doppioni | M | analisi interna | ⏳ |
| I8 | Unisci persone doppie | logica | persone | dati puliti | M | Clay | ⏳ |
| I9 | Appuntamenti ricorrenti propri | nuova feature | calendario | appuntamenti fissi | M | Google Calendar | ⏳ |
| I10 | Gruppi di persone | UX | persone | ordine | B | Contacts | ⏳ |
| I11 | Disponibilità da condividere | integrazione | calendario | fissare incontri | B | Calendly | ⏳ |
| I12 | Idee regalo | nuova feature | persone | regali giusti | B | analisi interna | ⏳ |
| I13 | Colori per calendario | UX | calendario | riconoscere | B | Fantastical | ⏳ |
| I14 | Foto profilo | UX | persone | riconoscere | B | Contacts | ⏳ |
| I15 | Eventi tutto il giorno in alto | UX | calendario | ordine | B | analisi interna | ⏳ |
| I16 | Task collegati a una persona | integrazione | persone | contesto | B | Clay | ⏳ |
| I17 | Conflitti segnalati | logica | calendario | niente sovrapposizioni | B | Fantastical | ⏳ |
| I18 | Esporta vCard | integrazione | persone | portabilità | B | Contacts | ⏳ |
| I19 | Fuso dell'evento | miglioramento | calendario | viaggi | B | Fantastical | ⏳ |
| I20 | Persone per città | UX | persone | trovare | B | analisi interna | ⏳ |

### J. Impostazioni, sicurezza, offline

| # | Nome | Tipologia | Reparto | Apporto | Importanza | Fonte | Stato |
|---|---|---|---|---|---|---|---|
| J1 | Esci da tutti i dispositivi | sicurezza | accesso | controllo | A | Google account | ⏳ |
| J2 | Registro degli accessi | sicurezza | accesso | accessi strani visibili | A | GitHub security log | ⏳ |
| J3 | Backup settimanale scaricabile | sicurezza | dati | non perdere niente | M | analisi interna | ⏳ |
| J4 | Codice breve sul telefono | sicurezza | accesso | telefono aperto | M | 1Password | ⏳ |
| J5 | Stato dell'offline | trasparenza | offline | fiducia | M | analisi interna | ⏳ |
| J6 | Impostazioni cercabili | UX | impostazioni | trovare | M | macOS | ⏳ |
| J7 | Esporta tutto (ZIP) | integrazione | dati | portabilità | M | GDPR | ⏳ |
| J8 | Collegamenti attivi elencati | trasparenza | collegamenti | cosa è collegato | M | analisi interna | ⏳ |
| J9 | Tema per orario | UX | aspetto | comfort | B | iOS | ⏳ |
| J10 | Dimensione del testo | accessibilità | aspetto | leggibilità | B | iOS | ⏳ |
| J11 | Elimina i dati di una sezione | sicurezza | dati | controllo | B | GDPR | ⏳ |
| J12 | Svuota la cache da Impostazioni | manutenzione | offline | risolvere problemi | B | analisi interna | ⏳ |
| J13 | Versione dell'app visibile | trasparenza | impostazioni | cosa gira | B | analisi interna | ⏳ |
| J14 | Contrasto alto | accessibilità | aspetto | leggibilità | B | iOS | ⏳ |
| J15 | Prova i collegamenti | manutenzione | collegamenti | cosa non va | B | analisi interna | ⏳ |
| J16 | Durata della sessione scelta | sicurezza | accesso | controllo | B | analisi interna | ⏳ |
| J17 | Modalità ospite in sola lettura | sicurezza | accesso | mostrare senza rischi | B | analisi interna | ⏳ |
| J18 | Ripristina impostazioni predefinite | manutenzione | impostazioni | ripartire | B | analisi interna | ⏳ |
| J19 | Riduci movimento manuale | accessibilità | aspetto | comfort | B | iOS | ⏳ |
| J20 | Lingua delle date | UX | impostazioni | — | B | analisi interna | ⏳ |

### K. Infrastruttura e prestazioni

| # | Nome | Tipologia | Reparto | Apporto | Importanza | Fonte | Stato |
|---|---|---|---|---|---|---|---|
| K1 | Controllo no-undef dentro il progetto (npm run lint) | qualità | codice | l'errore di Profilo3 non torna | A | analisi interna | ⏳ |
| K2 | Pacchetto delle letture anche per Corpo e Soldi | prestazioni | rete | aperture più veloci | A | analisi interna | ⏳ |
| K3 | e2e con accesso in un comando documentato | qualità | test | regressioni prese prima | A | analisi interna | ⏳ |
| K4 | /api/stato (database e servizi) | affidabilità | server | guasti visibili | M | analisi interna | ⏳ |
| K5 | Tetto alla dimensione del codice iniziale nei test | prestazioni | build | il codice non ricresce | M | analisi interna | ⏳ |
| K6 | Log con id della richiesta | affidabilità | server | trovare errori | M | analisi interna | ⏳ |
| K7 | Indici del database verificati | prestazioni | db | domande veloci | M | analisi interna | ⏳ |
| K8 | Cache in memoria per sport e F1 | prestazioni | rete | meno attese | M | analisi interna | ⏳ |
| K9 | Errori del client raccolti in casa | affidabilità | client | cosa si rompe | M | analisi interna | ⏳ |
| K10 | Elenco migrazioni con stato | manutenzione | db | niente dimenticate | M | analisi interna | ⏳ |
| K11 | Script di pubblicazione unico per le tre app | manutenzione | deploy | meno errori | M | analisi interna | ⏳ |
| K12 | Test di render dei componenti principali | qualità | test | rotture visibili prima | B | analisi interna | ⏳ |
| K13 | Icone ottimizzate | prestazioni | asset | meno KB | B | analisi interna | ⏳ |
| K14 | Dati della schermata scaricati al passaggio | prestazioni | rete | schermate istantanee | B | analisi interna | ⏳ |
| K15 | Timeout uniformi sulle rotte | affidabilità | server | niente richieste appese | B | analisi interna | ⏳ |
| K16 | Documentazione delle rotte API | documentazione | server | orientarsi | B | analisi interna | ⏳ |
| K17 | Controllo vulnerabilità delle dipendenze | sicurezza | build | meno rischi | B | analisi interna | ⏳ |
| K18 | CSS duplicati ridotti | refactoring | stile | meno KB | B | analisi interna | ⏳ |
| K19 | Misure di velocità negli e2e | prestazioni | test | regressioni di velocità | B | analisi interna | ⏳ |
| K20 | README aggiornato | documentazione | progetto | orientarsi | B | analisi interna | ⏳ |

## 4. Avanzamento

Ordine: area per area, prima le voci **A**, poi **M**, poi **B**. Ogni blocco: test, controllo variabili non definite, build
delle tre app, commit, pubblicazione. La checklist è la colonna **Stato**; l'ultimo punto raggiunto è scritto qui sotto.

- 25 nov 2026, blocco 1: **A1–A4 fatte** (voce nuova dal calendario, filtro per materia, avanzamento per materia, piano scritto
  incollato). File: `lib/pianoScritto.js`, `lib/pianoAvanzamento.js`, `lib/pianoStudioModifica.js` (operazione "aggiungi"),
  `components/pianoStudio/{NuovaVoce,IncollaPiano,Avanzamento}.js`, `lib/useBozzaPiano.js`, test in `tests/pianoAvanzamento.test.mjs`.
- **Prossimo punto: A5** (nota breve su una voce), poi A6–A13 (importanza M), A14–A20 (B), quindi l'area B.
