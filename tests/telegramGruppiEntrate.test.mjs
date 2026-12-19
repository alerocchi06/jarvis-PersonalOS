// Due piccoli difetti trovati nella revisione del 9 dic 2026 (e verificati nel codice):
//  1. /oggi e /settimana rispondevano anche in un gruppo Telegram, con impegni, task e riepilogo: come le domande, solo in privato.
//  2. Un'entrata ("ho ricevuto 200 euro") faceva scattare le regole "se spendo..." pensate per le uscite.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const telegram = readFileSync(new URL("../app/api/telegram/webhook/route.js", import.meta.url), "utf8");
const capture = readFileSync(new URL("../lib/capture.js", import.meta.url), "utf8");

test("/oggi, /settimana, /umore, /peso e /spesa non rispondono nei gruppi", () => {
  for (const comando of ["settimana", "oggi", "umore", "peso", "spesa"]) {
    const inizio = telegram.indexOf(`/^\\/${comando}\\b/i.test(text.trim())) {`);
    assert.ok(inizio > 0, `non trovo il comando /${comando}`);
    assert.match(telegram.slice(inizio, inizio + 400), /if \(inGroup\) \{ await sendMessage\(chatId, notForGroup\); return; \}/, `/${comando} deve rifiutare i gruppi`);
  }
  const inizioAdd = telegram.indexOf("if (spesaAdd) {");
  assert.ok(inizioAdd > 0, "non trovo spesaAdd");
  assert.match(telegram.slice(inizioAdd, inizioAdd + 400), /if \(inGroup\) \{ await sendMessage\(chatId, notForGroup\); return; \}/, "/spesa <voce> deve rifiutare i gruppi");
});

test("un'entrata non fa scattare le regole delle spese", () => {
  const riga = capture.split("\n").find((l) => l.includes('eseguiAutomazioni({ tipo: "spesa"'));
  assert.ok(riga, "non trovo la chiamata alle regole delle spese");
  assert.match(riga, /tipoFinanza !== "entrata"/);
});
