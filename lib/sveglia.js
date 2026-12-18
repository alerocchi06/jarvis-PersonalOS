// La parola di attivazione delle "mani libere": "Ehi Jarvis, compra il latte" → "compra il latte". Il nome è quello dell'app
// (Jarvis, Profilo2, Profilo3); si accettano le trascrizioni storpiate più comuni, perché non sono parole italiane. Pura.
const STORPIATURE = { jarvis: ["jarvis", "giarvis", "jarves", "jervis", "gervis"], profilo2: ["profilo2", "edit"], profilo3: ["profilo3"] };

// null = non ti ho chiamato; "" = solo il nome (aspetta il resto); altrimenti il comando.
export function comandoSveglia(trascritto, nome = "Jarvis") {
  const base = String(nome).toLowerCase();
  const nomi = (STORPIATURE[base] || [base]).join("|");
  const m = String(trascritto || "").trim().match(new RegExp("^(?:(ehi|ei|hey|ok|ciao|svegliati|sveglia|ascolta)[, ]+)?(?:" + nomi + ")\\b[,.!?…: ]*(.*)$", "i"));
  if (!m) return null;
  const frase = m[2].trim();
  if (/^(?:sei sveglio|ci sei|mi senti|ascolta|ascoltami|svegliati)[?!.]*$/i.test(frase)) return "";
  // Il solo nome è meno distintivo: accetta un richiamo o una richiesta diretta.
  if (!m[1] && frase && !DIRETTO.test(frase)) return null;
  return frase;
}

const DIRETTO = /^(?:che|cosa|quanto|quanti|quante|quanta|quando|come|dove|chi|perch[eé]|quale|quali|a che|in che|ho|sono|puoi|mi|dim\s*mi|leggi(?:\s*mi)?|mostra\s*mi|apri|cerca|ricorda\s*mi|segna|salva|compra|aggiungi|metti|crea|prendi nota|annulla|fermati|lascia stare|stop|smetti di ascoltare|spegni il microfono|approfondisci|spiega(?:\s*mi)?|riassumi|continua|parla(?:\s*mi)?|racconta(?:\s*mi)?|ripeti|elenca(?:\s*mi)?|confronta|consiglia(?:\s*mi)?|aiuta\s*mi)(?=$|[\s,.?!])/i;
const SEGUITO = /^(?:e|invece|e invece) (?:oggi|domani|dopodomani|ieri|stasera|stamattina|questa settimana|la prossima settimana|lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica)$/i;
const SEGUITO_DIALOGO = /^(?:approfondisci|spiega(?:\s*mi)?(?: meglio)?|dim\s*mi di pi[uù]|continua|riassumi|ripeti|perch[eé]|in che senso|cio[eè]|fai un esempio|altro|e poi|e quindi|e invece)$/i;

export function interpretaAscolto(frase, precedente = null) {
  const testo = frase.trim();
  const pulito = testo.replace(/[.,!?…]+$/, "").trim();
  if (/^(?:smetti di ascoltare|spegni il microfono)$/i.test(pulito)) return { tipo: "pausa" };
  if (/(?:^|[\s,])(?:lascia (?:stare|perdere)|non importa|non salvare|annulla|fermati|stop|smetti di ascoltare)$/i.test(pulito))
    return { tipo: "annulla" };
  if (SEGUITO.test(pulito)) return precedente
    ? { tipo: "domanda", testo: precedente + " " + pulito + "?" }
    : { tipo: "attendi" };
  if (SEGUITO_DIALOGO.test(pulito)) return precedente
    ? { tipo: "domanda", testo: pulito }
    : { tipo: "invia", testo: pulito };
  if (!pulito || /(?:^|\s)(?:di|a|da|in|con|su|per|tra|fra|il|lo|la|le|gli|i|un|una|uno|e|o|che|al|alla|alle|del|della|delle|anzi|volevo|vorrei|mi|ricordami|aggiungi|compra|segna|dimmi|puoi|aspetta|no)$/i.test(pulito))
    return { tipo: "attendi" };
  const parti = testo.split(/(?:^|[\s,]+)(?:anzi|volevo dire|no scusa)[,\s]+/i);
  const ultima = parti.at(-1);
  if (parti.length > 1 && !DIRETTO.test(ultima)) return { tipo: "rivedi", testo };
  return { tipo: "invia", testo: ultima };
}
