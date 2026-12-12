// Dove le entrate sono attive (Profilo3) un'entrata non è una spesa, e cancellarla non deve aggiungere soldi.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { groupByCategory } from "../lib/expenseCategories.js";
import { compilaDiario } from "../lib/diario.js";

const spese = [
  { description: "pizza", amount: 10, kind: "uscita" },
  { description: "pensione", amount: 900, kind: "entrata" },
];

test("le categorie contano solo le uscite", () => {
  const totale = groupByCategory(spese).reduce((s, c) => s + c.total, 0);
  assert.equal(totale, 10);
});

test("il diario non mette le entrate fra le spese", () => {
  const testo = JSON.stringify(compilaDiario({ data: "2026-12-08", spese }));
  assert.ok(!testo.includes("pensione"));
});

test("il tasto Elimina di Telegram usa la stessa cancellazione dell'app (con il segno giusto)", () => {
  const rotta = readFileSync(new URL("../app/api/telegram/webhook/route.js", import.meta.url), "utf8");
  assert.ok(rotta.includes("removeCaptureRecord("));
  assert.ok(!rotta.includes("applyNetWorthDelta"));
});
