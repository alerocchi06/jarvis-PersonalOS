// Revisione del 9 dic 2026: se il saldo di un conto non si legge, la somma degli altri non deve finire nel patrimonio.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../lib/bank.js", import.meta.url), "utf8");

test("un saldo non letto non aggiorna il patrimonio", () => {
  assert.match(src, /if \(!balRes\) saldoIncompleto = true/);
  assert.match(src, /const saldoAffidabile = hasEur && !saldoIncompleto/);
  assert.match(src, /if \(saldoAffidabile\) next = applyBankBalance\(/);
  assert.doesNotMatch(src, /if \(hasEur\) next = applyBankBalance/);
});
