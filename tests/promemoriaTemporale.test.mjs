// Prove del motore promemoria a orario e relativi a eventi in calendario (dic 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  estraiPromemoriaRelativo,
  estraiPromemoriaAssoluto,
  calcolaPromemoria,
  promemoriaDaInviare,
} from "../lib/promemoriaTemporale.js";

test("estraiPromemoriaRelativo riconosce il caso reale della patente e le forme inverse", () => {
  const r1 = estraiPromemoriaRelativo("ricordarmi 1 ora prima di andare a fare la prossima lezione della patente, di andare a pagare le lezioni");
  assert.ok(r1);
  assert.equal(r1.anticipoMinuti, 60);
  assert.match(r1.riferimento, /lezione della patente/i);
  assert.match(r1.cosa, /pagare le lezioni/i);

  const r2 = estraiPromemoriaRelativo("ricordami di portare la tessera 30 minuti prima del dentista");
  assert.ok(r2);
  assert.equal(r2.anticipoMinuti, 30);
  assert.equal(r2.riferimento, "dentista");
  assert.equal(r2.cosa, "portare la tessera");

  const r3 = estraiPromemoriaRelativo("avvisami il giorno prima dell'esame di Fisica di stampare i fogli");
  assert.ok(r3);
  assert.equal(r3.anticipoMinuti, 1440);
  assert.match(r3.riferimento, /esame di Fisica/i);
  assert.equal(r3.cosa, "stampare i fogli");

  assert.equal(estraiPromemoriaRelativo("devo comprare il latte"), null);
});

test("calcolaPromemoria collega 'lezione della patente' a 'lezione di guida moto' (sinonimi) e calcola 1 ora prima", () => {
  const adessoMs = Date.parse("2026-12-24T15:00:00+01:00");
  const eventi = [
    { id: "ev-passato", title: "lezione di guida moto", start: "2026-12-21T15:00:00+01:00" },
    { id: "ev-futuro", title: "lezione di guida moto (tessera 64)", start: "2026-12-28T15:00:00+01:00" },
  ];
  const res = calcolaPromemoria(
    "ricordarmi 1 ora prima di andare a fare la prossima lezione della patente, di andare a pagare le lezioni",
    { eventi, adessoMs }
  );
  assert.equal(res.riconosciuto, true);
  assert.equal(res.ok, true);
  assert.equal(Date.parse(res.startIso), Date.parse("2026-12-28T14:00:00+01:00"));
  assert.equal(res.eventoCollegato, "lezione di guida moto (tessera 64)");
  assert.match(res.conferma, /Promemoria impostato/);
});

test("calcolaPromemoria avvisa chiaramente se l'evento non è in calendario o se l'orario è già passato", () => {
  const adessoMs = Date.parse("2026-12-24T15:00:00+01:00");
  const mancante = calcolaPromemoria("ricordami 1 ora prima della prossima lezione della patente di pagare", { eventi: [], adessoMs });
  assert.equal(mancante.riconosciuto, true);
  assert.equal(mancante.ok, false);
  assert.equal(mancante.motivo, "evento_non_trovato");

  const troppoTardi = calcolaPromemoria("ricordami 2 ore prima del dentista di portare la tessera", {
    eventi: [{ id: "d1", title: "Dentista", start: "2026-12-24T16:00:00+01:00" }],
    adessoMs,
  });
  assert.equal(troppoTardi.ok, false);
  assert.equal(troppoTardi.motivo, "orario_passato");
});

test("estraiPromemoriaAssoluto gestisce 'tra X minuti' e 'domani alle HH:MM'", () => {
  const adessoMs = Date.parse("2026-12-24T15:00:00+01:00");
  const tra = estraiPromemoriaAssoluto("ricordami tra 45 minuti di spegnere il forno", adessoMs);
  assert.ok(tra);
  assert.equal(Date.parse(tra.startIso), adessoMs + 45 * 60_000);
  assert.equal(tra.cosa, "spegnere il forno");

  const domani = estraiPromemoriaAssoluto("ricordami domani alle 10:30 di chiamare Marco", adessoMs);
  assert.ok(domani);
  assert.equal(Date.parse(domani.startIso), Date.parse("2026-12-25T10:30:00+01:00"));
  assert.equal(domani.cosa, "chiamare Marco");

  const soloOra = estraiPromemoriaAssoluto("ricordami alle 18 di pagare la bolletta", adessoMs);
  assert.ok(soloOra);
  assert.equal(Date.parse(soloOra.startIso), Date.parse("2026-12-24T18:00:00+01:00"));
  assert.equal(soloOra.cosa, "pagare la bolletta");

  // Orario già passato oggi → scivola a domani
  const passata = estraiPromemoriaAssoluto("ricordami alle 9 di prendere le chiavi", adessoMs);
  assert.ok(passata);
  assert.equal(Date.parse(passata.startIso), Date.parse("2026-12-25T09:00:00+01:00"));

  // Ordine inverso
  const invTra = estraiPromemoriaAssoluto("ricordami di spegnere il forno tra mezz'ora", adessoMs);
  assert.ok(invTra);
  assert.equal(Date.parse(invTra.startIso), adessoMs + 30 * 60_000);
  assert.equal(invTra.cosa, "spegnere il forno");

  const invOra = estraiPromemoriaAssoluto("ricordami di mandare il file domani alle 9:15", adessoMs);
  assert.ok(invOra);
  assert.equal(Date.parse(invOra.startIso), Date.parse("2026-12-25T09:15:00+01:00"));
  assert.equal(invOra.cosa, "mandare il file");
});

test("promemoriaDaInviare filtra solo i promemoria scaduti e non ancora notificati", () => {
  const adessoMs = Date.parse("2026-12-28T14:05:00+01:00");
  const lista = [
    { id: "p1", source: "promemoria", title: "⏰ Promemoria: pagare", start: "2026-12-28T14:00:00+01:00" },
    { id: "p2", source: "promemoria", title: "⏰ Promemoria: già mandato", start: "2026-12-28T14:00:00+01:00" },
    { id: "p3", source: "promemoria", title: "⏰ Promemoria: futuro", start: "2026-12-28T16:00:00+01:00" },
    { id: "e1", source: "manuale", title: "Riunione", start: "2026-12-28T14:00:00+01:00" },
  ];
  const daMandare = promemoriaDaInviare(lista, new Set(["promemoria:p2"]), adessoMs);
  assert.equal(daMandare.length, 1);
  assert.equal(daMandare[0].id, "p1");
});
