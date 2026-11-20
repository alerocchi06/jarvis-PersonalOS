import { test } from "node:test";
import assert from "node:assert/strict";
import { sqlMessaggi, normalizzaNumero, dataMsDaApple, statsPerContatto, validaStats, fraseContatto } from "../lib/messaggiMac.js";

const APPLE = 978307200;
const ns = (ms) => (ms / 1000 - APPLE) * 1e9;
const ADESSO = Date.UTC(2026, 10, 12, 12, 0);
const min = (n) => n * 60000;

test("la richiesta ai Messaggi non chiede mai il testo", () => {
  const sql = sqlMessaggi();
  assert.ok(!/\btext\b|attributedBody|cache_has_attachments/i.test(sql));
  assert.match(sql, /m\.date/);
  assert.match(sql, /m\.is_from_me/);
});

test("i numeri si portano alla stessa forma", () => {
  assert.equal(normalizzaNumero("+39 333 123 4567"), "+393331234567");
  assert.equal(normalizzaNumero("333-1234567"), "+393331234567");
  assert.equal(normalizzaNumero("0039 333 1234567"), "+393331234567");
  assert.equal(normalizzaNumero("persona@example.com"), null);
  assert.equal(normalizzaNumero("12345"), null);
  assert.equal(normalizzaNumero(null), null);
});

test("la data dei Messaggi diventa una data normale", () => {
  assert.equal(dataMsDaApple(ns(ADESSO)), ADESSO);
  assert.equal(dataMsDaApple((ADESSO / 1000 - APPLE)), ADESSO); // versione vecchia: in secondi
  assert.equal(dataMsDaApple(0), null);
});

test("ultimo scambio, quanti messaggi e tempo medio di risposta", () => {
  const n = "+39 333 1234567";
  const righe = [
    { data: ns(ADESSO - min(60)), io: 0, numero: n },   // lei scrive
    { data: ns(ADESSO - min(56)), io: 1, numero: n },   // rispondi dopo 4 min
    { data: ns(ADESSO - min(30)), io: 0, numero: n },   // lei scrive di nuovo
    { data: ns(ADESSO - min(20)), io: 1, numero: n },   // dopo 10 min
    { data: ns(ADESSO - min(10)), io: 0, numero: n },   // ultimo: suo, senza risposta
  ];
  const [s] = statsPerContatto(righe, ADESSO);
  assert.equal(s.numero, "+393331234567");
  assert.equal(s.scambi, 5);
  assert.equal(s.ultimoDaMe, false);
  assert.equal(s.rispostaMediaMin, 7);
  assert.equal(s.ultimoAt, new Date(ADESSO - min(10)).toISOString());
});

test("più messaggi di fila di lei contano come una sola attesa; le risposte dopo mezza giornata no", () => {
  const n = "+393331234567";
  const righe = [
    { data: ns(ADESSO - min(100)), io: 0, numero: n },
    { data: ns(ADESSO - min(98)), io: 0, numero: n },
    { data: ns(ADESSO - min(96)), io: 1, numero: n }, // 4 min dal primo
    { data: ns(ADESSO - 3 * 86400000), io: 0, numero: "+393339999999" },
    { data: ns(ADESSO - 2 * 86400000), io: 1, numero: "+393339999999" }, // un giorno: non è una risposta
  ];
  const stats = statsPerContatto(righe, ADESSO);
  assert.equal(stats.find((s) => s.numero === n).rispostaMediaMin, 4);
  assert.equal(stats.find((s) => s.numero === "+393339999999").rispostaMediaMin, null);
});

test("i messaggi fuori finestra, le email e il futuro lontano si scartano", () => {
  const righe = [
    { data: ns(ADESSO - 40 * 86400000), io: 0, numero: "+393331234567" },
    { data: ns(ADESSO - min(5)), io: 0, numero: "qualcuno@example.com" },
    { data: ns(ADESSO + 5 * 86400000), io: 0, numero: "+393331234567" },
  ];
  assert.deepEqual(statsPerContatto(righe, ADESSO), []);
});

test("il server accetta solo la forma giusta", () => {
  const ok = validaStats({ contatti: [
    { numero: "333 1234567", ultimoAt: "2026-11-12T10:00:00Z", ultimoDaMe: true, scambi: 12, rispostaMediaMin: 4 },
    { numero: "x@example.com", ultimoAt: "2026-11-12T10:00:00Z", scambi: 1 },
    { numero: "+393331234567", ultimoAt: "non-una-data", scambi: 1 },
    { numero: "+393331234568", ultimoAt: "2026-11-12T10:00:00Z", scambi: -4, rispostaMediaMin: 99999, testo: "ciao" },
  ] });
  assert.equal(ok.length, 2);
  assert.equal(ok[0].numero, "+393331234567");
  assert.equal(ok[1].scambi, 0);
  assert.equal(ok[1].rispostaMediaMin, null);
  assert.ok(!("testo" in ok[1]));
  assert.deepEqual(validaStats(null), []);
});

test("la frase per la scheda di una persona", () => {
  const f = fraseContatto({ ultimoAt: new Date(ADESSO - 86400000).toISOString(), ultimoDaMe: false, rispostaMediaMin: 4 }, ADESSO);
  assert.equal(f, "ultimo messaggio ieri (scritto da lei/lui) · rispondi in ~4 min");
  assert.equal(fraseContatto(null), "");
});
