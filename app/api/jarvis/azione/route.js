import { NextResponse } from "next/server";
import { verifyAction } from "@/lib/actionToken";
import { runCapture } from "@/lib/capture";
import { UNDOABLE } from "@/lib/captureUndo";
import { enqueueMacCommand } from "@/lib/store";
import { validatePiano } from "@/lib/piano";
import { nuovaMissione, aggiungiMissione } from "@/lib/missione";
import { updateState } from "@/lib/store";
import { validaModificaGiorno, applicaModificaGiorno } from "@/lib/modificaGiornoStudio";
import { esamiPerMateria } from "@/lib/pianoStudio";
import { getTodayKey } from "@/lib/date";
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
    return NextResponse.json({ error: "azione sconosciuta" }, { status: 400 });
  } catch (error) {
    console.error("azione fallita:", error);
    return NextResponse.json({ error: "non sono riuscito a eseguirla" }, { status: 500 });
  }
}
