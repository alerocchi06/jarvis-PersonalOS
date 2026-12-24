import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { redactFinancial } from "../lib/finanza.js";

test("redactFinancial oscura anche stringhe sensibili dentro oggetti JSON (non solo array)", () => {
  const res = redactFinancial({
    content: [{
      type: "text",
      text: JSON.stringify({
        titolo: "Nota normale",
        dettaglio: "Ho speso 45 euro per il saldo del mutuo",
        salute: "Ho preso la medicina e peso 78 kg",
        nested: { campo: "IBAN IT60X0542811101000000123456" },
      }),
    }],
  });
  const out = JSON.parse(res.content[0].text);
  assert.equal(out.titolo, "Nota normale");
  assert.equal(out.dettaglio, "[contenuto riservato omesso]");
  assert.equal(out.salute, "[contenuto riservato omesso]");
  assert.equal(out.nested.campo, "[contenuto riservato omesso]");
  assert.match(out.nota_omessi, /3 elementi finanziari omessi/);
});

test("redactFinancial lascia intatti gli oggetti JSON senza dati sensibili", () => {
  const res = redactFinancial({
    content: [{ type: "text", text: JSON.stringify({ esame: "Fisica", cfu: 6, aula: "B" }) }],
  });
  const out = JSON.parse(res.content[0].text);
  assert.deepEqual(out, { esame: "Fisica", cfu: 6, aula: "B" });
});

test("mailDigestRun e mailUrgentiJob rispettano LOCAL_LLM_PRIVATE=1 prima di ripiegare su Anthropic", () => {
  const digest = readFileSync(new URL("../lib/mailDigestRun.js", import.meta.url), "utf8");
  const urgenti = readFileSync(new URL("../lib/mailUrgentiJob.js", import.meta.url), "utf8");
  assert.match(digest, /LOCAL_LLM_PRIVATE\s*===\s*"1"/);
  assert.match(urgenti, /LOCAL_LLM_PRIVATE\s*===\s*"1"/);
});

test("lyfta.js usa getDateKey/getTodayKey invece di toISOString().slice(0, 10)", () => {
  const src = readFileSync(new URL("../lib/lyfta.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /toISOString\(\)\.slice\(0,\s*10\)/);
  assert.match(src, /getTodayKey\(/);
  assert.match(src, /getDateKey\(/);
});
