import { test } from "node:test";
import assert from "node:assert/strict";
import { sanificaDocumento, azioniPer, TIPI } from "../lib/documenti.js";

test("la risposta del modello si ripulisce: tipo noto, importi veri, date valide, testi corti", () => {
  const d = sanificaDocumento({ tipo: "bolletta", titolo: "  Bolletta luce ottobre ", emittente: "Enel", importo: "87,5", data: "2026-11-02", scadenza: "2026-11-30", riassunto: "x".repeat(400) });
  assert.equal(d.tipo, "bolletta");
  assert.equal(d.titolo, "Bolletta luce ottobre");
  assert.equal(d.importo, null);                      // "87,5" come testo con virgola non è un numero: meglio nessun importo che uno sbagliato
  assert.equal(d.scadenza, "2026-11-30");
  assert.equal(d.riassunto.length, 260);
  const strano = sanificaDocumento({ tipo: "boh", titolo: "Qualcosa", importo: -5, data: "2026-13-45", ora: "25:00" });
  assert.equal(strano.tipo, "altro");
  assert.equal(strano.importo, null);
  assert.equal(strano.data, null);
  assert.equal(strano.ora, null);
});

test("niente di utile = nessun documento", () => {
  assert.equal(sanificaDocumento(null), null);
  assert.equal(sanificaDocumento({}), null);
  assert.equal(sanificaDocumento({ tipo: "altro", titolo: "", riassunto: "" }), null);
  assert.equal(sanificaDocumento({ tipo: "referto", riassunto: "Esami nella norma." }).titolo, "Referto");
});

test("uno scontrino propone la spesa; una bolletta un task con la scadenza (non la spesa)", () => {
  const scontrino = azioniPer(sanificaDocumento({ tipo: "scontrino", titolo: "Esselunga", importo: 42.3, data: "2026-11-05" }));
  assert.deepEqual(scontrino.map((a) => a.kind), ["spesa", "nota"]);
  assert.deepEqual(scontrino[0].payload, { description: "Esselunga", amount: 42.3 });
  const bolletta = azioniPer(sanificaDocumento({ tipo: "bolletta", titolo: "Luce ottobre", emittente: "Enel", importo: 87.5, scadenza: "2026-11-30" }));
  assert.deepEqual(bolletta.map((a) => a.kind), ["task", "nota"]);
  assert.match(bolletta[0].payload.title, /^Pagare Luce ottobre € 87,5 entro il 30 novembre 2026$/);
});

test("un biglietto con data va nel calendario (ora di default 09:00); un contratto con scadenza diventa un task", () => {
  const b = azioniPer(sanificaDocumento({ tipo: "biglietto", titolo: "Concerto", data: "2026-12-12", ora: "21:00" }));
  assert.equal(b[0].kind, "appuntamento");
  assert.deepEqual(b[0].payload, { title: "Concerto", data: "2026-12-12", ora: "21:00" });
  const senzaOra = azioniPer(sanificaDocumento({ tipo: "appuntamento", titolo: "Dentista", data: "2026-12-01" }));
  assert.equal(senzaOra[0].payload.ora, "09:00");
  const c = azioniPer(sanificaDocumento({ tipo: "contratto", titolo: "Affitto", scadenza: "2027-06-30" }));
  assert.equal(c[0].kind, "task");
  assert.match(c[0].payload.title, /^Scadenza: Affitto/);
});

test("la nota c'è sempre ed elenca i dettagli; un referto ha solo la nota", () => {
  const r = azioniPer(sanificaDocumento({ tipo: "referto", titolo: "Analisi del sangue", emittente: "Lab Rossi", data: "2026-11-03", riassunto: "Valori nella norma." }));
  assert.deepEqual(r.map((a) => a.kind), ["nota"]);
  assert.match(r[0].payload.text, /Referto: Analisi del sangue — Lab Rossi, del 3 novembre 2026\. Valori nella norma\./);
  assert.deepEqual(azioniPer(null), []);
  assert.ok(TIPI.includes("altro"));
});
