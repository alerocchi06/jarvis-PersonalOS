import test from "node:test";
import assert from "node:assert/strict";
import {
  ACCENTI,
  PERSONALIZZA_DEFAULT,
  validaPersonalizza,
  unisciPersonalizza,
  serializzaPersonalizza,
  parsePersonalizzaDaNote,
  abbinaComandoRapido,
  interpretaRichiestaStile,
  applicaPersonalizzaAlDocumento,
  estraiPatchDaJsonAi,
} from "../lib/personalizzaUtente.js";

test("validaPersonalizza ripulisce valori non validi e mantiene solo opzioni sicure", () => {
  const out = validaPersonalizza({
    accento: "rainbow-hack",
    testo: "enorme",
    compatto: 1,
    personalita: "  Sii diretto\ne ironico\t",
    comandi: [
      { frase: "Buonanotte!", risposta: "Notte Ale, a domani." },
      { frase: "buonanotte", risposta: "Duplicato ignorato" },
      { frase: "", risposta: "Vuoto ignorato" },
    ],
  });
  assert.equal(out.accento, "vermiglio");
  assert.equal(out.testo, "normale");
  assert.equal(out.compatto, true);
  assert.equal(out.personalita, "Sii diretto e ironico");
  assert.equal(out.comandi.length, 1);
  assert.equal(out.comandi[0].risposta, "Notte Ale, a domani.");
  assert.ok(Object.keys(ACCENTI).includes(out.accento));
});

test("parsePersonalizzaDaNote legge e valida JSON salvato nelle note", () => {
  const json = serializzaPersonalizza({
    accento: "verde",
    testo: "grande",
    compatto: true,
    personalita: "Rispondi in modo conciso",
    comandi: [{ frase: "orario", risposta: "https://didattica.universita.it" }],
  });
  const parsed = parsePersonalizzaDaNote([{ text: "non json" }, { text: json }]);
  assert.equal(parsed.accento, "verde");
  assert.equal(parsed.testo, "grande");
  assert.equal(parsed.compatto, true);
  assert.equal(parsed.personalita, "Rispondi in modo conciso");
  assert.equal(parsed.comandi.length, 1);

  assert.deepEqual(parsePersonalizzaDaNote([]), { ...PERSONALIZZA_DEFAULT, comandi: [] });
});

test("abbinaComandoRapido riconosce varianti con punteggiatura, accenti e prefisso Jarvis", () => {
  const comandi = [
    { id: "c1", frase: "Buonanotte", risposta: "Notte Ale!" },
    { id: "c2", frase: "apri orario", risposta: "https://didattica.universita.it" },
  ];
  assert.equal(abbinaComandoRapido("buonanotte!", comandi)?.risposta, "Notte Ale!");
  assert.equal(abbinaComandoRapido("Ehi Jarvis, apri orario", comandi)?.risposta, "https://didattica.universita.it");
  assert.equal(abbinaComandoRapido("che tempo fa domani?", comandi), null);
});

test("interpretaRichiestaStile traduce frasi naturali in patch grafiche e reset", () => {
  const r1 = interpretaRichiestaStile("Metti il colore blu, caratteri più grandi e modalità compatta");
  assert.equal(r1.ok, true);
  assert.equal(r1.patch.accento, "blu");
  assert.equal(r1.patch.testo, "grande");
  assert.equal(r1.patch.compatto, true);

  const r2 = interpretaRichiestaStile("Rispondi in modo più ironico e diretto");
  assert.equal(r2.ok, true);
  assert.equal(r2.patch.personalita, "più ironico e diretto");

  const r3 = interpretaRichiestaStile("Ripristina tutto come prima");
  assert.equal(r3.ok, true);
  assert.equal(r3.reset, true);
  assert.equal(r3.patch.accento, "vermiglio");
  assert.equal(r3.tema, "auto");

  const r4 = interpretaRichiestaStile("blablabla senza senso");
  assert.equal(r4.ok, false);
});

test("unisciPersonalizza e applicaPersonalizzaAlDocumento aggiornano dataset senza valori sporchi", () => {
  const merged = unisciPersonalizza(PERSONALIZZA_DEFAULT, { accento: "viola", testo: "grande", compatto: true });
  const fakeDoc = { documentElement: { dataset: {} } };
  applicaPersonalizzaAlDocumento(merged, fakeDoc);
  assert.equal(fakeDoc.documentElement.dataset.accento, "viola");
  assert.equal(fakeDoc.documentElement.dataset.testo, "grande");
  assert.equal(fakeDoc.documentElement.dataset.compatto, "1");

  applicaPersonalizzaAlDocumento(PERSONALIZZA_DEFAULT, fakeDoc);
  assert.equal("accento" in fakeDoc.documentElement.dataset, false);
  assert.equal("testo" in fakeDoc.documentElement.dataset, false);
  assert.equal("compatto" in fakeDoc.documentElement.dataset, false);
});

test("estraiPatchDaJsonAi estrae solo opzioni sicure e scarta valori arbitrari", () => {
  const ok = estraiPatchDaJsonAi('```json\n{"accento":"verde","testo":"grande","tema":"dark","css":"body{display:none}","riepilogo":"Stile serale rilassante."}\n```');
  assert.equal(ok.ok, true);
  assert.equal(ok.patch.accento, "verde");
  assert.equal(ok.patch.testo, "grande");
  assert.equal(ok.tema, "dark");
  assert.equal("css" in ok.patch, false);
  assert.equal(ok.riepilogo, "Stile serale rilassante.");

  const ko = estraiPatchDaJsonAi('{"accento":"neon","tema":"arcobaleno"}');
  assert.equal(ko.ok, false);
});
