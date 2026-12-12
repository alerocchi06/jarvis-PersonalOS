import { NextResponse, after } from "next/server";
import { readAppointmentsLight, updateState } from "@/lib/store";
import { deleteAppleCalendarEvent } from "@/lib/appleCalendar";
import { deleteGoogleCalendarEvent, updateGoogleCalendarEvent } from "@/lib/googleCalendar";
import { correggiOraLocale } from "@/lib/date";

// Modifica titolo o orario di un appuntamento di Jarvis e propaga la modifica su Google Calendar.
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    if (!body) return NextResponse.json({ error: "corpo non valido" }, { status: 400 });

    let before = null;
    let updated = null;
    await updateState((s) => {
      const list = s.appointments || [];
      const idx = list.findIndex((a) => a.id === id);
      if (idx === -1) return s;
      const cur = list[idx];
      before = cur;
      const nextTitle = typeof body.title === "string" && body.title.trim() ? body.title.trim().slice(0, 160) : cur.title;
      let nextStart = cur.start;
      let nextEnd = cur.end;
      if (typeof body.start === "string" && body.start.trim()) {
        const corretto = correggiOraLocale(body.start);
        const startDate = corretto ? new Date(corretto) : null;
        if (!startDate || Number.isNaN(startDate.getTime())) return s;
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
      updated = { ...cur, title: nextTitle, start: nextStart, end: nextEnd, outdoor: nextOutdoor };
      return { ...s, appointments: list.map((a, i) => (i === idx ? updated : a)) };
    });

    if (!before) return NextResponse.json({ error: "appuntamento non trovato" }, { status: 404 });
    if (!updated) return NextResponse.json({ error: "data o ora non valida" }, { status: 400 });

    after(() => updateGoogleCalendarEvent({
      id: updated.id,
      title: updated.title,
      start: updated.start,
      end: updated.end,
      oldTitle: before.title,
      oldStart: before.start,
    }).catch(() => {}));

    return NextResponse.json({ ok: true, appointment: updated });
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

    await updateState((s) => ({
      ...s,
      appointments: (s.appointments || []).filter((a) => a.id !== id),
    }));

    if (target?.appleEventUrl) {
      after(() => deleteAppleCalendarEvent(target.appleEventUrl));
    }
    if (target) after(() => deleteGoogleCalendarEvent(target));
    return NextResponse.json({ ok: true });

  } catch (error) {
    console.error("DELETE /api/appointments/[id] fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
