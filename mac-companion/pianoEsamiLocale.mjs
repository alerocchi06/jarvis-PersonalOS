import { normalizzaTesto } from "../lib/macDocsSicuri.js";
import { analizzaEsami, elencaDocumenti, leggiTestoFile } from "./jarvis-docs.mjs";
import { chiaveCorso } from "./memoriaEsami.mjs";

const piano = /\b(?:piano (?:degli )?esami|piano (?:di )?studi|libretto|carriera universitaria|pianoesami|pianostudi)\b/;
const voti = /^che voto ho (?:preso )?in (.+?)[.?!]?$/iu;
const breve = s => s.replace(/[\r\n\u2028\u2029]/g, " ").trim();

export function richiestaPianoLocale(testo) {
  const q = normalizzaTesto(testo);
  if (/\b(?:appello|esame)\b.*\banticip/.test(q)) return false;
  return piano.test(q) || voti.test(testo.trim()) || /\b(?:quali esami (?:mi mancano|devo (?:dare|sostenere))|esami (?:mancanti|da sostenere)|(?:esami|voti) (?:in )?(?:excel|xlsx))\b/.test(q)
    || (/\.xlsx\b/i.test(testo) && /\b(?:esami|voti|libretto|piano)\b/.test(q));
}

export async function pianoEsamiLocale(testo, dirs, correzioni, { proponi = true } = {}) {
  const file = elencaDocumenti(dirs).filter(d => /\.xlsx$/i.test(d.nome) && !d.nome.startsWith("~$"));
  const espliciti = file.filter(d => {
    const pos = testo.toLowerCase().indexOf(d.nome.toLowerCase());
    return pos >= 0 && (pos === 0 || !/[\p{L}\d_-]/u.test(testo[pos - 1]));
  });
  const pertinenti = file.filter(d => piano.test(normalizzaTesto(d.nome)) || /\b(?:esami|voti)\b/.test(normalizzaTesto(d.nome)));
  const scelti = espliciti.length ? espliciti : pertinenti;
  if (!scelti.length || (/\.xlsx\b/i.test(testo) && !espliciti.length)) {
    return "Non trovo il piano Excel nelle cartelle autorizzate. Aggiungi Piano esami.xlsx con le colonne Esame e Voto, oppure indicami il nome completo del file.";
  }
  if (scelti.length > 2 || new Set(scelti.map(d => d.rel)).size < scelti.length) {
    return "Ci sono più piani. Quale file .xlsx devo leggere? Indica il nome completo. Se hanno lo stesso nome, rinominane uno.";
  }
  const documenti = [];
  for (const d of scelti) {
    const doc = { nome: breve(d.rel), testo: await leggiTestoFile(d) };
    if (!doc.testo || !analizzaEsami([doc]).esami.length) {
      return "Non trovo righe leggibili in " + doc.nome + ". Verifica le colonne Esame e Voto e inserisci almeno una materia.";
    }
    documenti.push(doc);
  }
  const { esami, parziale } = analizzaEsami(documenti, correzioni);
  const singolo = testo.trim().match(voti)?.[1];
  const elenco = singolo ? esami.filter(e => chiaveCorso(e.corso) === chiaveCorso(singolo)) : esami;
  if (!elenco.length) return "Materia non trovata nelle righe lette. Controlla il nome nel piano esami.";
  const dubbi = elenco.filter(e => e.stato.includes("da chiarire"));
  const mancanti = elenco.filter(e => e.stato === "da sostenere");
  const superati = elenco.filter(e => e.stato === "superato");
  const righe = ["Piano esami · lettura locale sul Mac"];
  if (!singolo) righe.push("Da sostenere: " + mancanti.length + " · Da chiarire: " + dubbi.length + " · Superati: " + superati.length);
  const dettagli = [...dubbi, ...mancanti, ...superati].map(e => breve(e.linea));
  if (parziale) righe.push("Lettura parziale. Riduci il foglio prima di pianificare.");
  if (dubbi.length) {
    righe.push("Qual è l’esito di " + breve(dubbi[0].corso).slice(0,80) + "?");
    if (proponi) righe.push("Scrivi «Correggi il voto di " + breve(dubbi[0].corso).slice(0,80) + ": da sostenere» oppure indica il voto.");
  } else if (!singolo && !parziale && proponi && /\bsession[ie]\b/i.test(testo) && mancanti.length) {
    const q = normalizzaTesto(testo);
    const scelte = mancanti.filter(e => (" " + q + " ").includes(" " + normalizzaTesto(e.corso) + " "));
    const indicata = elenco.some(e => e.stato === "superato" && (" " + q + " ").includes(" " + normalizzaTesto(e.corso) + " "));
    const corso = indicata ? null : (scelte.length === 1 ? scelte : mancanti.length === 1 ? mancanti : [])[0]?.corso;
    if (!corso) righe.push("Per quale materia ancora da sostenere vuoi le due sessioni? Ripeti la domanda aggiungendo il nome della materia.");
    else if (/\b(?:prossima|domani|oggi|alle|dalle|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica)\b/.test(q) || !/\b(?:due|2) sessioni\b/.test(q)) {
      righe.push("Posso proporre due sessioni libere questa settimana. Vuoi usare questo intervallo?");
    } else if (/^[\p{L}][\p{L}\p{M}\d ’'()&+-]{0,79}$/u.test(corso)) {
      const scelto = mancanti.find(e => e.corso === corso);
      if (scelto.dataErrata) {
        righe.push("Qual è la data corretta per " + corso + "? Correggi la colonna Data appello in Excel e riprova.");
      } else {
        dettagli.splice(dettagli.indexOf(breve(scelto.linea)), 1);
        dettagli.unshift(breve(scelto.linea));
        if (scelto.date.length) righe.push("Appelli Excel: " + scelto.date.join(", "));
        righe.push("Sessioni di studio per: " + corso);
      }
    }
  }
  for (const linea of dettagli) {
    if (righe.join("\n").length + linea.length > 3380) {
      righe.push("Altri dettagli omessi per lunghezza. Puoi chiedere il voto di una singola materia.");
      break;
    }
    righe.push(linea);
  }
  return righe.join("\n");
}
