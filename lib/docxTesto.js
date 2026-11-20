// Il testo di un file Word (.docx): è un archivio zip con il testo in word/document.xml. Qui solo il testo, senza formattazione:
// paragrafi su righe separate, celle di tabella divise da " | ". Niente rete. (I vecchi .doc non sono zip: non si leggono.)
const entita = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, "&");

export function xmlDocxATesto(xml) {
  return entita(
    String(xml || "")
      .replace(/<w:tab\b[^>]*\/>/g, "\t")
      .replace(/<w:(?:br|cr)\b[^>]*\/>/g, "\n")
      .replace(/<\/w:p>\s*<\/w:tc>/g, " | ")
      .replace(/<\/w:tc>/g, " | ")
      .replace(/<\/w:tr>/g, "\n")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<[^>]+>/g, "")
  ).replace(/[ \t]*\|[ \t]*\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function testoDaDocx(arrayBuffer) {
  const { default: JSZip } = await import("jszip");
  let zip;
  try { zip = await JSZip.loadAsync(arrayBuffer); } catch { throw new Error("Questo file Word non si apre: salvalo come .docx (o come PDF) e riprova."); }
  const doc = zip.file("word/document.xml");
  if (!doc) throw new Error("Questo non sembra un file Word .docx: salvalo come .docx (o come PDF) e riprova.");
  return xmlDocxATesto(await doc.async("string"));
}
