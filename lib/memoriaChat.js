import { looksSensitive } from "./finanza.js";

// Le richieste esplicite restano sul Mac e non passano dalla cattura di attività.
export function comandoMemoria(input) {
  const s = input.trim();
  const salva = s.match(/^(ricordati che|ricorda che|memorizza che|salva in obsidian|salva preferenza|memorizza preferenza|annota in obsidian)[\s:]+(.+)$/is);
  if (salva) return { modo: /preferenza/i.test(salva[1]) || /^preferisco\b/i.test(salva[2]) ? "Preferenze" : "Ricordi", testo: salva[2].trim() };
  if (/^(?:cosa (?:ti )?ricordi|che cosa (?:ti )?ricordi|cosa sai di me|nelle mie note|nei miei appunti|cerca (?:in obsidian|nei ricordi)|(?:usa |chiedi a )?obsidian|memoria:|apri memoria|mostra (?:i miei ricordi|le mie preferenze)|dimentica in obsidian|correggi in obsidian)(?:\b|\s|$)/i.test(s))
    return { modo:"cerca", testo:s.replace(/^(?:(?:usa |chiedi a )?obsidian|memoria:|apri memoria|cerca in obsidian|dimentica in obsidian|correggi in obsidian)\s*:?\s*/i,"").trim() };
  return null;
}

const SEZIONE_DA_DESTINAZIONE = {
  task: "Task",
  calendario: "Eventi",
};

// Prepara il salvataggio automatico locale in Obsidian dopo una cattura di Jarvis.
// Scudo privacy: soldi, salute, nutrizione, debiti, email o testi sensibili non escono mai verso l'archivio automatico.
export function preparaAutoMemoria(data, testoOriginale = "") {
  if (!data || data.queued || data.azione === "elimina") return null;
  const dest = String(data.destinazione || "");
  if (!["task", "calendario", "memoria"].includes(dest)) return null;
  const titolo = String(data.titolo || testoOriginale || "").trim();
  const baseTesto = String(testoOriginale || data.titolo || "").trim();
  if (!titolo || !baseTesto) return null;
  if (looksSensitive(`${titolo} ${baseTesto}`)) return null;
  const id = data.recordId ? String(data.recordId).trim() : "";
  if (dest === "task" || dest === "calendario") {
    if (!id) return null;
    const corpo = dest === "calendario" && data.dataOra
      ? `${baseTesto}\nData e ora: ${data.dataOra}`
      : baseTesto;
    return { modo: "auto", sezione: SEZIONE_DA_DESTINAZIONE[dest], id, titolo, testo: corpo };
  }
  const sezione = /\b(preferisco|preferenza|mi piace|non mi piace|odio|amo)\b/i.test(baseTesto) ? "Preferenze" : "Ricordi";
  return { modo: "auto", sezione, id, titolo, testo: baseTesto };
}

export function comandoRimuoviMemoria(destinazione, recordId) {
  const id = recordId ? String(recordId).trim() : "";
  if (!id) return null;
  const sezione = SEZIONE_DA_DESTINAZIONE[destinazione];
  if (!sezione) return null;
  return { modo: "rimuovi", sezione, id };
}
