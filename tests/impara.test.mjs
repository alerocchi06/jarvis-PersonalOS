import { test } from "node:test";
import assert from "node:assert/strict";
import { buildImparaPrompt, parseFatto, giaNoto } from "../lib/impara.js";
import { looksFinancial } from "../lib/finanza.js";

test("il prompt porta domanda, risposta e quello che si sa già", () => {
  const p = buildImparaPrompt("Preferisco le mail corte", "Ok.", ["Marco è suo fratello"]);
  assert.match(p, /Preferisco le mail corte/);
  assert.match(p, /Già saputo[\s\S]*Marco è suo fratello/);
  assert.doesNotMatch(buildImparaPrompt("a", "b", []), /Già saputo/);
});

test("il fatto si legge dal JSON e si scarta se vuoto, lungo, un link o di soldi", () => {
  assert.equal(parseFatto('Ecco: {"fatto":"Mario preferisce le mail brevi"}'), "Mario preferisce le mail brevi");
  assert.equal(parseFatto('{"fatto":null}'), null);
  assert.equal(parseFatto("boh"), null);
  assert.equal(parseFatto('{"fatto":"corto"}'), null);
  assert.equal(parseFatto(`{"fatto":"${"a".repeat(200)}"}`), null);
  assert.equal(parseFatto('{"fatto":"Mario guarda https://x.it ogni giorno"}'), null);
  assert.equal(parseFatto('{"fatto":"Mario paga 500 euro di affitto"}', looksFinancial), null);
});

test("una cosa già nota (anche scritta un po' diversa) non si ripropone", () => {
  assert.equal(giaNoto("Marco è suo fratello", ["marco è suo fratello."]), true);
  assert.equal(giaNoto("Marco è suo fratello", ["Anna è sua sorella"]), false);
  assert.equal(giaNoto("Mario studia ingegneria", ["Mario studia ingegneria a Roma"]), true);
  assert.equal(giaNoto("x", []), false);
});

test("note di soldi o di salute non finiscono nella richiesta all'AI gratuita", () => {
  const p = buildImparaPrompt("Preferisco studiare la mattina", "Ok.", ["Marco gli deve 50 euro", "peso 72 kg", "prende la medicina alle 8", "Marco è suo fratello"]);
  assert.match(p, /Marco è suo fratello/);
  assert.doesNotMatch(p, /50 euro|72 kg|medicina/);
});
