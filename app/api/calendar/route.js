import { NextResponse } from "next/server";
import { getCalendarEvents } from "@/lib/calendar";
import { readAppointmentsLight } from "@/lib/store";
import { APP } from "@/lib/app";

// La cache vive nel modulo lib/calendar.js (in memoria, cinque minuti).
// Qui diciamo al browser di non conservare niente per conto suo: la cache
// va tenuta in un posto solo, dove la si controlla.
//
// Gli appuntamenti aggiunti tramite cattura (dashboard o Telegram) vivono
// in una tabella propria, scrivibile — i calendari iCal restano di sola
// lettura. Qui si uniscono solo in visualizzazione: la scheda Calendario
// non deve sapere da dove viene ogni evento.
export async function GET() {
  try {
    // getCalendarEvents() dipende da un servizio esterno — se è giù, non
    // deve far sparire anche gli appuntamenti propri (sempre disponibili,
    // nel nostro stesso database): senza il .catch() qui, un Promise.all
    // che fallisce su un solo elemento fa perdere anche l'altro.
    const [icalResult, appointments] = await Promise.all([
      getCalendarEvents().catch((error) => {
        console.error("calendario: servizio esterno non raggiungibile, continuo senza:", error);
        return { configured: true, events: [], error: error.message };
      }),
      readAppointmentsLight(),
    ]);
    const ownEvents = appointments.map((a) => ({
      id: a.id,
      title: a.title,
      start: a.start,
      end: a.end,
      calendar: `${APP.nome}`,
      documentsCount: a.documentsCount,
      outdoor: a.outdoor,
    }));
    const events = [...icalResult.events, ...ownEvents].sort((a, b) => a.start.localeCompare(b.start));
    return NextResponse.json(
      { ...icalResult, events },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return NextResponse.json(
      { configured: true, events: [], error: error.message },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}
