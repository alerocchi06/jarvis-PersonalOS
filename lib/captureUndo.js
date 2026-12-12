// Toglie dal posto giusto un record appena creato da una cattura. Un solo
// punto per "Annulla" (app/api/capture/undo) e per "Sposta" (app/api/capture/move).
// Solo le destinazioni dove cancellare è sicuro: debiti, memoria e salute
// toccano un saldo o una cronologia e restano fuori.
import { after } from "next/server";
import { updateState, applyNetWorthDelta, readAppointmentsLight } from "@/lib/store";
import { getTodayKey } from "@/lib/date";
import { UNDOABLE_DESTINATIONS } from "@/lib/captureDestinations";
import { deleteAppleCalendarEvent } from "@/lib/appleCalendar";
import { deleteGoogleCalendarEvent } from "@/lib/googleCalendar";

export const UNDOABLE = UNDOABLE_DESTINATIONS;

export async function removeCaptureRecord(destinazione, recordId, { motivo = "spostata" } = {}) {
  if (destinazione === "task" || destinazione === "persone" || destinazione === "obiettivi") {
    await updateState((state) => ({ ...state, tasks: state.tasks.filter((t) => t.id !== recordId) }));
  } else if (destinazione === "finanze") {
    await updateState((state) => {
      const expense = (state.expenses || []).find((e) => e.id === recordId);
      let next = { ...state, expenses: (state.expenses || []).filter((e) => e.id !== recordId) };
      // Una spesa "solo resoconto" non ha mai toccato il patrimonio: non va stornata.
      if (expense?.amount != null && expense.affectsNetWorth !== false) {
        // Annullare un'entrata toglie quanto aveva dato (segno opposto a una spesa).
        const entrata = expense.kind === "entrata";
        next = applyNetWorthDelta(next, entrata ? -expense.amount : expense.amount, `${entrata ? "Entrata" : "Spesa"} ${motivo}: ${expense.description}`, "cattura");
      }
      return next;
    });
  } else if (destinazione === "nutrizione") {
    const date = getTodayKey();
    await updateState((state) => {
      const dailyLogs = { ...state.dailyLogs };
      const current = dailyLogs[date] || { habits: {}, meals: [] };
      dailyLogs[date] = { ...current, meals: (current.meals || []).filter((m) => m.id !== recordId) };
      return { ...state, dailyLogs };
    });
  } else if (destinazione === "calendario") {
    const appointments = await readAppointmentsLight();
    const target = appointments.find((a) => a.id === recordId);
    await updateState((state) => ({ ...state, appointments: (state.appointments || []).filter((a) => a.id !== recordId) }));
    if (target?.appleEventUrl) after(() => deleteAppleCalendarEvent(target.appleEventUrl));
    if (target) after(() => deleteGoogleCalendarEvent(target));
  } else {
    throw new Error("destinazione non annullabile");
  }
}
