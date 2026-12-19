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

// Solo affermazioni personali, mai la risposta generata dal modello.
export function fattoConversazione(input) {
  const testo = input.trim();
  if (!testo || escludiDialogo(testo) || /\b(?:domani|dopodomani|stasera|oggi alle|alle ore|alle \d|devo|promemoria|calendario|appuntamento)\b/i.test(testo) || testo.length > 700 || /[?\n\[\]<>]|https?:|@|\d{7}|\b(password|pin|chiave|iban|codice|segreto|token|privato|non (salvare|ricordare)|ipotizziamo|se fosse|forse|esempio|ricordami|aggiungi|programma|prenota)\b/i.test(testo) || looksSensitive(testo)) return null;
  const fatto = (sezione, titolo) => ({modo:"fatto",sezione,titolo,testo});
  const persona = testo.match(/^(?:[Oo]ggi |[Ii]eri )?(?:[Hh]o conosciuto|[Hh]o incontrato|[Tt]i presento) ([A-ZÀ-Ü][\p{L}’'-]+(?: [A-ZÀ-Ü][\p{L}’'-]+)?)(?:[,. ]|$)/u);
  if (persona) return fatto("Persone", persona[1]);
  const progetto = testo.match(/^(?:per il |nel |sto lavorando al |ho iniziato il )?progetto ([\p{L}\d_-]+)(?:[,.: ]|$)/iu);
  if (progetto && progetto[0].length < testo.length) return fatto("Progetti", progetto[1]);
  if (/^(?:io )?(?:preferisco|mi piace|non mi piace|adoro|di solito) /i.test(testo)) return fatto("Preferenze",testo);
  const profilo = testo.match(/^(?:io )?(mi chiamo|abito a|vivo a|lavoro (?:a|in|presso)|il mio obiettivo è) /i);
  if (profilo) return fatto("Profilo", /^(vivo|abito)/i.test(profilo[1]) ? "Residenza" : profilo[1]);
  if (/^(?:studio |frequento |il mio corso |la mia tesi |ho superato (?:l.esame|il corso))/i.test(testo)) return fatto("Università",testo);
  if (/^(?:ho imparato che|ho scoperto che|la definizione di) /i.test(testo)) return fatto("Conoscenze",testo);
  if (/^(?:abbiamo deciso|ho deciso|siamo rimasti|il prossimo passo è) /i.test(testo)) return fatto("Conversazioni",testo);
  return null;
}

export function domandaPersonale(s) {
  return /^(?:come si chiama(?:va)?|chi (?:è|era) (?:il mio|la mia|il ragazzo|la ragazza)|dove (?:abito|vivo|lavoro|studio|eravamo rimasti)|(?:da )?dove (?:siamo rimasti|riprendiamo)|a che punto (?:siamo|eravamo)|quali sono (?:i miei|le mie)|cosa (?:mi piace|preferisco|abbiamo deciso|studio)|che cosa (?:mi piace|preferisco)|parlami (?:del mio|della mia))\b/i.test(s.trim());
}

// Il classificatore vive sul Mac. Nessuna risposta del modello o nota del vault
// viene trasmessa al ponte. Il resto della conversazione non viene archiviato.
export function escludiDialogo(testo) {
  return typeof testo !== "string" || testo.length > 2400 || looksSensitive(testo) ||
    /\b(?:password|token|credenziali|segreto|pin|iban|codice fiscale|privat[oa]|riservat[oa]|non\s+(?:(?:voglio|vorrei)\s+che\s+(?:tu\s+)?(?:(?:lo|la|li|le|te|ti)\s+){0,2}(?:ricordi|salvi|memorizzi|annoti|registri)|(?:salvar|ricordar|memorizzar|annotar|registrar)(?:e|lo|la|li|le|ti|telo|tela))|dimentica|fuori verbale|off the record)\b|\d{7}|@|https?:|[<>\[\]`]/i.test(testo);
}

export async function ricordaDialogo(testo, privato, ambiente = globalThis) {
  if (privato || !ambiente.jarvisRicordiDialogo || escludiDialogo(testo) || testo.trim().length < 8) return 0;
  const ponte = ambiente.webkit?.messageHandlers?.memoriaMac;
  if (!ponte) return 0;
  try {
    const esito = await ponte.postMessage({ modo:"dialogo", testo:testo.trim() });
    return Number(esito?.salvati) || 0;
  } catch { return 0; }
}
