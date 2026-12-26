import test from "node:test";
import assert from "node:assert/strict";
import {
  eRichiestaAbitudiniOggi,
  eRichiestaPrestiti,
  componiRiepilogoAbitudini,
  formattaPrestiti,
} from "../lib/riepilogoAbitudini.js";

test("riepilogoAbitudini calcola fatte, contatori e percentuale di oggi", () => {
  assert.equal(eRichiestaAbitudiniOggi("/abitudini"), true);
  assert.equal(eRichiestaAbitudiniOggi("Quanta acqua ho bevuto oggi?"), true);
  assert.equal(eRichiestaAbitudiniOggi("ho bevuto acqua"), false);

  const txt = componiRiepilogoAbitudini({
    habits: [
      { id: "acqua", label: "Acqua", type: "counter", goal: 4 },
      { id: "studio", label: "Studio", type: "check" },
      { id: "lettura", label: "Lettura", type: "check" },
    ],
    dailyLog: { habits: { acqua: 4, studio: true, lettura: false } },
  });
  assert.ok(txt.includes("2/3 · 67%"));
  assert.ok(txt.includes("✅ Acqua: *4/4*"));
  assert.ok(txt.includes("✅ Studio"));
  assert.ok(txt.includes("⬜ Lettura"));
});

test("formattaPrestiti separa oggetti prestati e oggetti da restituire", () => {
  assert.equal(eRichiestaPrestiti("/prestiti"), true);
  assert.equal(eRichiestaPrestiti("Chi ha le mie cose?"), true);
  assert.equal(eRichiestaPrestiti("ho prestato il caricatore a Giulia"), false);

  const txt = formattaPrestiti([
    { tipo: "dato", cosa: "caricatore", chi: "Giulia" },
    { tipo: "ricevuto", cosa: "libro di Fisica", chi: "Marco" },
  ]);
  assert.ok(txt.includes("caricatore → *Giulia*"));
  assert.ok(txt.includes("libro di Fisica (di *Marco*)"));
  assert.ok(formattaPrestiti([]).includes("Nessun prestito aperto"));
});
