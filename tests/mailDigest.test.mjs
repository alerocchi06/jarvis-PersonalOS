import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDigestPrompt, parseDigest, formatDigest, frase } from "../lib/mailDigest.js";

const mails = [
  { da: "Marco Rossi <marco@example.com>", oggetto: "Cena sabato?", anteprima: "ci sei?", non_letta: true },
  { da: "Newsletter", oggetto: "Offerte", anteprima: "-50%", non_letta: false },
  { da: "Università <segreteria@example.com>", oggetto: "Scadenza iscrizione esame", anteprima: "entro venerdì", non_letta: true },
];

test("il prompt numera le email e segna quelle già lette", () => {
  const p = buildDigestPrompt(mails);
  assert.match(p, /^Email:\n1\. Da: Marco/);
  assert.match(p, /3\. Da: Università/);
  assert.match(p, /Anteprima: -50% \(già letta\)/);
});

test("la risposta del modello si legge anche con testo intorno, e scarta numeri sbagliati o doppi", () => {
  const out = parseDigest('Ecco:\n{"importanti":[{"n":3,"chi":"Segreteria","dice":"scade l\'iscrizione","azione":"pagare"},{"n":3},{"n":9},{"n":"x"},{"n":1,"chi":"Marco","dice":"ti chiede se vieni sabato","azione":"rispondere"}]}', 3);
  assert.deepEqual(out.importanti.map((i) => i.n), [3, 1]);
  assert.equal(parseDigest("boh", 3), null);
  assert.equal(parseDigest("{rotto", 3), null);
  assert.deepEqual(parseDigest('{"importanti":"no"}', 3).importanti, []);
});

test("ogni email importante diventa una frase: chi, cosa dice, cosa fare", () => {
  const m = formatDigest(mails, { importanti: [
    { n: 1, chi: "Marco", dice: "Ti chiede se vieni sabato", azione: "rispondere" },
    { n: 3, chi: "Segreteria", dice: "scade l'iscrizione all'esame", azione: "pagare entro venerdì" },
  ] });
  assert.equal(m.title, "📬 2 email importanti");
  assert.equal(m.body, "• C'è una mail di Marco che ti chiede se vieni sabato: dovresti rispondere.\n• C'è una mail di Segreteria che dice scade l'iscrizione all'esame: dovresti pagare entro venerdì.");
});

test("senza dettagli usa l'oggetto e il mittente; 'niente' non chiede di fare nulla", () => {
  assert.equal(frase(mails[0], { chi: "", dice: "", azione: "" }), "C'è una mail di Marco Rossi che ti scrive: Cena sabato?.");
  assert.match(frase(mails[2], { chi: "Uni", dice: "ti avvisa di una modifica", azione: "niente, solo informativa" }), /\(niente da fare, solo informativa\)\.$/);
});

test("nessuna importante, casella vuota, una sola", () => {
  assert.equal(formatDigest(mails, { importanti: [] }).body, "Nessuna email importante oggi (3 arrivate, niente di urgente).");
  assert.equal(formatDigest([], { importanti: [] }).body, "Nessuna email nuova nelle ultime 24 ore.");
  assert.equal(formatDigest(mails, { importanti: [{ n: 1, chi: "Marco", dice: "ti scrive", azione: "rispondere" }] }).title, "📬 1 email importante");
});
