import { NextResponse, after } from "next/server";
import { pushGoogleCalendarEvent } from "@/lib/googleCalendar";
import { updateState } from "@/lib/store";

// Crea un appuntamento direttamente, senza passare dal modello — usato
// quando la data è già certa (es. conversione di un task in appuntamento
// dalla scheda Task): niente da interpretare, solo da scrivere, come
// /api/debts o /api/finance/manual.
import { trovaDoppio } from "@/lib/appuntamentoDoppio";

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const start = typeof body?.start === "string" ? new Date(body.start) : null;
  const outdoor = body?.outdoor === true;

  if (!title || !start || Number.isNaN(start.getTime())) {
    return NextResponse.json({ error: "servono un titolo e una data valida" }, { status: 400 });
  }

  const appointment = {
    id: crypto.randomUUID(),
    title,
    start: start.toISOString(),
    end: new Date(start.getTime() + 60 * 60 * 1000).toISOString(),
    source: "manuale",
    createdAt: new Date().toISOString(),
    outdoor,
  };

  // (6 dic 2026) già c'è uno con lo stesso titolo e la stessa ora: non se ne crea un secondo (lib/appuntamentoDoppio.js)
  let doppio = null;
  const updated = await updateState((state) => {
    doppio = trovaDoppio(state.appointments, title, appointment.start);
    return doppio ? state : { ...state, appointments: [...(state.appointments || []), appointment] };
  });
  if (doppio) return NextResponse.json({ appointment: doppio, appointments: updated.appointments, giaPresente: true });

  // Anche sul Google Calendar, se collegato col permesso del calendario (dopo la risposta: non fa aspettare nessuno).
  after(() => pushGoogleCalendarEvent({ title, start: appointment.start, end: appointment.end }).catch(() => {}));

  return NextResponse.json({ appointment, appointments: updated.appointments });
}
