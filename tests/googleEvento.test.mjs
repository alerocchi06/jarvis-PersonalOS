import { test } from "node:test";
import assert from "node:assert/strict";
import { idEvento, togliEvento, aggiornaEvento, cercaEventiGoogle } from "../lib/googleEvento.js";

const APP = { id: "1b4e28ba-2fa1-41d2-883f-0016d3cca427", title: "Dentista", start: "2026-12-10T14:00:00.000Z" };

// Un finto Google Calendar: registra le chiamate e risponde da una tabella di eventi.
function finto(eventi) {
  const chiamate = [];
  const fetch = async (url, opts = {}) => {
    const u = new URL(url);
    const metodo = opts.method || "GET";
    chiamate.push(`${metodo} ${u.pathname.split("/events")[1] || ""}`);
    if (metodo === "DELETE") {
      const id = u.pathname.split("/").pop();
      const c = eventi.findIndex((e) => e.id === id);
      if (c < 0) return { ok: false, status: 404 };
      eventi.splice(c, 1);
      return { ok: true, status: 204 };
    }
    if (metodo === "PATCH") {
      const id = u.pathname.split("/").pop();
      const c = eventi.findIndex((e) => e.id === id);
      if (c < 0) return { ok: false, status: 404 };
      const patch = JSON.parse(opts.body || "{}");
      eventi[c] = { ...eventi[c], ...patch };
      return { ok: true, status: 200, json: async () => eventi[c] };
    }
    if (metodo === "POST") {
      const nuovo = JSON.parse(opts.body || "{}");
      eventi.push(nuovo);
      return { ok: true, status: 200, json: async () => nuovo };
    }
    return { ok: true, status: 200, json: async () => ({ items: eventi }) };
  };
  return { fetch, chiamate, eventi };
}
const evento = (id, extra = {}) => ({ id, summary: "Dentista", description: "Creato da Jarvis", start: { dateTime: "2026-12-10T15:00:00+01:00" }, ...extra });

test("l'id di Google viene da quello di Jarvis; uno non valido non si usa", () => {
  assert.equal(idEvento(APP.id), "1b4e28ba2fa141d2883f0016d3cca427");
  assert.equal(idEvento("xyz!"), null);
  assert.equal(idEvento(undefined), null);
});

test("evento nuovo: si cancella subito col suo id", async () => {
  const g = finto([evento(idEvento(APP.id))]);
  const r = await togliEvento({ fetch: g.fetch, token: "t", ...APP });
  assert.deepEqual(r, { ok: true, tolti: 1 });
  assert.equal(g.chiamate.length, 1);
});

test("evento di prima (id di Google a caso): si cerca per titolo e ora", async () => {
  const g = finto([evento("vecchio123")]);
  const r = await togliEvento({ fetch: g.fetch, token: "t", ...APP });
  assert.equal(r.tolti, 1);
  assert.equal(g.eventi.length, 0);
});

test("non si toccano gli eventi tuoi, né quelli con altro titolo o altra ora", async () => {
  const g = finto([
    evento("mio", { description: "scritto a mano" }),
    evento("altro", { summary: "Dentista di Marco" }),
    evento("dopo", { start: { dateTime: "2026-12-10T16:00:00+01:00" } }),
  ]);
  const r = await togliEvento({ fetch: g.fetch, token: "t", ...APP });
  assert.equal(r.tolti, 0);
  assert.equal(g.eventi.length, 3);
});

test("senza permesso lo dice e non insiste", async () => {
  const r = await togliEvento({ fetch: async () => ({ ok: false, status: 403 }), token: "t", ...APP });
  assert.deepEqual(r, { ok: false, motivo: "permesso" });
});

test("aggiornaEvento modifica subito l'evento con il suo id di Jarvis", async () => {
  const g = finto([evento(idEvento(APP.id))]);
  const body = { summary: "Dentista controllo", start: { dateTime: "2026-12-10T17:00:00.000Z" }, end: { dateTime: "2026-12-10T18:00:00.000Z" }, description: "Creato da Jarvis" };
  const r = await aggiornaEvento({ fetch: g.fetch, token: "t", id: APP.id, body, oldTitle: APP.title, oldStart: APP.start });
  assert.equal(r.ok, true);
  assert.equal(r.azione, "aggiornato");
  assert.equal(g.eventi[0].summary, "Dentista controllo");
  assert.equal(g.eventi[0].start.dateTime, "2026-12-10T17:00:00.000Z");
});

test("aggiornaEvento ritrova un vecchio evento per titolo e ora e lo aggiorna; se manca su Google lo crea", async () => {
  const g1 = finto([evento("vecchio123")]);
  const body = { summary: "Dentista spostato", start: { dateTime: "2026-12-11T17:00:00.000Z" }, end: { dateTime: "2026-12-11T18:00:00.000Z" }, description: "Creato da Jarvis" };
  const r1 = await aggiornaEvento({ fetch: g1.fetch, token: "t", id: APP.id, body, oldTitle: APP.title, oldStart: APP.start });
  assert.equal(r1.ok, true);
  assert.equal(g1.eventi[0].id, "vecchio123");
  assert.equal(g1.eventi[0].summary, "Dentista spostato");

  const g2 = finto([]);
  const r2 = await aggiornaEvento({ fetch: g2.fetch, token: "t", id: APP.id, body, oldTitle: APP.title, oldStart: APP.start });
  assert.equal(r2.ok, true);
  assert.equal(r2.azione, "creato");
  assert.equal(g2.eventi.length, 1);
  assert.equal(g2.eventi[0].id, idEvento(APP.id));
});

test("cercaEventiGoogle filtra e restituisce gli eventi trovati sul calendario principale", async () => {
  const g = finto([evento("g1", { summary: "Dentista", description: "scritto a mano" })]);
  const r = await cercaEventiGoogle({ fetch: g.fetch, token: "t", q: "Dentista", timeMin: "2026-12-01T00:00:00Z", timeMax: "2026-12-31T23:59:59Z" });
  assert.equal(r.ok, true);
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].id, "g1");
});
