import { test } from "node:test";
import assert from "node:assert/strict";
import { buildOpenTableUrl, buildFlightSearchUrl } from "../lib/booking.js";

// Il link lo costruisce anche il server (bot Telegram), che è in UTC.
process.env.TZ = "UTC";

test("il link di prenotazione porta l'ora italiana anche dal server", () => {
  const url = new URL(buildOpenTableUrl({ locale: "Nobu", dataOra: "2026-12-11T19:30:00Z", numeroPersone: 4 }));
  assert.equal(url.searchParams.get("dateTime"), "2026-12-11T20:30");
});

test("la ricerca voli usa il giorno italiano", () => {
  const url = new URL(buildFlightSearchUrl({ destinazione: "Milano", dataOra: "2026-12-11T23:30:00Z" }));
  assert.match(url.searchParams.get("q"), /12 dicembre/);
});
