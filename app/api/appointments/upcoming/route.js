import { NextResponse } from "next/server";
import { readAppointmentsLight } from "@/lib/store";

// Elenco snello per la Scorciatoia iOS che carica i biglietti (Foglio di
// condivisione → questa lista per scegliere a quale evento appartiene il
// file). Solo gli appuntamenti nostri (tabella scrivibile) — un evento
// iCal in sola lettura non ha un id a cui allegare un documento. Solo
// quelli futuri, altrimenti la lista da scegliere si allunga senza fine.
export async function GET() {
  try {

    const appointments = await readAppointmentsLight();
    const now = Date.now();
    const upcoming = appointments
      .filter((a) => new Date(a.start).getTime() >= now)
      .sort((a, b) => a.start.localeCompare(b.start))
      .slice(0, 25)
      .map((a) => ({ id: a.id, title: a.title, start: a.start }));
    return NextResponse.json({ events: upcoming }, { headers: { "Cache-Control": "no-store" } });

  } catch (error) {
    console.error("GET /api/appointments/upcoming fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
