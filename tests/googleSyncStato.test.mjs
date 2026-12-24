import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classificaEsitoGoogle,
  inviaEventoGoogleIdempotente,
  riprovaSoloGoogle,
} from "../lib/googleSyncStato.js";
import { idEvento } from "../lib/googleEvento.js";

test("classificaEsitoGoogle distingue i tre stati richiesti da Mark XI", () => {
  const ok = classificaEsitoGoogle({ ok: true, id: "abc123" });
  assert.equal(ok.stato, "sincronizzato");
  assert.equal(ok.etichetta, "Sincronizzato con Google");
  assert.equal(ok.riprovabile, false);

  const perm = classificaEsitoGoogle({ ok: false, motivo: "permesso" });
  assert.equal(perm.stato, "da-ripristinare");
  assert.equal(perm.etichetta, "Collegamento da ripristinare");
  assert.equal(perm.riprovabile, false);

  const err = classificaEsitoGoogle({ ok: false, motivo: "errore" });
  assert.equal(err.stato, "solo-jarvis");
  assert.equal(err.etichetta, "Salvato su Jarvis");
  assert.equal(err.riprovabile, true);

  const nonColl = classificaEsitoGoogle({ ok: false, motivo: "non-collegato" });
  assert.equal(nonColl.stato, "solo-jarvis");
  assert.equal(nonColl.etichetta, "Salvato su Jarvis");
  assert.equal(nonColl.riprovabile, false);
});

test("Mark XI.2: con Google simulato fuori servizio, un secondo tentativo lascia un solo evento per calendario", async () => {
  const jarvisEvents = [{ id: "11111111-2222-3333-4444-555555555555", title: "Esame Fisica", start: "2026-12-22T09:00:00.000Z", end: "2026-12-22T10:00:00.000Z" }];
  const googleStore = new Map();
  let googleFuoriServizio = true;

  const fakeFetch = async (url, init) => {
    if (googleFuoriServizio) return { ok: false, status: 503, json: async () => ({}) };
    const body = JSON.parse(init.body || "{}");
    if (init.method === "POST") {
      if (googleStore.has(body.id)) return { ok: false, status: 409, json: async () => ({}) };
      googleStore.set(body.id, body);
      return { ok: true, status: 200, json: async () => ({ id: body.id }) };
    }
    if (init.method === "PATCH") {
      const gid = decodeURIComponent(url.split("/").pop());
      googleStore.set(gid, body);
      return { ok: true, status: 200, json: async () => ({ id: gid }) };
    }
    return { ok: false, status: 400, json: async () => ({}) };
  };

  const pushFn = ({ id, title, start, end }) =>
    inviaEventoGoogleIdempotente({
      fetch: fakeFetch,
      token: "tok",
      id,
      body: { summary: title, start: { dateTime: start }, end: { dateTime: end } },
    });

  // 1° tentativo: Google fuori servizio -> Salvato su Jarvis (riprovabile), 0 eventi su Google
  const primo = await riprovaSoloGoogle({ evento: jarvisEvents[0], pushFn });
  assert.equal(primo.stato, "solo-jarvis");
  assert.equal(primo.etichetta, "Salvato su Jarvis");
  assert.equal(primo.riprovabile, true);
  assert.equal(jarvisEvents.length, 1);
  assert.equal(googleStore.size, 0);

  // 2° tentativo con Google tornato online -> Sincronizzato con Google, 1 evento su Jarvis e 1 su Google
  googleFuoriServizio = false;
  const secondo = await riprovaSoloGoogle({ evento: jarvisEvents[0], pushFn });
  assert.equal(secondo.stato, "sincronizzato");
  assert.equal(secondo.etichetta, "Sincronizzato con Google");
  assert.equal(secondo.id, idEvento(jarvisEvents[0].id));
  assert.equal(jarvisEvents.length, 1);
  assert.equal(googleStore.size, 1);

  // 3° tentativo (doppio clic / retry di nuovo): 409 Conflict -> PATCH sullo stesso ID, resta 1 solo evento su Google!
  const terzo = await riprovaSoloGoogle({ evento: jarvisEvents[0], pushFn });
  assert.equal(terzo.stato, "sincronizzato");
  assert.equal(terzo.giaEsistente, true);
  assert.equal(googleStore.size, 1);
});

test("inviaEventoGoogleIdempotente segnala 'Collegamento da ripristinare' su 401/403", async () => {
  const fake401 = async () => ({ ok: false, status: 401, json: async () => ({}) });
  const r = await inviaEventoGoogleIdempotente({
    fetch: fake401,
    token: "scaduto",
    id: "11111111-2222-3333-4444-555555555555",
    body: { summary: "Dentista" },
  });
  assert.equal(r.stato, "da-ripristinare");
  assert.equal(r.etichetta, "Collegamento da ripristinare");
  assert.equal(r.riprovabile, false);
});
