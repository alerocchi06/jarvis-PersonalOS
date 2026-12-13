import { test } from "node:test";
import assert from "node:assert/strict";
import { giorniDelViaggio, programmaPerGiorno, totaleSpese, statoBudget, etichettaMeteo, previsioneViaggio, nuovaVoce, MAX_GIORNI } from "../lib/viaggio.js";

test("i giorni del viaggio: intervallo, un solo giorno, senza date, al massimo 31", () => {
  assert.deepEqual(giorniDelViaggio("2026-12-30", "2027-01-02"), ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  assert.deepEqual(giorniDelViaggio("2026-12-30", null), ["2026-12-30"]);
  assert.deepEqual(giorniDelViaggio(null, null), []);
  assert.deepEqual(giorniDelViaggio("2026-12-30", "2026-12-01"), ["2026-12-30"]);        // fine prima dell'inizio: solo l'inizio
  assert.equal(giorniDelViaggio("2026-01-01", "2026-12-31").length, MAX_GIORNI);
});

test("il programma per giorno, in ordine di ora; le voci fuori date non spariscono", () => {
  const giorni = ["2026-12-01", "2026-12-02"];
  const r = programmaPerGiorno([
    { id: "a", giorno: "2026-12-01", ora: "15:00", testo: "Museo" },
    { id: "b", giorno: "2026-12-01", ora: "09:00", testo: "Colazione" },
    { id: "c", giorno: "2026-12-01", ora: null, testo: "Passeggiata" },
    { id: "d", giorno: "2026-12-09", ora: "10:00", testo: "Fuori date" },
  ], giorni);
  assert.deepEqual(r.giorni[0].voci.map((v) => v.id), ["b", "a", "c"]);
  assert.deepEqual(r.giorni[1].voci, []);
  assert.deepEqual(r.altri.map((v) => v.id), ["d"]);
});

test("il budget contro le spese: ok, attenzione, sforato, senza budget", () => {
  const spese = [{ importo: 120.5 }, { importo: "79,5" }, { importo: 0 }];
  assert.equal(totaleSpese(spese), 120.5 + 0);                    // "79,5" con virgola non è un numero: non si somma
  assert.deepEqual(statoBudget(1000, [{ importo: 300 }]), { speso: 300, resta: 700, perc: 0.3, stato: "ok" });
  assert.equal(statoBudget(1000, [{ importo: 850 }]).stato, "attenzione");
  const s = statoBudget(1000, [{ importo: 1100 }]);
  assert.equal(s.stato, "sforato");
  assert.equal(s.resta, -100);
  assert.equal(statoBudget(null, [{ importo: 5 }]).stato, "nessun-budget");
});

test("il meteo in parole e la previsione per i giorni del viaggio", () => {
  assert.equal(etichettaMeteo(0), "sereno");
  assert.equal(etichettaMeteo(63), "pioggia");
  assert.equal(etichettaMeteo(95), "temporale");
  assert.equal(etichettaMeteo(999), "variabile");
  const daily = { time: ["2026-12-01", "2026-12-02", "2026-12-03"], weather_code: [0, 61, 3], temperature_2m_max: [12.4, 9.6, 8], temperature_2m_min: [4, 3.2, 2], precipitation_probability_max: [5, 80, 20] };
  const p = previsioneViaggio(daily, ["2026-12-02", "2026-12-03", "2026-12-20"]);
  assert.deepEqual(p.map((x) => [x.giorno, x.parola, x.max, x.min, x.pioggia]), [["2026-12-02", "pioggia", 10, 3, 80], ["2026-12-03", "coperto", 8, 2, 20]]);
  assert.deepEqual(previsioneViaggio(null, ["2026-12-02"]), []);
});

test("le voci nuove si ripuliscono; quelle non valide sono null", () => {
  assert.equal(nuovaVoce("programma", { giorno: "2026-12-01", ora: "9:00", testo: "  Museo  " }).ora, null);   // ora scritta male: nessuna ora
  assert.equal(nuovaVoce("programma", { giorno: "2026-12-01", ora: "09:30", testo: "Museo" }).ora, "09:30");
  assert.equal(nuovaVoce("programma", { giorno: "boh", testo: "x" }), null);
  const p = nuovaVoce("prenotazione", { tipo: "volo", titolo: "FCO → LHR", codice: " AB12CD " });
  assert.equal(p.codice, "AB12CD");
  const pv = nuovaVoce("prenotazione", { tipo: "volo", titolo: "TRN → CTA", codice: "ZX9K2P", data: "2026-12-20", numeroVolo: "W46123", ora: "15:00", terminal: "t1", postoSelezionato: false });
  assert.equal(pv.volo.compagnia, "Wizz Air");
  assert.equal(pv.volo.numeroVolo, "W4 6123");
  assert.equal(pv.volo.terminal, "Terminal 1");
  assert.equal(pv.volo.postoSelezionato, false);
  assert.equal(nuovaVoce("prenotazione", { tipo: "strano", titolo: "X" }).tipo, "altro");
  assert.equal(nuovaVoce("spesa", { testo: "Cena", importo: "45,5" }).importo, 45.5);
  assert.equal(nuovaVoce("spesa", { testo: "Cena", importo: -3 }), null);
  assert.equal(nuovaVoce("diario", { data: "2026-12-01", testo: "Bellissimo" }).testo, "Bellissimo");
  assert.equal(nuovaVoce("altro", {}), null);
});
