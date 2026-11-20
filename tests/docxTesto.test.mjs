import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { xmlDocxATesto, testoDaDocx } from "../lib/docxTesto.js";

const xml = `<w:document><w:body><w:p><w:r><w:t>Colazione</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Latte &amp; cereali</w:t></w:r><w:r><w:tab/></w:r><w:r><w:t>40gr</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Lun</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Pasta</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>`;

test("xmlDocxATesto: paragrafi, tab, entità e tabelle", () => {
  const t = xmlDocxATesto(xml);
  assert.match(t, /^Colazione\nLatte & cereali\t40gr/);
  assert.match(t, /\nLun \| Pasta\s*$/);
});
test("testoDaDocx: legge un .docx vero (zip) e rifiuta un file che non lo è", async () => {
  const z = new JSZip(); z.file("word/document.xml", xml);
  const buf = await z.generateAsync({ type: "arraybuffer" });
  assert.match(await testoDaDocx(buf), /Colazione/);
  await assert.rejects(() => testoDaDocx(new TextEncoder().encode("non sono uno zip").buffer), /Word/);
  const vuoto = new JSZip(); vuoto.file("altro.txt", "x");
  await assert.rejects(() => testoDaDocx(await_(vuoto)), /Word/);
});
async function await_(z) { return z.generateAsync({ type: "arraybuffer" }); }
