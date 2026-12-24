import { NextResponse, after } from "next/server";
import { deleteAppointmentById, readAppointmentsLight, readAppointmentById, updateAppointmentById } from "@/lib/store";
import { deleteAppleCalendarEvent } from "@/lib/appleCalendar";
import { deleteGoogleCalendarEvent, updateGoogleCalendarEvent } from "@/lib/googleCalendar";
import { correggiOraLocale } from "@/lib/date";
import { calcolaAggiornamentiDipendenti } from "@/lib/promemoriaTemporale";

// Modifica titolo o orario di un appuntamento di Jarvis e propaga la modifica su Google Calendar.
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    if (!body) return NextResponse.json({ error: "corpo non valido" }, { status: 400 });

    const cur = await readAppointmentById(id);
    if (!cur) return NextResponse.json({ error: "appuntamento non trovato" }, { status: 404 });
    const before = cur;

    const nextTitle = typeof body.title === "string" && body.title.trim() ? body.title.trim().slice(0, 160) : cur.title;
    let nextStart = cur.start;
    let nextEnd = cur.end;
    if (typeof body.start === "string" && body.start.trim()) {
      const corretto = correggiOraLocale(body.start);
      const startDate = corretto ? new Date(corretto) : null;
      if (!startDate || Number.isNaN(startDate.getTime())) {
        return NextResponse.json({ error: "data o ora non valida" }, { status: 400 });
      }
      nextStart = startDate.toISOString();
      const prevDur = cur.end && cur.start ? Math.max(15 * 60000, Date.parse(cur.end) - Date.parse(cur.start)) : 60 * 60000;
      nextEnd = new Date(startDate.getTime() + prevDur).toISOString();
    }
    if (typeof body.end === "string" && body.end.trim()) {
      const correttoEnd = correggiOraLocale(body.end);
      const endDate = correttoEnd ? new Date(correttoEnd) : null;
      if (endDate && !Number.isNaN(endDate.getTime()) && endDate.getTime() > Date.parse(nextStart)) {
        nextEnd = endDate.toISOString();
      }
    }
    const nextOutdoor = typeof body.outdoor === "boolean" ? body.outdoor : cur.outdoor;
    const updated = await updateAppointmentById(id, { title: nextTitle, start: nextStart, end: nextEnd, outdoor: nextOutdoor });
    if (!updated) return NextResponse.json({ error: "appuntamento non trovato" }, { status: 404 });

    // Aggiornamento a cascata: se l'orario cambia, sposta automaticamente tutti i promemoria collegati.
    let promemoriaAggiornati = 0;
    if (updated.start !== before.start) {
      const tutti = await readAppointmentsLight().catch(() => []);
      const { daSpostare } = calcolaAggiornamentiDipendenti(tutti, { parentId: id, azione: "sposta", nuovoStartIso: updated.start });
      if (daSpostare.length) {
        await Promise.all(daSpostare.map((p) => updateAppointmentById(p.id, { start: p.start, end: p.end }).catch(() => null)));
        promemoriaAggiornati = daSpostare.length;
      }
    }

    after(() => updateGoogleCalendarEvent({
      id: updated.id,
      title: updated.title,
      start: updated.start,
      end: updated.end,
      oldTitle: before.title,
      oldStart: before.start,
    }).catch(() => {}));

    return NextResponse.json({ ok: true, appointment: updated, promemoriaAggiornati });
  } catch (error) {
    console.error("PATCH /api/appointments/[id] fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}

// Rimuove un appuntamento aggiunto per errore (via cattura o dalla
// dashboard). Se aveva un gemello su Apple Calendar (vedi
// lib/appleCalendar.js) sparisce anche da lì, altrimenti resterebbe
// un evento fantasma che Jarvis non conosce più.
export async function DELETE(request, { params }) {
  try {

    const { id } = await params;
    const appointments = await readAppointmentsLight();
    const target = appointments.find((a) => a.id === id);

    await deleteAppointmentById(id);

    // Aggiornamento a cascata: rimuove anche i promemoria dipendenti dall'evento cancellato.
    const { daCancellare } = calcolaAggiornamentiDipendenti(appointments, { parentId: id, azione: "cancella" });
    if (daCancellare.length) {
      await Promise.all(daCancellare.map((pid) => deleteAppointmentById(pid).catch(() => null)));
    }

    if (target?.appleEventUrl) {
      after(() => deleteAppleCalendarEvent(target.appleEventUrl).catch(() => {}));
    }
    if (target) after(() => deleteGoogleCalendarEvent(target).catch(() => {}));
    return NextResponse.json({ ok: true, promemoriaRimossi: daCancellare.length });

  } catch (error) {
    console.error("DELETE /api/appointments/[id] fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
