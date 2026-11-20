// Le proposte di Jarvis cambiano con l'ora, come la Home.
import { test } from "node:test";
import assert from "node:assert/strict";
import { suggerimentiPerOra, GENERIC_SUGGESTIONS } from "../lib/suggerimenti.js";

test("ogni momento ha cinque proposte diverse tra loro, in italiano", () => {
  for (const f of ["mattina", "pranzo", "pomeriggio", "cena", "notte", "tardi"]) {
    const s = suggerimentiPerOra(f);
    assert.equal(s.length, 5, f);
    assert.equal(new Set(s).size, 5, `${f}: doppioni`);
    for (const q of s) assert.ok(q.length > 8 && q.length < 60, `${f}: «${q}»`);
  }
});

test("a pranzo e a cena si parla di cibo, la sera di domani", () => {
  assert.match(suggerimentiPerOra("pranzo")[0], /pranzo/i);
  assert.match(suggerimentiPerOra("cena")[0], /cena/i);
  assert.ok(suggerimentiPerOra("notte").some((q) => /domani/i.test(q)));
});

test("una fase sconosciuta dà le proposte generiche, e la lista restituita si può cambiare senza rovinare l'originale", () => {
  assert.deepEqual(suggerimentiPerOra("boh"), GENERIC_SUGGESTIONS);
  const s = suggerimentiPerOra("cena"); s.push("x");
  assert.equal(suggerimentiPerOra("cena").length, 5);
});
