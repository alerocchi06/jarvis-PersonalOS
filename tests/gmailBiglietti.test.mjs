import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

const root = new URL("../", import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) {
      const rel = specifier.slice(2);
      return { url: new URL(rel.endsWith(".js") ? rel : rel + ".js", root).href, shortCircuit: true };
    }
    return next(specifier, context);
  },
});

const { buildSearchQuery, MITTENTI_VIAGGI } = await import("../lib/gmail.js");
hooks.deregister();

test("MITTENTI_VIAGGI include treni, TicketOne, Ticketoo e Vivaticket/Ticketmaster", () => {
  for (const dominio of ["trenitalia.com", "italotreno.it", "ticketone.it", "vivaticket.com", "vivaticket.it", "ticketmaster.it"]) {
    assert.ok(MITTENTI_VIAGGI.includes(dominio), `manca ${dominio}`);
  }
});

test("buildSearchQuery include PDF con parola biglietto/biglietti e mantiene il filtro anti-pubblicità", () => {
  const q = buildSearchQuery("", "2026-12-20T08:00:00.000Z");
  assert.match(q, /vivaticket\.com/);
  assert.match(q, /has:attachment filename:pdf \("biglietto" OR "biglietti" OR "ticket" OR "tickets"\)/);
  assert.match(q, /-category:promotions -category:social/);
  assert.match(q, /after:1797753600$/);
});

test("buildSearchQuery rispetta una query personalizzata dall'utente senza sovrascriverla", () => {
  const q = buildSearchQuery("Inter Olimpico", "2026-12-20T08:00:00.000Z");
  assert.equal(q, "Inter Olimpico after:1797753600");
});

test("vercel.json pianifica ticket-alerts sia al mattino sia nel pomeriggio (slot=pomeriggio)", () => {
  const cfg = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const crons = cfg.crons || [];
  const mattina = crons.find((c) => c.path === "/api/cron/ticket-alerts");
  const pomeriggio = crons.find((c) => c.path === "/api/cron/ticket-alerts?slot=pomeriggio");
  assert.ok(mattina, "manca cron mattutino ticket-alerts");
  assert.ok(pomeriggio, "manca cron pomeridiano ticket-alerts?slot=pomeriggio");
  assert.notEqual(mattina.schedule, pomeriggio.schedule);
});
