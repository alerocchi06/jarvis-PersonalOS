import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell } from "../lib/csv.js";

// Una descrizione di spesa arriva da banca e catture (testo non fidato):
// aperta in Excel, una cella che inizia con = + - @ viene eseguita come formula.
test("una formula in una cella viene neutralizzata con un apice", () => {
  assert.equal(csvCell("=HYPERLINK(\"http://evil\")").startsWith("\"'="), true);
  assert.equal(csvCell("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(csvCell("+39 333 1234567"), "'+39 333 1234567");
});

test("un importo negativo (rimborso) resta un numero, senza apice", () => {
  assert.equal(csvCell("-5,00"), "-5,00");
  assert.equal(csvCell("12,50"), "12,50");
});

test("il testo normale passa invariato", () => {
  assert.equal(csvCell("Caffè"), "Caffè");
});

test("separatore, virgolette e a capo mettono la cella tra virgolette", () => {
  assert.equal(csvCell("pane; latte"), "\"pane; latte\"");
  assert.equal(csvCell("dice \"ciao\""), "\"dice \"\"ciao\"\"\"");
  assert.equal(csvCell("riga1\nriga2"), "\"riga1\nriga2\"");
});

test("null e undefined diventano una cella vuota", () => {
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(undefined), "");
});
