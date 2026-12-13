import { test } from "node:test";
import assert from "node:assert/strict";
import { riepilogoSera, esamiDaAvvisare, domaniDi } from "../lib/riepilogoSera.js";

test("gli esami si avvisano 7 giorni prima e il giorno prima, non negli altri", () => {
  const esami = [
    { subject: "Fisica1", date: "2026-12-11", time: "09:00", location: "aula 1P", topics: [{ done: true }, { done: false }] },
    { subject: "Analisi1", date: "2026-12-05" },
    { subject: "Algebra", date: "2026-12-06" },
  ];
  const r = esamiDaAvvisare(esami, "2026-12-04");
  assert.deepEqual(r.map((x) => [x.esame.subject, x.giorni, x.titolo]), [
    ["Fisica1", 7, "Tra una settimana l'esame di Fisica1"],
    ["Analisi1", 1, "Domani l'esame di Analisi1"],
  ]);
  assert.equal(r[0].testo, "L'esame è tra 7 giorni (ore 09:00, aula 1P). Argomenti preparati: 1 su 2.");
  assert.equal(r[1].testo, "L'esame di Analisi1 è domani.");
});

test("il riepilogo della sera: oggi, elenco completo di domani, medicine e prossimo esame", () => {
  const r = riepilogoSera({
    oggi: "2026-12-04", taskFatti: 3, aperti: 1, abitudiniFatte: 2, abitudiniTotali: 4,
    eventi: [
      { title: "Analisi1", start: "2026-12-05T07:30:00.000Z" },
      { title: "Cena", start: "2026-12-05T19:00:00.000Z" },
      { title: "🎂 Compleanno di Marco", start: "2026-12-04T23:00:00.000Z", allDay: true },
      { title: "Oggi", start: "2026-12-04T10:00:00.000Z" },
    ],
    esami: [{ subject: "Fisica1", date: "2026-12-11" }],
    medicineMancanti: ["Magnesio (1 cps)"],
  });
  assert.equal(r.testo, [
    "Oggi: 3 task chiusi · abitudini 2/4 · 1 task rimasto aperto.",
    "💊 Da segnare stasera: Magnesio (1 cps).",
    "*📅 Domani*\n• 08:30 — Analisi1\n• 20:00 — Cena",
    "📌 Tutto il giorno: 🎂 Compleanno di Marco.",
    "🎓 Esame di Fisica1 tra 7 giorni.",
  ].join("\n"));
  assert.equal(r.breve, "Domani si parte alle 08:30 — Analisi1");
});

test("una giornata vuota", () => {
  const r = riepilogoSera({ oggi: "2026-12-04" });
  assert.equal(r.testo, "Oggi niente di segnato.\nDomani nessun impegno a orario.");
  assert.equal(domaniDi("2026-12-31"), "2027-01-01");
});

test("il riepilogo della sera include i voli di domani e non li conta due volte tra gli impegni", () => {
  const r = riepilogoSera({
    oggi: "2026-12-13",
    adesso: new Date("2026-12-13T20:00:00+01:00"),
    eventi: [
      { title: "Analisi1", start: "2026-12-14T13:30:00.000Z" },
      { title: "Volo W4 6803 Milano - Roma", start: "2026-12-14T18:30:00.000Z" },
    ],
    voli: [
      {
        compagnia: "Wizz Air",
        numeroVolo: "W4 6803",
        origine: "Milano",
        aeroportoPartenza: "TRN",
        destinazione: "Roma Fiumicino",
        aeroportoArrivo: "FCO",
        data: "2026-12-14",
        ora: "19:30",
        terminal: "Terminal 1",
        codice: "ABC123",
        postoScelto: false,
      },
      {
        compagnia: "Ryanair",
        numeroVolo: "FR 100",
        data: "2026-12-20",
        ora: "09:00",
      },
    ],
  });
  assert.match(r.testo, /\*📅 Domani\*\n• 14:30 — Analisi1/);
  assert.doesNotMatch(r.testo, /• 19:30 — Volo W4 6803/);
  assert.match(r.testo, /✈️ Domani: Wizz Air W4 6803 \(Milano TRN → Roma Fiumicino FCO\) — alle 19:30 · Terminal 1 · PNR ABC123 · check-in aperto\./);
  assert.doesNotMatch(r.testo, /Ryanair/);
  assert.equal(r.breve, "✈️ Domani Wizz Air W4 6803 alle 19:30");
});
