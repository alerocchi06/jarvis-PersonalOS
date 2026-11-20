import { test } from "node:test";
import assert from "node:assert/strict";
import { serieDi, serieMigliore, stima1RM, allenamentiPerGiorno, settimanaCorrente, topEsercizi, progressoEsercizio, statiRecord, riepilogoSettimana, distribuzioneMuscoli } from "../lib/palestraVista.js";

const legs = { id: 36658541, titolo: "legs", volume: 9150, minuti: 67 };
const rows = [
  { date: "2026-11-09", workouts: [{ exercise: "Sled 45° Leg Wide Press", sets: 3, reps: 10, weight: 150, at: "2026-11-09T17:00:00.000Z" }] },
  { date: "2026-11-11", workouts: [
    { exercise: "Sled 45° Leg Wide Press", sets: 3, reps: 8, weight: 200, serie: [{ reps: 10, weight: 120 }, { reps: 10, weight: 170 }, { reps: 8, weight: 200 }], allenamento: legs, at: "2026-11-11T17:50:47.000Z" },
    { exercise: "Back Extension", sets: 2, reps: 10, weight: null, serie: [{ reps: 10, weight: null }, { reps: 10, weight: null }], allenamento: legs, at: "2026-11-11T17:50:47.001Z" },
    { exercise: "Curl", sets: 3, reps: 10, weight: 12, at: "2026-11-11T20:00:00.000Z" },
  ] },
];

test("serieDi: le serie vere di Lyfta, o N serie uguali per le voci a mano", () => {
  assert.deepEqual(serieDi(rows[1].workouts[0]), [{ reps: 10, peso: 120 }, { reps: 10, peso: 170 }, { reps: 8, peso: 200 }]);
  assert.deepEqual(serieDi(rows[0].workouts[0]), [{ reps: 10, peso: 150 }, { reps: 10, peso: 150 }, { reps: 10, peso: 150 }]);
  assert.deepEqual(serieDi(rows[1].workouts[1]).map((s) => s.peso), [null, null]);
});

test("serieMigliore e stima1RM", () => {
  assert.deepEqual(serieMigliore([{ reps: 10, peso: 120 }, { reps: 8, peso: 200 }, { reps: 12, peso: 200 }]), { reps: 12, peso: 200 });
  assert.equal(stima1RM(200, 8), 253);
  assert.equal(stima1RM(null, 8), null);
  assert.equal(stima1RM(100, 0), null);
});

test("allenamentiPerGiorno: una scheda per allenamento, il più recente prima, voci a mano a parte", () => {
  const g = allenamentiPerGiorno(rows);
  assert.equal(g.length, 3);
  const legsCard = g.find((x) => x.id === 36658541);
  assert.equal(legsCard.titolo, "legs");
  assert.equal(legsCard.volume, 9150);
  assert.equal(legsCard.minuti, 67);
  assert.equal(legsCard.serieTot, 5);
  assert.equal(legsCard.voci.length, 2);
  const manuale = g.find((x) => x.data === "2026-11-11" && x.id === null);
  assert.equal(manuale.titolo, "Allenamento");
  assert.equal(manuale.volume, 360);   // 3 × 10 × 12
  assert.deepEqual(g.map((x) => x.data), ["2026-11-11", "2026-11-11", "2026-11-09"]);
});

test("settimanaCorrente: da lunedì, con i giorni allenati e quello in programma", () => {
  // 2026-11-11 è un mercoledì: la settimana va da lunedì 9 a domenica 15
  const s = settimanaCorrente(rows, "2026-11-11", "2026-11-13");
  assert.deepEqual(s.giorni.map((x) => x.data), ["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15"]);
  assert.deepEqual(s.giorni.map((x) => x.lettera), ["L", "M", "M", "G", "V", "S", "D"]);
  assert.deepEqual(s.giorni.map((x) => x.fatto), [true, false, true, false, false, false, false]);
  assert.equal(s.fatti, 2);
  assert.equal(s.giorni[2].oggi, true);
  assert.equal(s.giorni[4].programmato, true);
  // di domenica la settimana è ancora quella che finisce oggi
  assert.equal(settimanaCorrente(rows, "2026-11-15").giorni[0].data, "2026-11-09");
});

test("topEsercizi e progressoEsercizio", () => {
  assert.equal(topEsercizi(rows)[0].nome, "Sled 45° Leg Wide Press");
  assert.equal(topEsercizi(rows)[0].volte, 2);
  const p = progressoEsercizio(rows, "sled 45° leg wide press");
  assert.deepEqual(p.sessioni.map((s) => [s.data, s.migliore.peso, s.serie]), [["2026-11-09", 150, 3], ["2026-11-11", 200, 3]]);
  assert.deepEqual(p.record, { reps: 8, peso: 200, data: "2026-11-11" });
  assert.equal(p.rm, 253);
  assert.deepEqual(progressoEsercizio(rows, "boh"), { sessioni: [], record: null, rm: null });
});

test("statiRecord: la prima volta è 'nuovo', meglio di prima è 'record', uguale o peggio niente", () => {
  const dati = [
    { date: "2026-11-02", workouts: [{ exercise: "Panca", sets: 3, reps: 8, weight: 60, at: "2026-11-02T17:00:00.000Z" }] },
    { date: "2026-11-05", workouts: [{ exercise: "Panca", sets: 3, reps: 8, weight: 65, at: "2026-11-05T17:00:00.000Z" }] },
    { date: "2026-11-09", workouts: [{ exercise: "Panca", sets: 3, reps: 8, weight: 60, at: "2026-11-09T17:00:00.000Z" }, { exercise: "Dip", sets: 3, reps: 10, weight: null, at: "2026-11-09T17:10:00.000Z" }] },
  ];
  const st = statiRecord(dati);
  assert.equal(st.get("2026-11-02|2026-11-02T17:00:00.000Z|Panca"), "nuovo");
  assert.equal(st.get("2026-11-05|2026-11-05T17:00:00.000Z|Panca"), "record");
  assert.equal(st.get("2026-11-09|2026-11-09T17:00:00.000Z|Panca"), null);
  assert.equal(st.get("2026-11-09|2026-11-09T17:10:00.000Z|Dip"), "nuovo");
  // nelle schede: i record si contano
  const schede = allenamentiPerGiorno(dati);
  assert.equal(schede.find((x) => x.data === "2026-11-05").records, 1);
  assert.equal(schede.find((x) => x.data === "2026-11-02").records, 0);
  assert.equal(schede.find((x) => x.data === "2026-11-05").voci[0].stato, "record");
});

test("riepilogoSettimana: somma allenamenti, volume, tempo e serie dei soli giorni della settimana", () => {
  const sett = settimanaCorrente(rows, "2026-11-11");
  const r = riepilogoSettimana(allenamentiPerGiorno(rows), sett);
  assert.equal(r.allenamenti, 3);
  assert.equal(r.minuti, 67);
  assert.equal(r.volume, 9150 + 360 + 4500);   // legs (Lyfta) + curl a mano + sled del 9 novembre (3 × 10 × 150)
  assert.equal(r.serie, 5 + 3 + 3);
  assert.deepEqual(riepilogoSettimana([], sett), { allenamenti: 0, volume: 0, minuti: 0, serie: 0 });
});

test("distribuzioneMuscoli: serie per gruppo negli ultimi giorni, con la quota", () => {
  const dati = [
    { date: "2026-11-11", workouts: [
      { exercise: "Sled", sets: 3, reps: 8, weight: 200, gruppo: "Quadricipiti", serie: [{ reps: 10, weight: 120 }, { reps: 10, weight: 170 }, { reps: 8, weight: 200 }] },
      { exercise: "Calf", sets: 2, reps: 10, weight: 65, gruppo: "Polpacci" },
      { exercise: "Curl", sets: 3, reps: 10, weight: 12 },
    ] },
    { date: "2026-09-01", workouts: [{ exercise: "Panca", sets: 5, reps: 5, weight: 80, gruppo: "Petto" }] },
  ];
  const d = distribuzioneMuscoli(dati, "2026-11-13", 30);
  assert.deepEqual(d, [{ gruppo: "Quadricipiti", serie: 3, perc: 60 }, { gruppo: "Polpacci", serie: 2, perc: 40 }]);   // la panca di settembre è fuori finestra, il curl senza gruppo non conta
  assert.deepEqual(distribuzioneMuscoli([], "2026-11-13"), []);
});
