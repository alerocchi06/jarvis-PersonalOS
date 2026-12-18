import test from "node:test";
import assert from "node:assert/strict";
import {
  LIVELLI_INIZIATIVA,
  giornoSuccessivo,
  calcolaSilenzioFino,
  eventoInCorso,
  statoSilenzio,
  suggerimentiIniziativa,
  normalizzaStatoIniziativa,
  leggiStatoIniziativa,
  salvaStatoIniziativa,
} from "../lib/iniziativa.js";
import { getHourOf, getDateKey } from "../lib/date.js";

test("giornoSuccessivo gestisce fine mese, fine anno, bisestile e input mancante", () => {
  assert.equal(giornoSuccessivo("2026-01-31"), "2026-02-01");
  assert.equal(giornoSuccessivo("2026-02-28"), "2026-03-01");
  assert.equal(giornoSuccessivo("2028-02-28"), "2028-02-29");
  assert.equal(giornoSuccessivo("2026-12-31"), "2027-01-01");
  assert.equal(giornoSuccessivo(""), null);
  assert.equal(giornoSuccessivo(null), null);
  assert.equal(giornoSuccessivo("non-una-data"), null);
});

test("calcolaSilenzioFino calcola 2h e domani alle 08:00 italiane (inverno ed estate)", () => {
  const adesso = Date.parse("2026-12-18T12:00:00Z");
  assert.equal(calcolaSilenzioFino("2h", adesso, "2026-12-18"), adesso + 2 * 3600000);

  const domaniInv = calcolaSilenzioFino("domani", adesso, "2026-12-18");
  assert.equal(getDateKey(new Date(domaniInv)), "2026-12-19");
  assert.equal(getHourOf(new Date(domaniInv)), 8);

  const domaniEst = calcolaSilenzioFino("domani", Date.parse("2026-07-15T12:00:00Z"), "2026-07-15");
  assert.equal(getDateKey(new Date(domaniEst)), "2026-07-16");
  assert.equal(getHourOf(new Date(domaniEst)), 8);

  assert.equal(calcolaSilenzioFino("domani", adesso, null), null);
  assert.equal(calcolaSilenzioFino("sconosciuto", adesso, "2026-12-18"), null);
});

test("statoSilenzio rispetta spento, manuale, notte, lezione e impegno in corso", () => {
  const baseMs = Date.parse("2026-12-18T14:30:00+01:00");

  assert.equal(statoSilenzio({ livello: "spento", ora: 14, adessoMs: baseMs }).motivo, "spento");
  assert.equal(statoSilenzio({ livello: "normale", silenzioFino: baseMs + 60000, ora: 14, adessoMs: baseMs }).motivo, "manuale");
  assert.equal(statoSilenzio({ livello: "normale", silenzioFino: baseMs - 1000, ora: 14, adessoMs: baseMs }).silenzioso, false);

  assert.equal(statoSilenzio({ livello: "normale", ora: 22, adessoMs: baseMs }).motivo, "notte");
  assert.equal(statoSilenzio({ livello: "normale", ora: 6, adessoMs: baseMs }).motivo, "notte");
  assert.equal(statoSilenzio({ livello: "normale", ora: 7, adessoMs: baseMs }).silenzioso, false);

  assert.equal(statoSilenzio({ livello: "normale", ora: 10, adessoMs: baseMs, lezione: { stato: "adesso" } }).motivo, "lezione");
  assert.equal(statoSilenzio({ livello: "normale", ora: 10, adessoMs: baseMs, lezione: { stato: "prossima" } }).silenzioso, false);

  const eventi = [
    { id: "1", title: "Tutto il giorno", start: "2026-12-18T00:00:00+01:00", allDay: true },
    { id: "2", title: "Riunione", start: "2026-12-18T14:00:00+01:00", end: "2026-12-18T15:00:00+01:00" },
  ];
  assert.equal(eventoInCorso(eventi, baseMs)?.id, "2");
  assert.equal(statoSilenzio({ livello: "normale", ora: 14, adessoMs: baseMs, eventiOggi: eventi }).motivo, "impegno");

  // Evento senza end: dura 45 min di default
  const senzaFine = [{ id: "3", title: "Chiamata", start: "2026-12-18T14:00:00+01:00" }];
  assert.equal(eventoInCorso(senzaFine, Date.parse("2026-12-18T14:30:00+01:00"))?.id, "3");
  assert.equal(eventoInCorso(senzaFine, Date.parse("2026-12-18T14:50:00+01:00")), null);
});

test("suggerimentiIniziativa rispetta i 3 livelli, privacy, chiusura giornaliera e input vuoti", () => {
  assert.deepEqual(LIVELLI_INIZIATIVA, ["poco", "normale", "spento"]);

  // Argomento non passato / vuoto: nessun crash, nessun suggerimento inventato
  const vuoto = suggerimentiIniziativa();
  assert.equal(vuoto.silenzio.silenzioso, false);
  assert.deepEqual(vuoto.suggerimenti, []);

  const baseMs = Date.parse("2026-12-18T15:00:00+01:00");
  const contesto = {
    oggi: "2026-12-18",
    ora: 15,
    adessoMs: baseMs,
    fase: "pomeriggio",
    meteo: { rainHour: 17 },
    ritardo: 2,
    carte: 8,
    acqua: { valore: 1, obiettivo: 8 },
    eventiOggi: [{ id: "ev1", title: "Dentista", start: "2026-12-18T15:30:00+01:00", end: "2026-12-18T16:15:00+01:00" }],
    soloOra: () => "15:30",
  };

  // Livello normale: fino a 2 suggerimenti
  const resNormale = suggerimentiIniziativa({ ...contesto, livello: "normale" });
  assert.equal(resNormale.silenzio.silenzioso, false);
  assert.equal(resNormale.suggerimenti.length, 2);
  assert.ok(resNormale.suggerimenti[0].testo.includes("Dentista"));

  // Livello poco: massimo 1 suggerimento e solo alta priorità
  const resPoco = suggerimentiIniziativa({ ...contesto, livello: "poco" });
  assert.equal(resPoco.suggerimenti.length, 1);

  // Con solo spunti leggeri (priorità 1): "poco" non disturba, "normale" sì
  const leggero = { oggi: "2026-12-18", ora: 16, adessoMs: baseMs, fase: "pomeriggio", acqua: { valore: 1, obiettivo: 8 }, carte: 6 };
  assert.equal(suggerimentiIniziativa({ ...leggero, livello: "poco" }).suggerimenti.length, 0);
  assert.equal(suggerimentiIniziativa({ ...leggero, livello: "normale" }).suggerimenti.length, 2);

  // Modalità privacy: nasconde acqua, pasto e abitudini
  const resPrivato = suggerimentiIniziativa({
    oggi: "2026-12-18",
    ora: 13,
    adessoMs: Date.parse("2026-12-18T13:00:00+01:00"),
    fase: "pranzo",
    livello: "normale",
    privato: true,
    pasto: { chiave: "pranzo", nome: "Pranzo", testo: "Pasta", fatto: false },
    acqua: { valore: 0, obiettivo: 8 },
  });
  assert.equal(resPrivato.suggerimenti.length, 0);

  // Chiusura di un suggerimento: sparisce e lascia spazio al successivo
  const primaChiave = resNormale.suggerimenti[0].chiave;
  const dopoChiusura = suggerimentiIniziativa({ ...contesto, livello: "normale", chiusi: [primaChiave] });
  assert.ok(dopoChiusura.suggerimenti.every((s) => s.chiave !== primaChiave));

  // In silenzio notturno o manuale: nessun suggerimento
  assert.deepEqual(suggerimentiIniziativa({ ...contesto, ora: 23 }).suggerimenti, []);
  assert.deepEqual(suggerimentiIniziativa({ ...contesto, silenzioFino: baseMs + 60000 }).suggerimenti, []);
});

test("persistenza locale resetta i chiusi al cambio giorno e regge dati corrotti", () => {
  const mem = new Map();
  const fakeStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };

  // Storage vuoto
  assert.deepEqual(leggiStatoIniziativa("2026-12-18", fakeStorage), {
    livello: "normale",
    silenzioFino: null,
    chiusiOggi: [],
    dataChiusi: "2026-12-18",
  });

  // Salvataggio e rilettura stesso giorno
  salvaStatoIniziativa({ livello: "poco", silenzioFino: 123456, chiusiOggi: ["a", "b"], dataChiusi: "2026-12-18" }, fakeStorage);
  assert.deepEqual(leggiStatoIniziativa("2026-12-18", fakeStorage), {
    livello: "poco",
    silenzioFino: 123456,
    chiusiOggi: ["a", "b"],
    dataChiusi: "2026-12-18",
  });

  // Cambio giorno: i chiusi di ieri si azzerano, il livello resta
  const domani = leggiStatoIniziativa("2026-12-19", fakeStorage);
  assert.equal(domani.livello, "poco");
  assert.deepEqual(domani.chiusiOggi, []);
  assert.equal(domani.dataChiusi, "2026-12-19");

  // JSON corrotto o livello invalido
  fakeStorage.setItem("jarvis:iniziativa:v1", "{rotto");
  assert.equal(leggiStatoIniziativa("2026-12-19", fakeStorage).livello, "normale");
  assert.equal(normalizzaStatoIniziativa({ livello: "inventato", silenzioFino: "x" }, "2026-12-19").livello, "normale");
});
