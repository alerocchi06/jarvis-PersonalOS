// Solo server — usa il segreto di Supabase (lib/store.js). Tenuta separata
// da lib/booking.js (che invece components/CaptureBar.js, un componente
// client, importa) apposta: se finisse nello stesso file, il bundler del
// browser proverebbe a portarsi dietro anche i moduli server-only, segreti
// compresi.
//
// Diverso da tutto quello che c'è in lib/booking.js: qui non basta un
// link da aprire, si arriva fino a un sì/no vero, e solo dopo quel sì si
// prova a prenotare davvero. Il sì/no viveva su Telegram (inline keyboard,
// vedi la cronologia git per app/api/telegram/webhook, azione "book"); ora
// è una notifica push che apre l'app sulla schermata di conferma
// (components/PendingBookingBanner.js, app/api/bookings/[id]/route.js) —
// resolveBooking sotto è la logica condivisa, chiamata da quella rotta.
// Attivo solo se il locale citato nella cattura corrisponde (per nome) a
// uno registrato a mano in Impostazioni — mai un tentativo su un locale
// non registrato, qualunque cosa dica classify.js.
import { findRestaurantByName, createPendingBooking, updatePendingBooking, readPendingBooking, readRestaurants, readProfile } from "@/lib/store";
import { executeRestooBooking } from "@/lib/restooBooking";
import { sendPush } from "@/lib/push";

const PENDING_BOOKING_TTL_MS = 2 * 60 * 60 * 1000; // 2 ore per rispondere, poi si considera scaduta

export async function tryAutoBooking({ locale, dataOra, numeroPersone }) {
  if (!locale || !dataOra) return false;

  const restaurant = await findRestaurantByName(locale);
  if (!restaurant || !restaurant.restooUrl) return false;

  const partySize = numeroPersone || 2;
  const when = new Date(dataOra).toLocaleString("it-IT", {
    timeZone: process.env.USER_TIMEZONE || "Europe/Rome",
    weekday: "long",
    day: "2-digit",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });

  const pending = await createPendingBooking({
    restaurantId: restaurant.id,
    partySize,
    dateTime: dataOra,
    expiresAt: new Date(Date.now() + PENDING_BOOKING_TTL_MS).toISOString(),
  });

  await sendPush({
    title: `🍽 Prenoto da ${restaurant.name}?`,
    body: `📅 ${when}\n👥 ${partySize} person${partySize === 1 ? "a" : "e"}\n\nTocca per confermare o annullare.`,
    url: `${process.env.NEXT_PUBLIC_APP_URL}/?booking=${pending.id}`,
    tag: "booking",
  });
  return true;
}

// La logica del sì/no, condivisa (oggi solo da app/api/bookings/[id]/route,
// il vero percorso in-app — vedi la nota in cima al file). Non tocca
// niente di specifico a un canale (né Telegram né push): restituisce solo
// cosa è successo, il chiamante decide come dirlo.
export async function resolveBooking(pendingId, action) {
  const pending = await readPendingBooking(pendingId);
  if (!pending || pending.status !== "in-attesa") {
    return { ok: false, reason: "non-valida" };
  }
  if (new Date(pending.expiresAt).getTime() < Date.now()) {
    await updatePendingBooking(pendingId, { status: "scaduta" });
    return { ok: false, reason: "scaduta" };
  }

  if (action === "cancel") {
    await updatePendingBooking(pendingId, { status: "annullato" });
    return { ok: true, status: "annullato" };
  }

  if (action === "confirm") {
    const [restaurants, profile] = await Promise.all([readRestaurants(), readProfile()]);
    const restaurant = restaurants.find((r) => r.id === pending.restaurantId);
    if (!restaurant) {
      await updatePendingBooking(pendingId, { status: "fallito" });
      return { ok: false, reason: "ristorante-non-trovato" };
    }

    const result = await executeRestooBooking({
      restooUrl: restaurant.restooUrl,
      partySize: pending.partySize,
      dateTime: pending.dateTime,
      name: profile.name,
      email: profile.email,
      phone: profile.phone,
    });

    if (result.ok) {
      await updatePendingBooking(pendingId, { status: "confermato" });
      return { ok: true, status: "confermato", restaurant, partySize: pending.partySize };
    }
    await updatePendingBooking(pendingId, { status: "fallito" });
    return { ok: false, reason: "prenotazione-fallita", motivo: result.motivo, restaurant, dateTime: pending.dateTime, partySize: pending.partySize };
  }

  return { ok: false, reason: "azione-sconosciuta" };
}
