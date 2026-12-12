import { NextResponse } from "next/server";
import { getCalendarEvents } from "@/lib/calendar";
import { readAppointmentsLight, readUniversitaCalendario, readCompleanni } from "@/lib/store";
import { APP, haFunzione } from "@/lib/app";
import { getTodayKey } from "@/lib/date";
import { eventiUniversita, senzaLezioniDoppie, eventiCompleanni, senzaCompleanniDoppi } from "@/lib/calendarioUni";

// Lezioni ed esami dell'Università (dic 2026): stessa finestra dei calendari iCal (lib/calendar.js), un mese indietro e due avanti.
function giornoPiu(key, n) {
  return new Date(Date.parse(`${key}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}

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
    const [icalResult, appointments, universita, persone] = await Promise.all([
      getCalendarEvents().catch((error) => {
        console.error("calendario: servizio esterno non raggiungibile, continuo senza:", error);
        return { configured: true, events: [], error: error.message };
      }),
      readAppointmentsLight(),
      // l'Università non deve mai far sparire il resto del calendario
      haFunzione("universita") ? readUniversitaCalendario().catch(() => null) : null,
      // i compleanni del registro persone (idea 39); se la lettura non va, il calendario resta com'è
      readCompleanni().catch(() => []),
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
    const oggi = getTodayKey();
    const uni = universita ? eventiUniversita(universita, { da: giornoPiu(oggi, -30), a: giornoPiu(oggi, 60), oggi }) : [];
    const compleanni = senzaCompleanniDoppi(eventiCompleanni(persone, { da: giornoPiu(oggi, -30), a: giornoPiu(oggi, 60) }), [...icalResult.events, ...ownEvents]);
    const events = [...icalResult.events, ...ownEvents, ...senzaLezioniDoppie(uni, [...icalResult.events, ...ownEvents]), ...compleanni].sort((a, b) => a.start.localeCompare(b.start));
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
