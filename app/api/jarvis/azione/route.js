import { NextResponse, after } from "next/server";
import { verifyAction, consumaTokenAzione } from "@/lib/actionToken";
import { runCapture } from "@/lib/capture";
import { UNDOABLE } from "@/lib/captureUndo";
import { enqueueMacCommand, updateState, applyNetWorthDelta, applyDebtIncrement, readDailyLog, updateDailyLog } from "@/lib/store";
import { syncDebtToPeer } from "@/lib/link";
import { eseguiAutomazioni } from "@/lib/automazioniEsegui";
import { validatePiano } from "@/lib/piano";
import { nuovaMissione, aggiungiMissione } from "@/lib/missione";
import { validaModificaGiorno, applicaModificaGiorno } from "@/lib/modificaGiornoStudio";
import { esamiPerMateria } from "@/lib/pianoStudio";
import { potaTracce } from "@/lib/pianoStudioModifica";
import { validaSpostaTask, applicaSpostaTask, validaSpostaGiornoStudio, validaDividiSpesa } from "@/lib/azioniEsecutore";
import { preparaPastiCopiati } from "@/lib/codiceBarre";
import { validaEmailProposta, costruisciRawMime } from "@/lib/gmailInvia";
import { risolviCasella } from "@/lib/caselle";
import { sendGmailMessage, createGmailDraft } from "@/lib/gmail";
import { pushGoogleCalendarEvent, updateGoogleCalendarEvent, deleteGoogleCalendarEvent, patchGooglePrimaryEvent, deleteGooglePrimaryEvent } from "@/lib/googleCalendar";
import { deleteAppleCalendarEvent } from "@/lib/appleCalendar";
import { trovaDoppio } from "@/lib/appuntamentoDoppio";
import { getDateKey, getTodayKey } from "@/lib/date";
import { validateMacCommand, describeMacCommand } from "@/lib/macCommands";
import { POST as completeTask } from "@/app/api/tasks/[id]/complete/route";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Esegue un'azione che un agente ha proposto, SOLO se il gettone firmato è
// valido e non scaduto (lib/actionToken.js). Il tocco su "Conferma" è
// l'unico modo per arrivare qui. Le azioni possibili sono due e fisse:
// registrare una frase (passa dalla stessa cattura di sempre, quindi si può
// annullare come ogni cattura) e completare un task.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const action = await verifyAction(process.env.AUTH_SECRET, body?.token);
  if (!action) return NextResponse.json({ error: "azione scaduta o non valida" }, { status: 400 });
  if (!consumaTokenAzione(body.token, action.exp)) {
    return NextResponse.json({ error: "Questa azione è già stata eseguita." }, { status: 409 });
  }

  try {
    if (action.kind === "registra" && typeof action.args?.frase === "string") {
      const r = await runCapture(action.args.frase);
      // Se quello che è stato scritto si può togliere, lo si dice: lo schermo
      // offre "Annulla" per qualche secondo (stessa rotta della barra di cattura).
      const undo = UNDOABLE.includes(r.destinazione) && typeof r.recordId === "string" ? { destinazione: r.destinazione, recordId: r.recordId } : null;
      return NextResponse.json({ ok: true, esito: `Registrato in ${r.destinazione || "memoria"}${r.titolo ? `: ${r.titolo}` : ""}.`, undo });
    }
    if (action.kind === "piano") {
      // Ricontrollato qui anche se il gettone è firmato; ogni passo passa dalla cattura di sempre.
      const piano = validatePiano(action.args);
      if (!piano) return NextResponse.json({ error: "piano non valido" }, { status: 400 });
      let fatti = 0;
      const passi = [];
      for (const frase of piano.frasi) {
        try { const r = await runCapture(frase); fatti++; passi.push({ frase, taskId: r.destinazione === "task" && typeof r.recordId === "string" ? r.recordId : null }); }
        catch (error) { console.error("piano: passo non registrato:", error?.message || error); }
      }
      // il piano resta come MISSIONE (obiettivo + passi): l'avanzamento si vede guardando i task completati
      const missione = nuovaMissione({ titolo: piano.titolo, passi });
      if (missione) await updateState((st) => ({ ...st, profile: { ...st.profile, university: { ...(st.profile.university || {}), missioni: aggiungiMissione(st.profile.university?.missioni, missione) } } })).catch((e) => console.error("missione non salvata:", e?.message || e));
      return NextResponse.json({ ok: fatti > 0, esito: fatti === piano.frasi.length ? `Piano «${piano.titolo}»: registrati tutti i ${fatti} passi.` : `Piano «${piano.titolo}»: registrati ${fatti} passi su ${piano.frasi.length}.` }, { status: fatti > 0 ? 200 : 500 });
    }
    if (action.kind === "completa_task" && typeof action.args?.id === "string") {
      const res = await completeTask(new Request("http://localhost/"), { params: Promise.resolve({ id: action.args.id }) });
      if (res.status === 404) return NextResponse.json({ error: "Quel task non c'è più." }, { status: 404 });
      if (!res.ok) return NextResponse.json({ error: "non sono riuscito a completarlo" }, { status: 500 });
      return NextResponse.json({ ok: true, esito: "Task completato." });
    }
    if (action.kind === "modifica_giorno_studio") {
      // Ricontrollato qui sul piano di adesso: il gettone è firmato, ma il piano può essere cambiato nel frattempo.
      let esito = null;
      await updateState((st) => {
        const uni = st.profile.university || {};
        const v = validaModificaGiorno(action.args, uni.studyPlan, esamiPerMateria(uni.studyPlan?.materie || [], uni.exams, getTodayKey()));
        if (v.errore) { esito = { errore: v.errore }; return st; }
        esito = { ok: `Studio del ${v.giorno} aggiornato.` };
        return { ...st, profile: { ...st.profile, university: { ...uni, studyPlan: applicaModificaGiorno(uni.studyPlan, v) } } };
      });
      if (esito?.errore) return NextResponse.json({ error: esito.errore }, { status: 400 });
      return NextResponse.json({ ok: true, esito: esito.ok });
    }
    if (action.kind === "mac") {
      // Ricontrollato qui anche se il gettone è firmato: la lista chiusa vale sempre.
      const v = validateMacCommand(action.args);
      if (!v) return NextResponse.json({ error: "comando non consentito" }, { status: 400 });
      await enqueueMacCommand(v);
      return NextResponse.json({ ok: true, esito: `Inviato al Mac: ${describeMacCommand(v).replace("Sul Mac: ", "")}. Lo fa entro pochi secondi, se il Mac è acceso.` });
    }
    if (action.kind === "sposta_task") {
      const oggi = getTodayKey();
      const v = validaSpostaTask({ giorno: action.args?.giorno, ids: action.args?.ids }, oggi);
      if (v.errore) return NextResponse.json({ error: v.errore }, { status: 400 });
      let spostati = 0;
      await updateState((st) => {
        const set = new Set(v.ids);
        spostati = (st.tasks || []).filter((t) => t && !t.completedAt && set.has(t.id)).length;
        if (!spostati) return st;
        return { ...st, tasks: applicaSpostaTask(st.tasks, v.ids, v.giorno, oggi) };
      });
      if (!spostati) return NextResponse.json({ error: "Nessun task aperto da spostare." }, { status: 404 });
      return NextResponse.json({ ok: true, esito: spostati === 1 ? `Task spostato al ${v.giorno}.` : `Spostati ${spostati} task al ${v.giorno}.` });
    }
    if (action.kind === "sposta_giorno_studio") {
      const oggi = getTodayKey();
      let esito = null;
      await updateState((st) => {
        const uni = st.profile.university || {};
        const esami = esamiPerMateria(uni.studyPlan?.materie || [], uni.exams, oggi);
        const v = validaSpostaGiornoStudio(action.args, uni.studyPlan, esami, oggi);
        if (v.errore) { esito = { errore: v.errore }; return st; }
        esito = { ok: `Studio spostato dal ${v.da} al ${v.a}.` };
        return { ...st, profile: { ...st.profile, university: { ...uni, studyPlan: potaTracce(v.plan, oggi) } } };
      });
      if (esito?.errore) return NextResponse.json({ error: esito.errore }, { status: 400 });
      return NextResponse.json({ ok: true, esito: esito.ok });
    }
    if (action.kind === "dividi_spesa") {
      const v = validaDividiSpesa(action.args);
      if (v.errore) return NextResponse.json({ error: v.errore }, { status: 400 });
      const { descrizione, divisione } = v;
      const descSpesa = `${descrizione} (diviso in ${divisione.partecipanti})`;
      if (divisione.miaQuota > 0) {
        const expense = {
          id: crypto.randomUUID(),
          description: descSpesa,
          amount: divisione.miaQuota,
          createdAt: new Date().toISOString(),
          source: "jarvis",
          warrantyUntil: null,
          paymentMethod: null,
          affectsNetWorth: true,
          kind: "uscita",
        };
        await updateState((state) => {
          const next = { ...state, expenses: [...(state.expenses || []), expense] };
          return applyNetWorthDelta(next, -divisione.miaQuota, `Spesa: ${descSpesa}`, "jarvis");
        });
        await eseguiAutomazioni({ tipo: "spesa", importo: divisione.miaQuota, testo: descSpesa });
      }
      for (const q of divisione.quote) {
        await applyDebtIncrement({ persona: q.persona, delta: q.importo, testo: descSpesa, via: "dividi" });
        after(() => syncDebtToPeer({ persona: q.persona, delta: q.importo, testo: descSpesa }).catch(() => {}));
      }
      return NextResponse.json({ ok: true, esito: `Spesa divisa registrata (${descSpesa}).` });
    }
    if (action.kind === "copia_pasti_ieri") {
      const oggi = getTodayKey();
      const ieri = getDateKey(new Date(Date.parse(`${oggi}T12:00:00Z`) - 86400000));
      const logIeri = await readDailyLog(ieri);
      const ieriMeals = Array.isArray(logIeri?.meals) ? logIeri.meals : [];
      if (!ieriMeals.length) return NextResponse.json({ error: "Ieri non ci sono pasti da copiare." }, { status: 404 });
      let copiati = 0;
      await updateDailyLog(oggi, (log) => {
        const attuali = Array.isArray(log.meals) ? log.meals : [];
        const nuovi = preparaPastiCopiati(ieriMeals, attuali);
        copiati = nuovi.length;
        return nuovi.length ? { ...log, meals: [...attuali, ...nuovi] } : log;
      });
      if (!copiati) return NextResponse.json({ ok: true, esito: "I pasti di ieri erano già tutti segnati oggi." });
      return NextResponse.json({ ok: true, esito: `Copiati ${copiati} ${copiati === 1 ? "pasto" : "pasti"} da ieri.` });
    }
    if (action.kind === "invia_email") {
      const v = validaEmailProposta(action.args);
      if (v.errore) return NextResponse.json({ error: v.errore }, { status: 400 });
      const scelta = await risolviCasella({ rispondiA: v.rispondiA, casella: v.casella });
      if (!scelta) return NextResponse.json({ error: "Gmail non è collegato." }, { status: 400 });
      const raw = costruisciRawMime(v);
      try {
        if (v.modo === "bozza") {
          await createGmailDraft({ refreshToken: scelta.refreshToken, raw, threadId: v.threadId });
          return NextResponse.json({ ok: true, esito: `Bozza salvata su Gmail (${scelta.email}) per ${v.a}.` });
        }
        await sendGmailMessage({ refreshToken: scelta.refreshToken, raw, threadId: v.threadId });
        return NextResponse.json({ ok: true, esito: `Email inviata da ${scelta.email} a ${v.a}.` });
      } catch (err) {
        if (err?.permessoMancante || err?.scaduto) {
          return NextResponse.json({ error: "Serve ricollegare Gmail una volta (Impostazioni → Collegamenti → Ricollega) per abilitare l'invio e le bozze." }, { status: 403 });
        }
        throw err;
      }
    }
    if (action.kind === "calendario_evento") {
      const a = action.args || {};
      if (a.azione === "crea" && a.titolo && a.start && a.end) {
        const appointment = {
          id: crypto.randomUUID(),
          title: String(a.titolo).trim().slice(0, 160),
          start: new Date(a.start).toISOString(),
          end: new Date(a.end).toISOString(),
          source: "jarvis",
          createdAt: new Date().toISOString(),
          outdoor: false,
        };
        let doppio = null;
        await updateState((st) => {
          doppio = trovaDoppio(st.appointments, appointment.title, appointment.start);
          return doppio ? st : { ...st, appointments: [...(st.appointments || []), appointment] };
        });
        if (doppio) return NextResponse.json({ ok: true, esito: `C'era già in calendario: ${doppio.title}.` });
        const g = await pushGoogleCalendarEvent({ id: appointment.id, title: appointment.title, start: appointment.start, end: appointment.end });
        return NextResponse.json({ ok: true, esito: g.ok ? `Appuntamento aggiunto su Jarvis e Google Calendar: ${appointment.title}.` : `Appuntamento aggiunto su Jarvis: ${appointment.title}.` });
      }
      if (a.azione === "sposta" && a.start && a.end) {
        if (a.googleId) {
          const g = await patchGooglePrimaryEvent({ googleId: a.googleId, title: a.titolo, start: a.start, end: a.end });
          if (!g.ok) return NextResponse.json({ error: g.motivo === "permesso" ? "Serve ricollegare Google Calendar nelle Impostazioni." : "Non sono riuscito ad aggiornare l'evento su Google Calendar." }, { status: g.motivo === "permesso" ? 403 : 500 });
          return NextResponse.json({ ok: true, esito: `Evento spostato su Google Calendar: ${a.titolo || "appuntamento"}.` });
        }
        let before = null;
        let updated = null;
        await updateState((st) => {
          const list = st.appointments || [];
          const idx = list.findIndex((x) => x.id === a.jarvisId);
          if (idx === -1) return st;
          before = list[idx];
          updated = { ...before, title: a.titolo || before.title, start: new Date(a.start).toISOString(), end: new Date(a.end).toISOString() };
          return { ...st, appointments: list.map((x, i) => (i === idx ? updated : x)) };
        });
        if (!updated) return NextResponse.json({ error: "Quell'appuntamento non c'è più." }, { status: 404 });
        const g = await updateGoogleCalendarEvent({ id: updated.id, title: updated.title, start: updated.start, end: updated.end, oldTitle: before.title, oldStart: before.start });
        return NextResponse.json({ ok: true, esito: g.ok ? `Appuntamento spostato su Jarvis e Google Calendar: ${updated.title}.` : `Appuntamento spostato su Jarvis: ${updated.title}.` });
      }
      if (a.azione === "cancella") {
        if (a.googleId) {
          const g = await deleteGooglePrimaryEvent({ googleId: a.googleId });
          if (!g.ok) return NextResponse.json({ error: g.motivo === "permesso" ? "Serve ricollegare Google Calendar nelle Impostazioni." : "Non sono riuscito a cancellare l'evento su Google Calendar." }, { status: g.motivo === "permesso" ? 403 : 500 });
          return NextResponse.json({ ok: true, esito: `Evento cancellato da Google Calendar: ${a.titolo || "appuntamento"}.` });
        }
        let target = null;
        await updateState((st) => {
          const list = st.appointments || [];
          target = list.find((x) => x.id === a.jarvisId) || null;
          if (!target) return st;
          return { ...st, appointments: list.filter((x) => x.id !== a.jarvisId) };
        });
        if (!target) return NextResponse.json({ error: "Quell'appuntamento non c'è più." }, { status: 404 });
        if (target.appleEventUrl) after(() => deleteAppleCalendarEvent(target.appleEventUrl));
        const g = await deleteGoogleCalendarEvent(target);
        return NextResponse.json({ ok: true, esito: g.ok ? `Appuntamento cancellato da Jarvis e Google Calendar: ${target.title}.` : `Appuntamento cancellato da Jarvis: ${target.title}.` });
      }
      return NextResponse.json({ error: "azione calendario non valida" }, { status: 400 });
    }
    return NextResponse.json({ error: "azione sconosciuta" }, { status: 400 });
  } catch (error) {
    console.error("azione fallita:", error);
    return NextResponse.json({ error: "non sono riuscito a eseguirla" }, { status: 500 });
  }
}
