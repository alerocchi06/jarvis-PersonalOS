import { NextResponse, after } from "next/server";
import { pushGoogleCalendarEvent } from "@/lib/googleCalendar";
import { updateState } from "@/lib/store";
import { correggiOraLocale } from "@/lib/date";

// Crea un appuntamento direttamente, senza passare dal modello — usato
// quando la data è già certa (es. conversione di un task in appuntamento
// dalla scheda Task): niente da interpretare, solo da scrivere, come
// /api/debts o /api/finance/manual.
import { trovaDoppio } from "@/lib/appuntamentoDoppio";
import { eseguiAutomazioni } from "@/lib/automazioniEsegui";

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  // un orario senza fuso ("2026-12-09T21:00:00", dalla foto di un invito) è italiano: il server di Vercel lo leggeva in UTC
  const corretto = typeof body?.start === "string" ? correggiOraLocale(body.start) : null;
  const start = corretto ? new Date(corretto) : null;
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
  after(async () => {
    await pushGoogleCalendarEvent({ id: appointment.id, title, start: appointment.start, end: appointment.end }).catch(() => {});
    await eseguiAutomazioni({ tipo: "appuntamento", testo: title });
  });

  return NextResponse.json({ appointment, appointments: updated.appointments });
}
