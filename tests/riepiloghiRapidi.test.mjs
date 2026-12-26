import test from "node:test";
import assert from "node:assert/strict";
import { eRichiestaSpeseMese, calcolaRiepilogoSpeseMese, formattaRiepilogoSpese } from "../lib/riepilogoSpese.js";
import { eRichiestaEsami, preparaProssimiEsami, formattaEsami } from "../lib/riepilogoEsami.js";
import { eRichiestaSera, componiRiepilogoSera } from "../lib/riepilogoSera.js";

test("riepilogoSpese calcola uscite, entrate, categorie e budget del mese", () => {
  assert.equal(eRichiestaSpeseMese("/spese"), true);
  assert.equal(eRichiestaSpeseMese("Quanto ho speso questo mese?"), true);
  assert.equal(eRichiestaSpeseMese("ho speso 10 euro"), false);

  const r = calcolaRiepilogoSpeseMese([
    { date: "2026-12-05", amount: 40, category: "Cibo", kind: "uscita" },
    { date: "2026-12-10", amount: 25, category: "Cibo", kind: "uscita" },
    { date: "2026-12-12", amount: 35, category: "Trasporti", kind: "uscita" },
    { date: "2026-12-01", amount: 500, category: "Lavoro", kind: "entrata" },
    { date: "2026-11-28", amount: 999, category: "Altro", kind: "uscita" }, // mese scorso ignorato
  ], { oggiKey: "2026-12-26", budgets: { Cibo: 50 } });

  assert.equal(r.totaleUscite, 100);
  assert.equal(r.totaleEntrate, 500);
  assert.equal(r.categorie[0].nome, "Cibo");
  assert.equal(r.categorie[0].importo, 65);
  assert.equal(r.categorie[0].perc, 65);

  const txt = formattaRiepilogoSpese(r);
  assert.ok(txt.includes("100 €"));
  assert.ok(txt.includes("Cibo"));
  assert.ok(txt.includes("⚠️"));
});

test("riepilogoEsami ordina gli esami futuri e ignora quelli passati", () => {
  assert.equal(eRichiestaEsami("/esami"), true);
  assert.equal(eRichiestaEsami("Prossimi esami?"), true);

  const lista = preparaProssimiEsami([
    { subject: "Analisi 1", date: "2026-12-20", time: "09:00" }, // passato
    { subject: "Fisica 1", date: "2027-01-10", time: "09:00", location: "Aula 7" },
    { subject: "Informatica", date: "2026-12-27", time: "14:30" },
  ], { oggiKey: "2026-12-26" });

  assert.equal(lista.length, 2);
  assert.equal(lista[0].materia, "Informatica");
  assert.equal(lista[0].giorni, 1);
  assert.equal(lista[1].materia, "Fisica 1");

  const txt = formattaEsami(lista);
  assert.ok(txt.includes("Informatica"));
  assert.ok(txt.includes("domani"));
  assert.ok(txt.includes("Aula 7"));
});

test("riepilogoSera compone il riepilogo della giornata e il primo impegno di domani", () => {
  assert.equal(eRichiestaSera("/sera"), true);
  assert.equal(eRichiestaSera("Com'è andata oggi?"), true);

  const txt = componiRiepilogoSera({
    oggiKey: "2026-12-26",
    tasks: [
      { id: "1", completedAt: "2026-12-26T10:00:00+01:00" },
      { id: "2", completedAt: null, fascia: "oggi" },
    ],
    dailyLog: { meals: [{ calories: 600 }, { calories: 750 }] },
    expenses: [{ date: "2026-12-26", amount: 18.5, kind: "uscita" }],
    events: [{ title: "Lezione guida", start: "2026-12-27T09:30:00+01:00" }],
    calorieGoal: 2200,
  });

  assert.ok(txt.includes("Task chiusi oggi: *1*"));
  assert.ok(txt.includes("1350 kcal"));
  assert.ok(txt.includes("18,5 €"));
  assert.ok(txt.includes("Lezione guida"));
});
