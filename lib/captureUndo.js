// Toglie dal posto giusto un record appena creato da una cattura. Un solo
// punto per "Annulla" (app/api/capture/undo) e per "Sposta" (app/api/capture/move).
// Solo le destinazioni dove cancellare è sicuro: debiti, memoria e salute
// toccano un saldo o una cronologia e restano fuori.
import { after } from "next/server";
import { updateState, applyNetWorthDelta, readAppointmentsLight, deleteTaskById, deleteAppointmentById, readDailyLog, updateDailyLog } from "@/lib/store";
import { getTodayKey, getDateKey } from "@/lib/date";
import { UNDOABLE_DESTINATIONS } from "@/lib/captureDestinations";
import { deleteAppleCalendarEvent } from "@/lib/appleCalendar";
import { deleteGoogleCalendarEvent } from "@/lib/googleCalendar";

export const UNDOABLE = UNDOABLE_DESTINATIONS;

export async function removeCaptureRecord(destinazione, recordId, { motivo = "spostata" } = {}) {
  if (destinazione === "task" || destinazione === "persone" || destinazione === "obiettivi") {
    await deleteTaskById(recordId);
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
    const oggi = getTodayKey();
    const ieri = getDateKey(new Date(Date.parse(`${oggi}T12:00:00Z`) - 86400000));
    const [logOggi, logIeri] = await Promise.all([readDailyLog(oggi), readDailyLog(ieri)]);
    const targetDay = (logOggi?.meals || []).some((m) => m?.id === recordId)
      ? oggi
      : (logIeri?.meals || []).some((m) => m?.id === recordId)
        ? ieri
        : null;
    if (targetDay) {
      await updateDailyLog(targetDay, (log) => ({
        ...log,
        meals: (log.meals || []).filter((m) => m?.id !== recordId),
      }));
    }
  } else if (destinazione === "calendario") {
    const appointments = await readAppointmentsLight();
    const target = appointments.find((a) => a.id === recordId);
    await deleteAppointmentById(recordId);
    if (target?.appleEventUrl) after(() => deleteAppleCalendarEvent(target.appleEventUrl));
    if (target) after(() => deleteGoogleCalendarEvent(target));
  } else {
    throw new Error("destinazione non annullabile");
  }
}
