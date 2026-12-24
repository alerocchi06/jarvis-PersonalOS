import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("jarvis-mausbot carica correzioni esami per Archimede anche sul percorso OpenCode", () => {
  const src = readFileSync(new URL("../mac-companion/jarvis-mausbot.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /if\s*\(richiestaPianoLocale\(testo\)\)\s*correzioni\s*=\s*memoria\.leggi\(\)/);
  assert.match(src, /correzioni\s*=\s*memoria\.leggi\(\)/);
});

test("casaMusica ha un tetto di iterazioni sul while e riallinea il cursore dopo pausa", () => {
  const src = readFileSync(new URL("../lib/casaMusica.js", import.meta.url), "utf8");
  assert.match(src, /giri\s*<\s*8/);
  assert.match(src, /prossima\s*<\s*ctx\.currentTime/);
});

test("telegram webhook consuma la bozza email prima di sendEmail (anti doppio invio)", () => {
  const src = readFileSync(new URL("../app/api/telegram/webhook/route.js", import.meta.url), "utf8");
  const idxSendBlock = src.indexOf('if (param1 === "send")');
  assert.ok(idxSendBlock > 0);
  const block = src.slice(idxSendBlock, idxSendBlock + 600);
  assert.ok(block.indexOf("deleteEmailDraft(draftId)") < block.indexOf("sendEmail("), "deleteEmailDraft deve precedere sendEmail");
});

test("useWeather evita undefined === undefined quando zona manca", () => {
  const src = readFileSync(new URL("../lib/useWeather.js", import.meta.url), "utf8");
  assert.match(src, /risultato\s*&&\s*zona\s*&&\s*risultato\.zona\s*===\s*zona/);
});
