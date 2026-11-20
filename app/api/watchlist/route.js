import { NextResponse } from "next/server";
import { readTicketWatchlist } from "@/lib/store";
import { normalizeWatchState } from "@/lib/ticketWatch";

// Legge le voci di "Incarichi → tieni d'occhio" insieme all'ultimo
// riassunto che Jarvis ne sa — profile.ticketWatchlist (usato da
// PATCH /api/profile per aggiungere/togliere voci) non porta con sé lo
// stato, che vive a parte (ticket_watchlist_state) per lo stesso motivo
// per cui il token Google non passa da lì: due scritture concorrenti che
// si pestano i piedi sullo stesso giro read-modify-write.
export async function GET() {
  try {

    const { items, state } = await readTicketWatchlist();
    const known = Object.fromEntries(items.map((item) => [item, normalizeWatchState(state[item]).summary || null]));
    return NextResponse.json({ items, summaries: known });

  } catch (error) {
    console.error("GET /api/watchlist fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
