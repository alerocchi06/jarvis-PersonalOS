import { NextResponse } from "next/server";
import { readRestaurants, createRestaurant } from "@/lib/store";
import { normalizePhone } from "@/lib/booking";

// Elenco dei ristoranti su cui Jarvis può provare la prenotazione
// automatica (vedi lib/booking.js, tryAutoBooking) — solo quelli
// registrati qui, mai un tentativo su un locale non registrato.
export async function GET() {
  const restaurants = await readRestaurants();
  return NextResponse.json(restaurants);
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const restooUrl = typeof body?.restooUrl === "string" ? body.restooUrl.trim() : "";

  const phone = typeof body?.phone === "string" ? normalizePhone(body.phone.trim()) : "";

  if (!name || (!restooUrl && !phone)) {
    return NextResponse.json({ error: "servono un nome e almeno un numero di telefono o il link Restoo" }, { status: 400 });
  }
  if (restooUrl && !/^https:\/\/[^/]+\.myrestoo\.net\//.test(restooUrl)) {
    return NextResponse.json({ error: "il link deve essere una pagina myrestoo.net" }, { status: 400 });
  }
  if (phone && !/^\+\d{8,15}$/.test(phone)) {
    return NextResponse.json({ error: "il numero di telefono non sembra valido" }, { status: 400 });
  }

  const restaurant = await createRestaurant({ name, restooUrl, phone });
  return NextResponse.json(restaurant);
}
