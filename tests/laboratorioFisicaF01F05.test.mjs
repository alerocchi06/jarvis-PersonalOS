// Mark XVI (Blocco F · F01–F03, F05): pendolo, conversioni unità, controllo dimensionale e misura oscillazioni.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SCHEDA_PENDOLO,
  convertiLunghezzaInMetri,
  calcolaPeriodoPendolo,
  calcolaPeriodoDaOscillazioni,
  calibraGraficoDuePunti,
  esportaResocontoLaboratorio,
  importaResocontoLaboratorio,
} from "../lib/laboratorioFisica.js";

test("F01/F02: periodo del pendolo rispetta la tolleranza di 0,01 s sui tre casi noti (0,25 m, 1 m, 4 m)", () => {
  assert.match(SCHEDA_PENDOLO.formula, /2π/);
  const casi = [
    { L: 0.25, atteso: 1.00 },
    { L: 1.0, atteso: 2.01 },
    { L: 4.0, atteso: 4.01 },
  ];
  for (const { L, atteso } of casi) {
    const r = calcolaPeriodoPendolo({ lunghezza: L, unita: "m", gravita: 9.81 });
    assert.equal(r.ok, true);
    assert.equal(r.tipo, "calcolato");
    assert.ok(Math.abs(r.periodoSecondi - atteso) <= 0.01, `L=${L}: atteso ~${atteso}, ottenuto ${r.periodoSecondi}`);
  }
});

test("F03: converte 100 cm in 1 m e rifiuta lunghezza negativa, unità incompatibili o mancanti", () => {
  const cm = convertiLunghezzaInMetri(100, "cm");
  assert.equal(cm.ok, true);
  assert.equal(cm.metri, 1);

  const p100cm = calcolaPeriodoPendolo({ lunghezza: 100, unita: "cm", gravita: 9.81 });
  assert.equal(p100cm.ok, true);
  assert.ok(Math.abs(p100cm.periodoSecondi - 2.01) <= 0.01);

  const neg = calcolaPeriodoPendolo({ lunghezza: -1, unita: "m" });
  assert.equal(neg.ok, false);
  assert.equal(neg.motivo, "lunghezza_non_positiva");

  const secondi = calcolaPeriodoPendolo({ lunghezza: 2, unita: "s" });
  assert.equal(secondi.ok, false);
  assert.equal(secondi.motivo, "unita_incompatibile");

  const mancante = calcolaPeriodoPendolo({ lunghezza: 1, unita: "" });
  assert.equal(mancante.ok, false);
  assert.equal(mancante.motivo, "unita_mancante");
});

test("F05: calcola periodo misurato da N oscillazioni con incertezza esplicita senza forzare l'accordo", () => {
  const m = calcolaPeriodoDaOscillazioni({
    tempoSecondi: 20.05,
    cicli: 10,
    erroreMarcaturaSecondi: 0.05,
    periodoTeoricoSecondi: 2.006,
  });
  assert.equal(m.ok, true);
  assert.equal(m.tipo, "misurato");
  assert.equal(m.periodoSecondi, 2.005);
  assert.equal(m.incertezzaSecondi, 0.01);
  assert.equal(m.compatibileConTeorico, true);

  const discordante = calcolaPeriodoDaOscillazioni({
    tempoSecondi: 22.0,
    cicli: 10,
    erroreMarcaturaSecondi: 0.05,
    periodoTeoricoSecondi: 2.006,
  });
  assert.equal(discordante.compatibileConTeorico, false);
});

test("F04: calibrazione grafico a due punti recupera valori noti, segnala assi log/tagliati ed espone incertezza", () => {
  const cal = calibraGraficoDuePunti({
    asseX: { px1: 100, val1: 0, px2: 500, val2: 4 },
    asseY: { px1: 400, val1: 0, px2: 100, val2: 3 },
    puntiPixel: [{ px: 200, py: 250 }, { px: 300, py: 100 }],
    incertezzaPixel: 1,
  });
  assert.equal(cal.ok, true);
  assert.equal(cal.punti[0].x, 1);
  assert.equal(cal.punti[0].y, 1.5);
  assert.equal(cal.punti[1].x, 2);
  assert.equal(cal.punti[1].y, 3);
  assert.ok(cal.punti[0].incertezzaX > 0 && cal.punti[0].incertezzaY > 0);

  const logTagliato = calibraGraficoDuePunti({
    asseX: { px1: 0, val1: 1, px2: 100, val2: 100 },
    asseY: { px1: 0, val1: 10, px2: 100, val2: 20 },
    scalaX: "log",
    puntiPixel: [{ px: 50, py: 50 }],
  });
  assert.equal(logTagliato.ok, true);
  assert.ok(Math.abs(logTagliato.punti[0].x - 10) < 0.01);
  assert.ok(logTagliato.avvisi.length >= 2);
});

test("F07: esportazione e riapertura resoconto di laboratorio riproduce i tre esempi del pendolo", () => {
  const esempi = [0.25, 1, 4].map((L) => calcolaPeriodoPendolo({ lunghezza: L, unita: "m" }));
  const json = esportaResocontoLaboratorio({ esperimenti: esempi, note: "Prova Università" });
  const riletto = importaResocontoLaboratorio(json);
  assert.equal(riletto.ok, true);
  assert.equal(riletto.resoconto.esperimenti.length, 3);
  assert.equal(riletto.resoconto.note, "Prova Università");
  assert.equal(importaResocontoLaboratorio("{rotto").ok, false);
});
