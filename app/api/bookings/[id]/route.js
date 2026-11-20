import { NextResponse } from "next/server";
import { readPendingBooking, readRestaurants } from "@/lib/store";
import { resolveBooking } from "@/lib/autobooking";

// Il lato in-app del sì/no alla prenotazione automatica (vedi
// lib/autobooking.js) — prima viveva su Telegram, ora è
// components/PendingBookingBanner.js che chiama questa rotta via
// ?booking=ID (dal tocco sulla notifica push).
export async function GET(request, { params }) {
  const { id } = await params;
  const [pending, restaurants] = await Promise.all([readPendingBooking(id), readRestaurants()]);
  if (!pending) return NextResponse.json({ error: "non trovata" }, { status: 404 });
  const restaurant = restaurants.find((r) => r.id === pending.restaurantId) || null;
  return NextResponse.json({
    id: pending.id,
    status: pending.status,
    partySize: pending.partySize,
    dateTime: pending.dateTime,
    expiresAt: pending.expiresAt,
    restaurantName: restaurant?.name || null,
  });
}

// resolveBooking() apre un browser vero (lib/restooBooking.js, via
// executeRestooBooking) e può metterci 30-60+ secondi — oltre il default
// di Vercel, che farebbe fallire la conferma in silenzio proprio nel
// momento in cui l'utente ha detto sì.
export const maxDuration = 300;

export async function POST(request, { params }) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const action = body?.action;
  if (action !== "confirm" && action !== "cancel") {
    return NextResponse.json({ error: "azione non valida" }, { status: 400 });
  }
  const result = await resolveBooking(id, action);
  return NextResponse.json(result);
}
