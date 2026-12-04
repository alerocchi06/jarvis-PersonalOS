// L'arredo della casa si salva sopra il profilo appena riletto: un oggetto messo da un altro dispositivo non deve sparire, e il resto
// di `university` (esami, orario...) resta com'è. fetch è finto: GET restituisce una copia del profilo, PATCH la aggiorna.
import { test } from "node:test";
import assert from "node:assert/strict";
import { aggiungi } from "../lib/casaArredo.js";
import { roomRect, ALL_ROOMS } from "../lib/casaLayout.js";
import { salvaArredoRemoto } from "../lib/casaArredoSync.js";

const stanza = roomRect(Object.keys(ALL_ROOMS)[0]);
const cx = stanza.x + stanza.w / 2;
const cy = stanza.y + stanza.h - 4;

function serverFinto(profile, { fallisci = false } = {}) {
  const stato = { profile: structuredClone(profile), patch: 0 };
  globalThis.fetch = async (url, init = {}) => {
    const method = (init.method || "GET").toUpperCase();
    if (method === "PATCH") {
      if (fallisci) return new Response("{}", { status: 500 });
      stato.patch += 1;
      Object.assign(stato.profile, JSON.parse(init.body));
      return new Response("{}", { status: 200 });
    }
    return new Response(JSON.stringify({ profile: structuredClone(stato.profile) }), { status: 200 });
  };
  return stato;
}

test("un oggetto messo altrove resta, quello tolto qui sparisce, il resto di university non si tocca", async () => {
  const base = aggiungi(aggiungi([], "pianta", cx - 20, cy, "a"), "lampada", cx + 20, cy, "b");
  // su un altro dispositivo intanto è stata messa un'altra pianta
  const fresca = aggiungi(base, "pianta", cx, cy, "c");
  const stato = serverFinto({ university: { esami: [{ id: "e1" }], casaArredo: fresca } });
  // qui si toglie la lampada e si mette un tappeto
  const dopo = aggiungi(base.filter((x) => x.id !== "b"), "tappeto", cx, cy, "d");
  const salvato = await salvaArredoRemoto(base, dopo);
  assert.deepEqual(salvato.map((x) => x.id).sort(), ["a", "c", "d"]);
  assert.deepEqual(stato.profile.university.casaArredo.map((x) => x.id).sort(), ["a", "c", "d"]);
  assert.deepEqual(stato.profile.university.esami, [{ id: "e1" }]);
});

test("se il server rifiuta, salvaArredoRemoto lancia (la casa torna com'era e compare l'avviso)", async () => {
  const base = aggiungi([], "pianta", cx, cy, "a");
  serverFinto({ university: { casaArredo: base } }, { fallisci: true });
  await assert.rejects(() => salvaArredoRemoto(base, []));
});
