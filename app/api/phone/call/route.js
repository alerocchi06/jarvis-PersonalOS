import { NextResponse } from "next/server";
import { readRestaurants, readProfile } from "@/lib/store";
import { phoneCallConfigured, startBookingCall } from "@/lib/phoneCall";
import { normalizePhone } from "@/lib/booking";

// GET: la telefonata è configurata? (decide se mostrare il tasto)
export async function GET() {
  return NextResponse.json({ enabled: phoneCallConfigured() });
}

// POST: fa partire la chiamata. Il numero NON arriva dal browser: si legge
// dal ristorante registrato, così nessuno può far chiamare un numero qualsiasi.
export async function POST(request) {
  if (!phoneCallConfigured()) {
    return NextResponse.json({ error: "le telefonate non sono ancora configurate" }, { status: 503 });
  }
  const body = await request.json().catch(() => null);
  const partySize = Number(body?.partySize) || 2;
  const dateTime = typeof body?.dateTime === "string" ? body.dateTime : "";
  if (body?.confirm !== true) return NextResponse.json({ error: "serve la conferma" }, { status: 400 });
  if (!dateTime || Number.isNaN(new Date(dateTime).getTime())) {
    return NextResponse.json({ error: "serve data e ora" }, { status: 400 });
  }
  if (new Date(dateTime).getTime() < Date.now()) {
    return NextResponse.json({ error: "quella data è già passata" }, { status: 400 });
  }
  if (partySize < 1 || partySize > 30) return NextResponse.json({ error: "numero di persone non valido" }, { status: 400 });

  const restaurants = await readRestaurants();
  const restaurant = restaurants.find((r) => r.id === body?.restaurantId && r.phone);
  if (!restaurant) return NextResponse.json({ error: "ristorante senza telefono" }, { status: 404 });

  const profile = await readProfile({ light: true });
  try {
    const callSid = await startBookingCall({
      restaurantName: restaurant.name,
      phone: normalizePhone(restaurant.phone),
      partySize,
      dateTime,
      customerName: profile.name,
      customerPhone: profile.phone,
      notes: typeof body?.notes === "string" ? body.notes.slice(0, 200) : "",
    });
    return NextResponse.json({ ok: true, callSid });
  } catch (error) {
    console.error("POST /api/phone/call fallita:", error);
    return NextResponse.json({ error: error.message || "non sono riuscito a far partire la chiamata" }, { status: 502 });
  }
}
