import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import ExcelJS from "exceljs";
import { leggiTestoFile } from "../mac-companion/jarvis-docs.mjs";

test("Excel Mark XI: conserva coordinate con cella vuota in mezzo, cella iniziale vuota e date", async () => {
  const dir = mkdtempSync(join(tmpdir(), "jarvis-xlsx-"));
  try {
    const file = join(dir, "piano_esami.xlsx");
    const wb = new ExcelJS.Workbook();
    const sh = wb.addWorksheet("Piano Esami");
    sh.addRow(["Esame", "Voto", "Crediti", "Data"]);
    sh.addRow(["Fisica", null, 6, new Date(Date.UTC(2026, 0, 20))]);
    sh.addRow([null, 28, 10, new Date(Date.UTC(2026, 1, 14))]);
    sh.getCell("D2").numFmt = "dd/mm/yyyy";
    sh.getCell("D3").numFmt = "yyyy-mm-dd";
    await wb.xlsx.writeFile(file);

    const testo = await leggiTestoFile({ path: file, mtime: 101 });
    assert.match(testo, /--- Foglio: Piano Esami ---/);
    // Il 6 resta sotto Crediti (C2), mai spostato sotto Voto (B2)!
    assert.match(testo, /\[Riga 1\] A1: Esame \| B1: Voto \| C1: Crediti \| D1: Data/);
    assert.match(testo, /\[Riga 2\] A2: Fisica \| B2: — \| C2: 6 \| D2: 2026-01-20/);
    // Cella iniziale vuota conservata in A3
    assert.match(testo, /\[Riga 3\] A3: — \| B3: 28 \| C3: 10 \| D3: 2026-02-14/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Excel Mark XI: rispetta l'ordine dei fogli in workbook.xml anche se riordinati", async () => {
  const dir = mkdtempSync(join(tmpdir(), "jarvis-xlsx-order-"));
  try {
    const file = join(dir, "riordinati.xlsx");
    const wb = new ExcelJS.Workbook();
    const s1 = wb.addWorksheet("Primo");
    const s2 = wb.addWorksheet("Secondo");
    s1.addRow(["Foglio Uno"]);
    s2.addRow(["Foglio Due"]);
    // Riordina i fogli: Secondo prima di Primo
    s2.orderNo = 0;
    s1.orderNo = 1;
    await wb.xlsx.writeFile(file);

    const testo = await leggiTestoFile({ path: file, mtime: 102 });
    const posDue = testo.indexOf("--- Foglio: Secondo ---");
    const posUno = testo.indexOf("--- Foglio: Primo ---");
    assert.ok(posDue >= 0 && posUno >= 0, "entrambi i fogli devono essere presenti");
    assert.ok(posDue < posUno, "Secondo deve comparire prima di Primo");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Excel Mark XI: segnala esplicitamente i tagli oltre 12 fogli e 120 righe non vuote", async () => {
  const dir = mkdtempSync(join(tmpdir(), "jarvis-xlsx-limits-"));
  try {
    const fileRighe = join(dir, "molte_righe.xlsx");
    const wbR = new ExcelJS.Workbook();
    const sh = wbR.addWorksheet("Elenco");
    for (let i = 1; i <= 130; i++) sh.addRow([`Voce ${i}`, i]);
    await wbR.xlsx.writeFile(fileRighe);
    const outR = await leggiTestoFile({ path: fileRighe, mtime: 103 });
    assert.match(outR, /troncato.*120 righe non vuote su 130/i);

    const fileFogli = join(dir, "molti_fogli.xlsx");
    const wbF = new ExcelJS.Workbook();
    for (let i = 1; i <= 14; i++) {
      const f = wbF.addWorksheet(`F${i}`);
      f.addRow([`Dato ${i}`]);
    }
    await wbF.xlsx.writeFile(fileFogli);
    const outF = await leggiTestoFile({ path: fileFogli, mtime: 104 });
    assert.match(outF, /troncata.*12 fogli su 14/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Piano esami: cita le righe originali e separa dubbi e risultati", async () => {
  const { quadroEsami } = await import("../mac-companion/jarvis-docs.mjs");
  const quadro = quadroEsami([
    { nome: "piano.xlsx", testo: `--- Foglio: Primo ---
[Riga 4] A4: Voto | B4: Esame | C4: CFU
[Riga 7] A7: — | B7: Fisica | C7: 6
[Riga 8] A8: 28 | B8: Analisi I | C8: 10
[Riga 9] A9: Da sostenere | B9: Chimica | C9: 8
--- Foglio: Altro ---
[Riga 1] A1: 30 | B1: Ignorare` },
    { nome: "nuovo.xlsx", testo: `--- Foglio: Libretto ---
[Riga 1] A1: Insegnamento | B1: Voto
[Riga 2] A2: ANALISI I | B2: 27
[Riga 3] A3: Algebra | B3: 30L
[Nota: testo troncato al limite di lettura]` },
  ]);
  assert.match(quadro, /Fisica.*da chiarire.*piano.xlsx.*Primo.*riga 7/);
  assert.match(quadro, /Analisi I.*discordanti.*28.*riga 8.*27.*nuovo.xlsx.*Libretto.*riga 2/);
  assert.match(quadro, /Chimica.*da sostenere/);
  assert.match(quadro, /Algebra.*superato/);
  assert.match(quadro, /parziale/);
  assert.doesNotMatch(quadro, /Ignorare/);
  assert.equal(quadroEsami([]), "");
});
