// Legge un file di appunti nel browser: un PDF (con testo vero) o un .txt/.md. Il PDF si legge con
// pdf.js (lavora in un worker dello stesso sito, public/pdfjs/). Solo browser.
import { paginaDaTesto } from "./appunti.js";
import { estraiNumeroStampato } from "./lezioniVerificabili.js";

export const MAX_BYTES = 40 * 1024 * 1024;
export const MAX_PAGINE = 800;

export async function leggiFile(file, onPagina = () => {}) {
  if (!file || file.size > MAX_BYTES) throw new Error("Il file è troppo grande (massimo 40 MB).");
  let pagine;
  if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
    const pdfjs = await import("pdfjs-dist/build/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const n = Math.min(pdf.numPages, MAX_PAGINE);
    pagine = [];
    for (let i = 1; i <= n; i++) {
      const tc = await (await pdf.getPage(i)).getTextContent();
      const testo = tc.items.map((it) => it.str).join(" ");
      pagine.push({ pagina: i, paginaStampata: estraiNumeroStampato(testo), testo });
      onPagina(i, n);
    }
  } else if (/\.docx$/i.test(file.name) || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    const { testoDaDocx } = await import("./docxTesto.js");
    pagine = paginaDaTesto(await testoDaDocx(await file.arrayBuffer()));
  } else if (/\.doc$/i.test(file.name)) {
    throw new Error("I vecchi file Word (.doc) non si leggono: aprilo e salvalo come .docx o come PDF.");
  } else if (/\.(txt|md|markdown)$/i.test(file.name) || file.type.startsWith("text/")) {
    pagine = paginaDaTesto(await file.text());
  } else {
    throw new Error("Posso leggere PDF, file Word (.docx) e file di testo (.txt, .md).");
  }
  if (pagine.reduce((n, p) => n + p.testo.trim().length, 0) < 200) throw new Error("Questo file non ha testo da leggere: sembra una scansione o scritto a mano. Serve un PDF con il testo (come le slide esportate).");
  return pagine;
}
