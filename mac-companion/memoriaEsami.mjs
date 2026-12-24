import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { eDatoPrivatoPerBotMac } from "../lib/mausbotPonte.js";

export const chiaveCorso = s => s.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
const esito = /^(?:1[89]|2\d|30(?:L| e lode)?|da sostenere|superato)$/i;
const materia = /^[\p{L}][\p{L}\p{M}\d ’'()&+-]{0,79}$/u;

// Solo comandi dell'utente, mai testo di documenti o risposte del modello.
export function memoriaEsami(dir) {
  const file = join(dir, "esami.json");
  function leggi() {
    try {
      const righe = JSON.parse(readFileSync(file, "utf8"));
      if (!Array.isArray(righe) || righe.some(([k,v]) => !materia.test(k) || !esito.test(v))) throw Error("Archivio esami non valido");
      return new Map(righe);
    } catch (e) {
      if (e.code === "ENOENT") return new Map();
      throw e;
    }
  }
  function rispondi(testo) {
    const m = testo.trim().match(/^(correggi il voto di|dimentica il voto di|che voto ho (?:preso )?in) ([^:\n?!]+?)(?:\s*:\s*([^\n?!]+?))?[.?!]?$/iu);
    if (!m) return null;
    const corso = m[2].trim();
    const valore = m[3]?.trim();
    if (!materia.test(corso) || eDatoPrivatoPerBotMac(corso)) return "Indica solo il nome della materia.";
    const k = chiaveCorso(corso);
    const dati = leggi();
    if (/^che/i.test(m[1])) return dati.has(k) ? corso + " — " + dati.get(k) + " (tua correzione sul Mac)." : null;
    if (/[?]$/.test(testo.trim())) return "Nessuna modifica. Per correggere scrivi «Correggi il voto di Fisica: 28».";
    if (/^dimentica/i.test(m[1])) {
      if (valore || !dati.delete(k)) return "Nessuna correzione rimossa.";
    } else {
      if (!valore || !esito.test(valore)) return "Indica un voto da 18 a 30, 30L, superato o da sostenere. Nessuna modifica.";
      dati.set(k, valore);
    }
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = file + "." + randomUUID();
    writeFileSync(tmp, JSON.stringify([...dati]), { flag: "wx", mode: 0o600 });
    renameSync(tmp, file);
    return (valore ? corso + " — " + valore + ". Correzione salvata sul Mac." : "Correzione rimossa per " + corso + ".") + " Excel invariato.";
  }
  return { leggi, rispondi };
}
