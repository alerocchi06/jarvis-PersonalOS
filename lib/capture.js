import { trovaDoppio, trovaDaFoto } from "./appuntamentoDoppio.js";
import { estraiVoloDaCattura } from "@/lib/voli";
import { salvaVoliEAccodaRicerca } from "@/lib/voliRicerca";
import { after } from "next/server";
import { classify, detectCalendarDeleteIntent, detectEmailIntent, extractAmount } from "@/lib/classify";
import { updateState, readAppointmentsLight, applyNetWorthDelta, applyExcludedCardDelta, applyDebtIncrement, readProfile, setAppointmentAppleUrl } from "@/lib/store";
import { getTodayKey } from "@/lib/date";
import { appuntamentiDaTogliere, destinazioneSicura } from "@/lib/catturaRegole";
import { composeEmailDraft } from "@/lib/mailer";
import { syncDebtToPeer, syncAppointmentToPeer, syncTaskToPeer } from "@/lib/link";
import { extractHealthMetrics } from "@/lib/healthCapture";
import { tryAutoBooking } from "@/lib/autobooking";
import { pushAppleCalendarEvent, deleteAppleCalendarEvent } from "@/lib/appleCalendar";
import { pushGoogleCalendarEvent, deleteGoogleCalendarEvent } from "@/lib/googleCalendar";
import { classificaEsitoGoogle } from "@/lib/googleSyncStato";
import { eseguiAutomazioni } from "@/lib/automazioniEsegui";
import { leggiPrestito, testoNota, prestitiDalleNote, prestitoDaChiudere } from "@/lib/prestiti";
import { salvaPromemoriaDaTesto } from "@/lib/promemoriaServer";
import { readNoteDi, addNotaDi, deleteNotaDi } from "@/lib/store";

// La pipeline di cattura vera e propria — estratta qui perché sia la barra
// della dashboard sia il webhook di Telegram (Parte 4, Completo) devono
// fare esattamente la stessa cosa con un testo: classificarlo e scriverlo
// nel posto giusto. Un solo posto dove questa logica vive.

// Mappa l'urgenza del classificatore sulla fascia del CRM. "In ritardo" non
// è mai un valore di ingresso: ci si finisce restando fermi, non ci si nasce.
export function fasciaFromUrgenza(urgenza) {
  if (urgenza === "settimana") return "questa-settimana";
  if (urgenza === "più avanti") return "più-avanti";
  if (urgenza === "idea") return "idea";
  return "oggi";
}

function nextPosition(tasks, fascia) {
  const inFascia = tasks.filter((t) => t.fascia === fascia);
  if (inFascia.length === 0) return 0;
  return Math.min(...inFascia.map((t) => t.position)) - 1;
}

// "Elimina l'appuntamento dal medico del 15" — non crea niente, cerca e
// toglie un appuntamento che c'è già. Restituisce null se il testo non
// era una richiesta di questo tipo, così runCapture prosegue come al
// solito verso classify().
// Chi ha le mie cose (5 dic 2026): "ho prestato il caricatore a Giulia" → nota "prestito"; "Giulia mi ha ridato il caricatore" → la
// nota si cancella. Resta una cattura "memoria" per il resto dell'app (le destinazioni restano nove). null se la frase non è un prestito.
async function tryPrestito(text) {
  const p = leggiPrestito(text);
  if (!p) return null;
  if (p.azione === "presta") {
    await addNotaDi("prestito", testoNota(p));
    const titolo = p.tipo === "dato" ? `${p.cosa} → ${p.chi} (in prestito)` : `${p.cosa} di ${p.chi} (da restituire)`;
    return { destinazione: "memoria", titolo, urgenza: "oggi", via: "regole", prestito: p };
  }
  const aperto = prestitoDaChiudere(prestitiDalleNote(await readNoteDi("prestito")), p);
  if (aperto) await deleteNotaDi("prestito", aperto.id);
  const titolo = aperto ? `${aperto.cosa}: restituito` : `Non trovo ${p.cosa} tra i prestiti di ${p.chi}`;
  return { destinazione: "memoria", titolo, urgenza: "oggi", via: "regole", prestito: { ...p, trovato: Boolean(aperto) } };
}

async function tryDeleteAppointment(text) {
  const intent = await detectCalendarDeleteIntent(text);
  if (!intent) return null;

  const appointments = await readAppointmentsLight();

  // il primo è il prossimo in ordine di tempo (lib/catturaRegole.js)
  const candidates = appuntamentiDaTogliere(appointments, intent);

  if (candidates.length === 0) {
    return { destinazione: "calendario", azione: "elimina", trovato: false, titolo: null, dataOra: null, via: "modello" };
  }

  // Più di un appuntamento distinto corrisponde: meglio chiedere piuttosto
  // che indovinare. In passato si toglieva il più vicino nel tempo, ma
  // "quello del 15" può corrispondere a due appuntamenti veri diversi
  // nello stesso giorno — indovinare ha cancellato un appuntamento reale
  // al posto di un altro. Se invece sono lo stesso appuntamento ripetuto
  // (titolo identico), non c'è ambiguità: si toglie il più vicino nel tempo.
  const distinctTitles = new Set(candidates.map((c) => c.title.trim().toLowerCase()));
  if (distinctTitles.size > 1) {
    return {
      destinazione: "calendario",
      azione: "elimina",
      trovato: false,
      ambiguo: true,
      opzioni: candidates.map((c) => ({ titolo: c.title, dataOra: c.start })),
      titolo: null,
      dataOra: null,
      via: "modello",
    };
  }

  const target = candidates[0];

  await updateState((s) => ({
    ...s,
    appointments: (s.appointments || []).filter((a) => a.id !== target.id),
  }));
  if (target.appleEventUrl) {
    after(() => deleteAppleCalendarEvent(target.appleEventUrl));
  }
  after(() => deleteGoogleCalendarEvent(target));

  return { destinazione: "calendario", azione: "elimina", trovato: true, titolo: target.title, dataOra: target.start, via: "modello" };
}

// "Manda una mail a mario@esempio.com dicendo che..." — non scrive né
// manda niente da sola: prepara solo la bozza (oggetto + corpo), da
// confermare esplicitamente prima che parta davvero (POST /api/email/send).
// Come tryDeleteAppointment, torna null se il testo non era di questo tipo.
async function tryComposeEmail(text) {
  const intent = await detectEmailIntent(text);
  if (!intent) return null;

  const draft = await composeEmailDraft(intent.argomento);
  if (!draft) {
    return { destinazione: "email", azione: "bozza", trovato: false, destinatario: intent.destinatario, via: "modello" };
  }

  return {
    destinazione: "email",
    azione: "bozza",
    trovato: true,
    destinatario: intent.destinatario,
    oggetto: draft.subject,
    corpo: draft.body,
    via: "modello",
  };
}

// Il secondo parametro salta la classificazione e forza la destinazione —
// usato solo da /api/capture/move (Parte "limbo di classificazione": la
// cattura originale è già scritta, l'utente ha scelto lui l'alternativa
// proposta, non serve richiedere di nuovo al modello dove metterla).
// Il testo estratto da una foto non è un ordine di eliminare un evento
// né di preparare una mail.
export async function catturaDaFoto(text) {
  return writeCaptureResult(text, await classify(text), true);
}

export async function runCapture(text, forceDestinazione = null) {
  if (forceDestinazione) {
    const result = {
      destinazione: forceDestinazione,
      titolo: null,
      persona: null,
      urgenza: "oggi",
      importo: extractAmount(text),
      tipoMovimento: null,
      dataOra: null,
      richiedeDocumento: false,
      via: "utente",
    };
    return writeCaptureResult(text, result);
  }

  // un oggetto prestato o restituito (lib/prestiti.js): una regola in codice, prima di tutto il resto (niente modello)
  const prestitoResult = await tryPrestito(text);
  if (prestitoResult) return prestitoResult;

  const deleteResult = await tryDeleteAppointment(text);
  if (deleteResult) return deleteResult;

  const emailResult = await tryComposeEmail(text);
  if (emailResult) return emailResult;

  const prom = await salvaPromemoriaDaTesto(text).catch(() => ({ riconosciuto: false }));
  if (prom?.riconosciuto && prom.ok) {
    return {
      destinazione: "calendario",
      titolo: prom.titolo,
      dataOra: prom.startIso,
      urgenza: "oggi",
      via: "regole",
      recordId: prom.appointment?.id || null,
      promemoria: true,
    };
  }

  const result = await classify(text);
  return writeCaptureResult(text, result);
}

// Un tetto di sicurezza: captures e memoria alimentano per intero il
// contesto di /api/ask (vedi lib/memory.js, buildContext) — un solo testo
// enorme (per un bug altrove, o un input anomalo) basta a far superare il
// limite di token del modello e rompere la memoria per tutte le domande
// future, non solo per quella cattura. Meglio un testo tagliato che una
// funzione intera fuori uso in silenzio.
const MAX_CAPTURE_TEXT_LENGTH = 4000;

function capturableText(text) {
  if (typeof text !== "string" || text.length <= MAX_CAPTURE_TEXT_LENGTH) return text;
  return `${text.slice(0, MAX_CAPTURE_TEXT_LENGTH)}… (troncato)`;
}

async function writeCaptureResult(text, result, daFoto = false) {
  // Una misura di salute riconosciuta nel testo ("peso 72") va sempre in
  // Salute, qualunque cosa abbia detto il classificatore.
  const healthMetrics = extractHealthMetrics(text);
  const { titolo, persona, urgenza, importo, tipoMovimento, escludiPatrimonio, tipoFinanza, dataOra, richiedeDocumento, richiedePrenotazione, origineVolo, destinazioneVolo, viaggioDestinazione, viaggioFine, locale, numeroPersone, sicurezza, alternativa, via } = result;
  // Una spostata a mano resta dove l'ha messa l'utente; le altre solo dove si può davvero scrivere qualcosa.
  const destinazione = healthMetrics ? "salute" : via === "utente" ? result.destinazione : destinazioneSicura(result);
  const now = new Date().toISOString();
  // Troncato prima ancora di diventare il titolo di fallback (task,
  // appuntamento, spesa, pasto...) — un testo enorme in ingresso non deve
  // finire per intero da nessuna parte, non solo in captures/memoria.
  const safeText = capturableText(text);
  const title = titolo || safeText;

  const captureEntry = {
    id: crypto.randomUUID(),
    testo: safeText,
    destinazione,
    urgenza,
    via,
    createdAt: now,
  };

  const memoryEntry = {
    id: crypto.randomUUID(),
    text: safeText,
    source: destinazione,
    createdAt: now,
  };

  let createdTaskId = null;
  // Id del record creato, qualunque sia la destinazione — così chi ha
  // fatto la cattura (dashboard o Telegram) può poi cancellarlo senza
  // dover sapere in quale tabella vive. Per debiti è l'id del movimento,
  // non della persona: cancellarlo deve annullare solo quel movimento e
  // il suo effetto sul saldo, non tutto il conto. Resta null per memoria
  // (non c'è un record a sé da cancellare).
  let recordId = null;
  let appointmentToSync = null;
  let taskFasciaToSync = null;

  await updateState((state) => {
    const next = {
      ...state,
      captures: [...state.captures, captureEntry],
      memory: [...state.memory, memoryEntry],
    };

    if (destinazione === "task" || destinazione === "persone") {
      const fascia = fasciaFromUrgenza(urgenza);
      const task = {
        id: crypto.randomUUID(),
        title,
        note: safeText,
        fascia,
        temperatura: "tiepido",
        persona: persona || null,
        tags: [],
        position: nextPosition(state.tasks, fascia),
        createdAt: now,
        completedAt: null,
      };
      createdTaskId = task.id;
      recordId = task.id;
      next.tasks = [...state.tasks, task];
      taskFasciaToSync = fascia;
    }

    if (destinazione === "obiettivi") {
      const fascia = "questa-settimana";
      const task = {
        id: crypto.randomUUID(),
        title,
        note: safeText,
        fascia,
        periodo: "settimana",
        temperatura: "tiepido",
        persona: persona || null,
        tags: [],
        position: nextPosition(state.tasks, fascia),
        createdAt: now,
        completedAt: null,
      };
      createdTaskId = task.id;
      recordId = task.id;
      next.tasks = [...state.tasks, task];
      taskFasciaToSync = fascia;
    }

    // L'incremento su un debito non passa più da qui (vedi sotto,
    // dopo updateState): l'aggiornamento del saldo deve restare
    // atomico, e questo giro read-modify-write non lo è.

    // Un appuntamento vero, non solo una nota: finisce nella scheda
    // Calendario insieme agli eventi di iCal. Senza data non c'è niente da
    // scrivere qui — classify() a monte non manda "calendario" senza
    // dataOra, ma un doppio controllo qui non costa nulla.
    if (destinazione === "calendario" && dataOra) {
      const start = new Date(dataOra);
      const end = new Date(start.getTime() + 60 * 60 * 1000);
      const appointment = {
        id: crypto.randomUUID(),
        title,
        start: start.toISOString(),
        end: end.toISOString(),
        source: "cattura",
        createdAt: now,
      };
      // (6 dic 2026) se c'è già un appuntamento uguale (stesso titolo e ora) non se ne crea un altro (lib/appuntamentoDoppio.js)
      const doppio = trovaDoppio(state.appointments, title, appointment.start)
        || (daFoto && trovaDaFoto(state.appointments, text, appointment.start));
      recordId = doppio ? doppio.id : appointment.id;
      if (!doppio) next.appointments = [...(state.appointments || []), appointment];
      // Fuori dalla closure (vedi sotto, dopo updateState): syncAppointmentToPeer
      // chiama fuori, non deve girare dentro il giro read-modify-write.
      if (!doppio) appointmentToSync = { id: appointment.id, start: appointment.start, end: appointment.end };
    }

    if (destinazione === "finanze") {
      // Pagata con una carta/conto che non sono i soldi dell'utente (es.
      // "con la carta di mamma") — vedi classify.js. Non diventa una voce
      // nel registro Spese (non è una spesa personale, l'utente non deve
      // vederla lì due volte): applyExcludedCardDelta sposta il saldo
      // della carta stessa nell'istantanea. Se non riesce (nessuna riga
      // "escluso", o più di una — non c'è modo di sapere quale), ricade
      // sul comportamento normale invece di perdere silenziosamente la
      // cattura: meglio una spesa "solo resoconto" in più che sparita.
      // Un'entrata ("ho ricevuto 200 euro", solo dove sono attive: lib/app.js) non è una spesa: non passa dalla carta esclusa.
      const isEntrata = tipoFinanza === "entrata";
      const excludedResult = !isEntrata && escludiPatrimonio && importo != null ? applyExcludedCardDelta(next, importo) : null;
      if (excludedResult) {
        next.finance = excludedResult.finance;
        recordId = null;
      } else {
        const expense = {
          id: crypto.randomUUID(),
          description: title,
          amount: importo,
          createdAt: now,
          source: "cattura",
          affectsNetWorth: !escludiPatrimonio,
          kind: isEntrata ? "entrata" : "uscita",
        };
        recordId = expense.id;
        next.expenses = [...(state.expenses || []), expense];
        // Collegato al Polso finanziario come la stessa spesa fatta a mano
        // dalla scheda Spese — non solo il registro, anche il patrimonio.
        if (importo != null && !escludiPatrimonio) {
          // Un'entrata aumenta il patrimonio invece di assottigliarlo.
          next.finance = applyNetWorthDelta(next, isEntrata ? importo : -importo, isEntrata ? `Entrata: ${title}` : `Spesa: ${title}`, "cattura").finance;
        }
      }
    }

    if (destinazione === "salute" && healthMetrics) {
      const today = getTodayKey();
      const dailyLogs = { ...state.dailyLogs };
      const current = dailyLogs[today] || { habits: {}, meals: [] };
      dailyLogs[today] = {
        ...current,
        health: { ...(current.health || {}), ...healthMetrics, updatedAt: now },
      };
      next.dailyLogs = dailyLogs;
    }

    if (destinazione === "nutrizione") {
      const today = getTodayKey();
      const dailyLogs = { ...state.dailyLogs };
      const current = dailyLogs[today] || { habits: {}, meals: [] };
      const meal = {
        id: crypto.randomUUID(),
        time: now,
        name: title,
        calories: null,
        protein: null,
        carbs: null,
        fat: null,
        estimated: true,
      };
      recordId = meal.id;
      dailyLogs[today] = {
        ...current,
        meals: [...current.meals, meal],
      };
      next.dailyLogs = dailyLogs;
    }

    return next;
  });

  // Le regole "se… allora…" dell'utente (lib/automazioni.js): una spesa appena registrata può farne scattare qualcuna.
  // Un'entrata ("ho ricevuto 200 euro") non è una spesa: non deve far scattare le regole pensate per le uscite.
  if (destinazione === "finanze" && recordId && importo != null && tipoFinanza !== "entrata") await eseguiAutomazioni({ tipo: "spesa", importo, testo: title });
  // Le regole "se registro il peso / il sonno" valgono anche scrivendolo qui, non solo con l'importazione dall'iPhone.
  if (destinazione === "salute" && healthMetrics?.weight != null) await eseguiAutomazioni({ tipo: "peso", valore: healthMetrics.weight });
  if (destinazione === "salute" && healthMetrics?.sleepHours != null) await eseguiAutomazioni({ tipo: "sonno", valore: healthMetrics.sleepHours });
  if (destinazione === "calendario" && recordId && title) await eseguiAutomazioni({ tipo: "appuntamento", testo: title });

  // Un saldo con segno per persona (Parte 5.4 estesa): "credito" significa
  // che quella persona deve dei soldi all'utente, "debito" il contrario.
  // Se manca la persona o l'importo, non c'è niente di sensato da
  // scrivere — resta comunque nelle catture e nella memoria, già scritte
  // sopra. L'incremento vero passa da una funzione atomica in Postgres,
  // fuori dal giro read-modify-write di updateState() — vedi la nota su
  // applyDebtIncrement in lib/store.js per il perché.
  // tipoMovimento deve essere esplicito — un default silenzioso su
  // "credito" quando il modello lo lascia null significherebbe rischiare
  // di registrare un dare/avere nella direzione sbagliata senza nessun
  // segnale che qualcosa non torna. Meglio non scrivere il movimento (la
  // cattura e la memoria restano comunque, sopra) che scriverlo storto.
  if (destinazione === "debiti" && persona && importo != null && tipoMovimento) {
    const delta = tipoMovimento === "debito" ? -importo : importo;
    const { movementId } = await applyDebtIncrement({ persona, delta, testo: text, via: "cattura" });
    recordId = movementId;
    // Se persona è proprio il Jarvis collegato, rispecchia lo stesso
    // movimento sulla sua istanza (vedi lib/link.js) — con after(), non
    // un await diretto: la cattura non deve aspettare la risposta di un
    // Jarvis collegato lento, ma un fetch lasciato andare per conto suo
    // (senza after) rischia di essere interrotto a metà appena la risposta
    // parte, perché su Vercel la funzione può essere congelata subito dopo
    // — dopotutto scoperto qui in produzione. after() tiene viva la
    // funzione fino alla fine del tentativo, senza farne aspettare l'esito
    // a chi ha innescato la cattura.
    after(() => syncDebtToPeer({ persona, delta, testo: text }).catch(() => {}));
  }

  // Stesso principio dei debiti, esteso oltre calendario: se la persona
  // di un appuntamento o di un task/obiettivo è proprio un Jarvis
  // collegato, rispecchia lo stesso record sulla sua istanza — il titolo
  // che lo nomina diventa il titolo che nomina invece me (vedi
  // syncAppointmentToPeer / syncTaskToPeer in lib/link.js). Stesso motivo
  // di sopra per after(): il task non rinomina più nessuno (vedi
  // stripPersonaFromTitle), l'appuntamento sì e per questo legge il
  // profilo prima di rispecchiare.
  if (persona && (appointmentToSync || taskFasciaToSync)) {
    if (taskFasciaToSync) {
      after(() => syncTaskToPeer({ persona, title, fascia: taskFasciaToSync }).catch(() => {}));
    }
    if (appointmentToSync) {
      after(() =>
        readProfile()
          .then((profile) =>
            syncAppointmentToPeer({ persona, title, start: appointmentToSync.start, end: appointmentToSync.end, senderName: profile.name || null })
          )
          .catch(() => {})
      );
    }
  }

  // Un appuntamento vero compare anche sul Calendario di Apple, non solo
  // su Jarvis — after(): la cattura non deve aspettare un giro CalDAV per
  // finire, e senza credenziali configurate (APPLE_ID_EMAIL /
  // APPLE_CALDAV_APP_PASSWORD) questo non fa nulla, in silenzio.
  let googleSync = null;
  if (appointmentToSync) {
    after(() =>
      pushAppleCalendarEvent({ id: appointmentToSync.id, title, start: appointmentToSync.start, end: appointmentToSync.end })
        .then((url) => url && setAppointmentAppleUrl(appointmentToSync.id, url))
        .catch(() => {})
    );
    // Mark XI.2: attendiamo l'esito Google (con tetto 4s per non rallentare la cattura) così
    // il chiamante distingue "Sincronizzato con Google", "Salvato su Jarvis" e "Collegamento da ripristinare".
    googleSync = await Promise.race([
      pushGoogleCalendarEvent({ id: appointmentToSync.id, title, start: appointmentToSync.start, end: appointmentToSync.end })
        .catch(() => classificaEsitoGoogle({ ok: false, motivo: "errore" })),
      new Promise((resolve) => setTimeout(() => resolve(classificaEsitoGoogle({ ok: false, motivo: "errore" })), 4000)),
    ]);
  }

  // Se l'evento catturato (da app, WhatsApp, Telegram o screenshot) è un volo, salva i dettagli
  // dentro Viaggi e avvia la ricerca info/check-in in background senza rallentare la cattura.
  if (destinazione === "calendario" && dataOra) {
    const voloCatturato = estraiVoloDaCattura({ testo: text, titolo: title, dataOra, origineVolo, destinazioneVolo });
    if (voloCatturato) {
      after(() => salvaVoliEAccodaRicerca([voloCatturato]).catch((err) => console.error("cattura volo: salvataggio fallito:", err?.message || err)));
    }
  }

  // Se il locale citato è uno registrato in Impostazioni per la
  // prenotazione automatica, manda su Telegram la richiesta di conferma
  // (sì/no) — mai un tentativo su un locale non registrato. after(): non
  // deve mai far aspettare la cattura, e il tentativo vero e proprio parte
  // solo dopo il sì, non da qui.
  if (destinazione === "calendario" && richiedePrenotazione && locale) {
    after(() => tryAutoBooking({ locale, dataOra, numeroPersone }).catch(() => {}));
  }

  return {
    destinazione,
    titolo: title,
    urgenza,
    via,
    taskId: createdTaskId,
    recordId,
    dataOra,
    richiedeDocumento: destinazione === "calendario" ? Boolean(richiedeDocumento) : false,
    richiedePrenotazione: destinazione === "calendario" ? Boolean(richiedePrenotazione) : false,
    origineVolo: destinazione === "calendario" ? origineVolo || null : null,
    destinazioneVolo: destinazione === "calendario" ? destinazioneVolo || null : null,
    viaggioDestinazione: destinazione === "calendario" ? viaggioDestinazione || null : null,
    viaggioFine: destinazione === "calendario" ? viaggioFine || null : null,
    locale: destinazione === "calendario" ? locale || null : null,
    numeroPersone: destinazione === "calendario" ? numeroPersone || null : null,
    sicurezza: sicurezza || "alta",
    alternativa: alternativa || null,
    googleSync,
  };
}
