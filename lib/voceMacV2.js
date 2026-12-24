// Voce Mac v2: protocollo unico e pulito tra pagina web e motore audio nativo del Mac (VoceMotore.swift).
// Sul Mac tutto l'audio (microfono + AEC hardware + Kokoro + AVAudioPlayerNode) vive in un solo posto:
// la pagina si limita a ricevere le domande e mandare le frasi pulite in streaming.
import { cleanText } from "./cleanText.js";
import { estraiFrasiPronte, preparaTestoVoce } from "./voceTesto.js";
import { seguitoVoce } from "./turnoMac.js";

export const EVENTO_VOCE_V2 = "jarvis:voce-v2";

const REGEX_INTENTO_PAUSA = /(?:(?:spegni|spegnere|chiudi|chiudere|disattiva|disattivare|blocca|bloccare|muta|mutare|stacca|staccare|silenzi(?:a|are))(?:\s+(?:anche|subito|ora|adesso|pure))?\s+(?:(?:il\s+)?(?:tuo\s+)?)?(?:microfono|mic)|(?:smett(?:i|ila|ere)|finisci|basta|cessa)(?:\s+(?:anche|subito|ora|adesso))?\s+di\s+ascoltar(?:e|mi)|non\s+(?:mi\s+)?ascoltar(?:e|mi)(?:\s+pi[uù])?|(?:metti(?:ti)?|mettere|vai|andare|passa)\s+in\s+pausa(?:\s+(?:il\s+)?microfono)?|pausa\s+microfono|(?:vai|mettiti)\s+a\s+dormire|\b(?:in pausa|dormi|riposa)\b)/i;
const REGEX_SOLO_RIEMPITIVO = /^(?:(?:ehi|ei|hey|ok|allora|dai|ora|adesso|subito|per favore|per piacere|grazie|puoi|potresti|vorrei|ti prego|anche|e|e poi|poi|quindi|invece|ma|fermati|stop|basta|annulla|zitto|aspetta|fermo|interrompi|scusa|jarvis)[ ,;:!.…]*)*$/i;

export function classificaComandoVoce(frase, domandaPrecedente = "") {
  const testo = String(frase || "")
    .trim()
    .replace(/^(?:(?:ehi|ei|hey|ok|ciao)[ ,]+)?jarvis\b[ ,:!?]*/i, "")
    .replace(/^(?:(?:ok|allora|dai|ora|adesso|per favore|per piacere|puoi|potresti|vorrei che|ti prego)[ ,]+)+/i, "")
    .replace(/(?:[ ,;:]+(?:per favore|per piacere|grazie|ora|adesso|subito|dai|pure|un attimo|un secondo))+$/i, "")
    .replace(/[.!?…]+$/, "")
    .trim();
  if (!testo) return { tipo: "attendi" };
  if (/^(?:stop|basta|fermati|annulla|zitto|chiudi (?:la )?conversazione|fine conversazione|lascia (?:stare|perdere)|grazie basta|grazie e basta|ciao jarvis|a dopo|dimentica questa conversazione)$/i.test(testo)) return { tipo: "fine" };
  if (/^(?:aspetta|un attimo|scusa|fermo|interrompi|ehm+|mmm+)$/i.test(testo)) return { tipo: "attendi" };
  const pulito = testo
    .replace(/^(?:(?:fermati|stop|basta|annulla|zitto|aspetta|fermo|interrompi|scusa)[ ,:!.…]+)+(?:(?:e poi|e|poi|invece|allora|ora|adesso|per favore|per piacere|puoi|potresti|anche)[ ,]+)*/i, "")
    .trim();
  if (!pulito) return { tipo: "attendi" };

  const mPausa = pulito.match(REGEX_INTENTO_PAUSA);
  if (mPausa) {
    const prima = pulito.slice(0, mPausa.index).replace(/[ ,;:.!?…]+$/, "").trim();
    const dopo = pulito.slice(mPausa.index + mPausa[0].length).replace(/^[ ,;:.!?…]+/, "").trim();
    const primaVuota = !prima || REGEX_SOLO_RIEMPITIVO.test(prima);
    const dopoVuota = !dopo || REGEX_SOLO_RIEMPITIVO.test(dopo);
    if (primaVuota && dopoVuota) return { tipo: "pausa" };
    if (!primaVuota && dopoVuota) {
      const domandaPulita = prima.replace(/[ ,;]+(?:e poi|poi|e|quindi)$/i, "").trim();
      if (!domandaPulita) return { tipo: "pausa" };
      return { tipo: "domanda", testo: domandaPrecedente ? seguitoVoce(domandaPulita, domandaPrecedente) : domandaPulita, pausaDopo: true };
    }
  }
  return { tipo: "domanda", testo: domandaPrecedente ? seguitoVoce(pulito, domandaPrecedente) : pulito };
}

function spezzaLungo(testo, max) {
  if (testo.length <= max) return [testo];
  const parti = [];
  let resto = testo;
  let guard = 0;
  while (resto.length > max && guard++ < 40) {
    let taglio = resto.lastIndexOf(". ", max);
    if (taglio < Math.floor(max * 0.4)) taglio = resto.lastIndexOf("; ", max);
    if (taglio < Math.floor(max * 0.4)) taglio = resto.lastIndexOf(", ", max);
    if (taglio < Math.floor(max * 0.4)) taglio = resto.lastIndexOf(" ", max);
    if (taglio <= 0) taglio = max;
    else if (resto[taglio] === "." || resto[taglio] === ";" || resto[taglio] === ",") taglio += 1;
    parti.push(resto.slice(0, taglio).trim());
    resto = resto.slice(taglio).trim();
  }
  if (resto) parti.push(resto);
  return parti.filter(Boolean);
}

// Trasforma lo streaming testuale dell'LLM in frasi italiane pulite pronte per Kokoro sul Mac:
// NON spezza MAI una singola frase a metà (rovina l'intonazione di Kokoro!):
// - 1ª frase intera subito
// - 2ª frase intera da sola (pronta prima che finisca la 1ª → zero attesa dopo il primo punto)
// - dalla 3ª in poi raggruppa 2-3 frasi intere (140..340 car.) per mantenere la cadenza naturale e calda.
export function creaCodaTestoVoce({
  inviaPezzo,
  minPrima = 28,
  minSeconda = 30,
  minGruppo = 140,
  maxGruppo = 340,
  maxCaratteri = 520,
} = {}) {
  let buffer = "";
  let emessi = 0;
  let ignoraResto = false;
  let chiuso = false;

  function emetti(grezzo) {
    if (chiuso || typeof inviaPezzo !== "function") return;
    const parlato = preparaTestoVoce(cleanText(grezzo), "it").trim();
    if (!parlato) return;
    for (const pezzo of spezzaLungo(parlato, maxCaratteri)) {
      inviaPezzo(pezzo);
      emessi += 1;
    }
  }

  return {
    push(chunk) {
      if (!chunk || chiuso || ignoraResto) return;
      buffer += chunk;
      const idxFonti = buffer.indexOf("\n\nPagine trovate");
      if (idxFonti >= 0) {
        buffer = buffer.slice(0, idxFonti);
        ignoraResto = true;
      }
      const { frasi, resto } = estraiFrasiPronte(buffer, { minChars: emessi > 0 ? 22 : minPrima });
      if (!frasi.length) return;
      buffer = resto;

      // Scorre sempre su frasi INTERE: mai spezzare dentro una frase, ma evita blocchi giganti da 600+ car.
      let accumulo = "";
      for (const frase of frasi) {
        if (emessi === 0) {
          emetti(frase);
          continue;
        }
        const candidato = accumulo ? `${accumulo} ${frase}` : frase;
        if (accumulo && candidato.length > maxGruppo) {
          emetti(accumulo);
          accumulo = frase;
        } else {
          accumulo = candidato;
        }
        const sogliaMin = emessi === 1 ? minSeconda : minGruppo;
        if (accumulo.length >= sogliaMin) {
          emetti(accumulo);
          accumulo = "";
        }
      }
      if (accumulo) buffer = `${accumulo} ${buffer}`.trimStart();
    },
    finish() {
      if (chiuso) return;
      if (buffer.trim()) {
        const finale = buffer;
        buffer = "";
        emetti(finale);
      }
      chiuso = true;
    },
    cancel() {
      chiuso = true;
      buffer = "";
    },
  };
}

// Collega un solo listener al motore nativo Mac v2 e restituisce i comandi puliti verso Swift.
export function collegaVoceMacV2({ ponte, eventi, onDomanda, onFerma, onStato, onParlato } = {}) {
  let attivo = true;
  const invia = (msg) => {
    try { ponte?.postMessage?.(msg); } catch {}
  };
  const gestore = (e) => {
    if (!attivo) return;
    const d = e?.detail;
    if (!d || typeof d !== "object") return;
    if (d.tipo === "domanda") onDomanda?.(d);
    else if (d.tipo === "ferma") onFerma?.(d);
    else if (d.tipo === "stato") onStato?.(d);
    else if (d.tipo === "parlato") onParlato?.(d);
  };
  eventi?.addEventListener?.(EVENTO_VOCE_V2, gestore);
  invia({ azione: "pronto" });
  return {
    inviaFrase(turnoId, testo) {
      if (attivo && turnoId && testo) invia({ azione: "parla", turnoId, testo });
    },
    fineRisposta(turnoId) {
      if (attivo && turnoId) invia({ azione: "fine_risposta", turnoId });
    },
    errore(turnoId, messaggio = "") {
      if (attivo && turnoId) invia({ azione: "errore", turnoId, messaggio });
    },
    ferma() { invia({ azione: "ferma" }); },
    impostaPausa(attiva) { invia({ azione: "pausa", attiva: Boolean(attiva) }); },
    riprova() { invia({ azione: "riprova" }); },
    prova() { invia({ azione: "prova" }); },
    schermo() { invia({ azione: "schermo" }); },
    permessi() { invia({ azione: "permessi" }); },
    miniHud() { invia({ azione: "miniHud" }); },
    ridimensionaHud(altezza) { invia({ azione: "ridimensionaHud", altezza: Number(altezza) || 64 }); },
    scollega() {
      if (!attivo) return;
      attivo = false;
      eventi?.removeEventListener?.(EVENTO_VOCE_V2, gestore);
      invia({ azione: "ferma" });
    },
  };
}
