import { looksFinancial } from "../lib/finanza.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { suggestionsFor, GENERIC_SUGGESTIONS } from "../lib/suggerimenti.js";
import { AGENTS, AGENT_LIST } from "../lib/agents.js";
import { routeQuestion } from "../lib/agents.js";

test("ogni agente ha i suoi suggerimenti, e nessuno è uguale a quelli di un altro", () => {
  const all = new Map();
  for (const a of AGENT_LIST) {
    assert.ok(Array.isArray(a.suggerimenti) && a.suggerimenti.length >= 3, `${a.id}: servono almeno 3 suggerimenti`);
    for (const q of a.suggerimenti) {
      assert.ok(q.length >= 8 && q.length <= 70, `${a.id}: lunghezza «${q}»`);
      assert.equal(all.has(q), false, `«${q}» è in due agenti: ${all.get(q)} e ${a.id}`);
      all.set(q, a.id);
    }
  }
});

test("PRIVACY: i suggerimenti di un agente gratuito non parlano di soldi", () => {
  // L'Esecutore può avere esempi coi soldi: la guardia di tryFree li manda comunque a Claude.
  for (const a of AGENT_LIST.filter((x) => x.gratis && x.id !== "operativo")) {
    for (const q of a.suggerimenti) assert.equal(looksFinancial(q), false, `${a.id}: «${q}» parla di soldi`);
  }
});

test("i suggerimenti di una stanza sono suoi, più le ultime due cose chieste davvero", () => {
  const recent = [
    { agent: "finanze", question: "Quanto ho speso in benzina a ottobre?" },
    { agent: "sport", question: "Chi ha vinto ieri?" },
    { agent: "finanze", question: "quanto ho speso OGGI?" },            // già fra quelli di esempio
    { agent: "finanze", question: "Che abbonamenti pago?" },
    { agent: "finanze", question: "Quanto ho speso in cene fuori?" },    // oltre le due
    { agent: "finanze", question: "no" },                               // troppo corta
  ];
  const s = suggestionsFor("finanze", recent);
  assert.deepEqual(s.slice(-2), ["Quanto ho speso in benzina a ottobre?", "Che abbonamenti pago?"]);
  assert.ok(s.length <= 5);
  assert.ok(!s.some((q) => /Chi ha vinto/.test(q)));
  assert.equal(s.filter((q) => /speso oggi/i.test(q)).length, 1);
});

test("agente sconosciuto o senza storia: nessun errore", () => {
  assert.deepEqual(suggestionsFor("non-esiste"), []);
  assert.deepEqual(suggestionsFor("constructor"), []);
  assert.ok(suggestionsFor("salute").length >= 3);
  assert.equal(GENERIC_SUGGESTIONS.length, 5);
});
