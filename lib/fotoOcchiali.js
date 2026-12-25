// Parsing e formattazione pura per foto inviate su WhatsApp (anche da Ray-Ban Meta Gen 2):
// riconosce catture/appuntamenti, scontrini, piatti/pasti, lavagne/appunti e scene/domande visive.
import { frasiDalloScreenshot } from "./siri.js";

const pulisci = (s, max = 600) => String(s || "").replace(/\s+/g, " ").trim().slice(0, max);

function numPositivo(v, max) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > max) return null;
  return Math.round(n);
}

/**
 * Normalizza e valida il JSON restituito da Claude per una foto WhatsApp / Ray-Ban Meta.
 * Tipi supportati: "cattura" | "scontrino" | "piatto" | "appunto" | "scena" | "niente".
 */
export function parseFotoWhatsApp(raw) {
  if (!raw || typeof raw !== "object") return { tipo: "niente", frasi: [] };
  const tipo = String(raw.tipo || "").toLowerCase().trim();

  if (tipo === "cattura") {
    const base = frasiDalloScreenshot(raw);
    return base.frasi.length ? base : { tipo: "niente", frasi: [] };
  }

  if (tipo === "scontrino") {
    const importo = Number(raw.importo);
    return {
      tipo: "scontrino",
      importo: Number.isFinite(importo) && importo > 0 && importo < 100000 ? Math.round(importo * 100) / 100 : null,
      negozio: pulisci(raw.negozio, 80),
      frasi: [],
    };
  }

  if (tipo === "piatto") {
    const descrizione = pulisci(raw.descrizione, 200);
    if (!descrizione) return { tipo: "niente", frasi: [] };
    return {
      tipo: "piatto",
      descrizione,
      calorie: numPositivo(raw.calorie, 5000),
      proteine: numPositivo(raw.proteine, 400),
      carboidrati: numPositivo(raw.carboidrati, 600),
      grassi: numPositivo(raw.grassi, 300),
      frasi: [],
    };
  }

  if (tipo === "appunto") {
    const titolo = pulisci(raw.titolo, 100);
    const testo = pulisci(raw.testo, 1200);
    if (!testo && !titolo) return { tipo: "niente", frasi: [] };
    return {
      tipo: "appunto",
      titolo: titolo || "Appunto da foto",
      testo: testo || titolo,
      frasi: [],
    };
  }

  if (tipo === "scena") {
    const risposta = pulisci(raw.risposta, 900);
    if (!risposta) return { tipo: "niente", frasi: [] };
    return {
      tipo: "scena",
      risposta,
      frasi: [],
    };
  }

  return { tipo: "niente", frasi: [] };
}

export function fraseCatturaPiatto(esito) {
  if (!esito || esito.tipo !== "piatto") return "";
  const macro = [
    esito.calorie ? `${esito.calorie} kcal` : null,
    esito.proteine ? `${esito.proteine}g proteine` : null,
    esito.carboidrati ? `${esito.carboidrati}g carboidrati` : null,
    esito.grassi ? `${esito.grassi}g grassi` : null,
  ].filter(Boolean).join(", ");
  return `Ho mangiato ${esito.descrizione}${macro ? ` (${macro})` : ""}`;
}

export function formattaRispostaFoto(esito) {
  if (!esito || esito.tipo === "niente") {
    return "🖼️ Ho guardato la foto ma non ho trovato nulla di utile da segnare o spiegare.";
  }
  if (esito.tipo === "scontrino") {
    const dett = [
      esito.negozio ? `da *${esito.negozio}*` : null,
      esito.importo ? `di *${esito.importo.toFixed(2).replace(".", ",")} €*` : null,
    ].filter(Boolean).join(" ");
    const esempio = esito.importo
      ? `Scrivi «ho speso ${esito.importo} euro${esito.negozio ? ` da ${esito.negozio}` : ""}» per salvarla subito.`
      : "Scrivimi la spesa qui (es. «ho speso 18 euro al supermercato») e la salvo subito.";
    return `🧾 Sembra uno scontrino${dett ? ` ${dett}` : ""}. ${esempio}`;
  }
  if (esito.tipo === "piatto") {
    const macro = [
      esito.calorie ? `~${esito.calorie} kcal` : null,
      esito.proteine ? `${esito.proteine}g P` : null,
      esito.carboidrati ? `${esito.carboidrati}g C` : null,
      esito.grassi ? `${esito.grassi}g G` : null,
    ].filter(Boolean).join(" · ");
    return `🍽️ *Pasto segnato:* ${esito.descrizione}${macro ? `\nStima: ${macro}` : ""}`;
  }
  if (esito.tipo === "appunto") {
    const anteprima = esito.testo.length > 320 ? `${esito.testo.slice(0, 319)}…` : esito.testo;
    return `📝 *Salvato in Memoria — ${esito.titolo}*\n${anteprima}`;
  }
  if (esito.tipo === "scena") {
    return `🕶️ ${esito.risposta}`;
  }
  return "";
}

// Restituisce il testo parlato naturale da mandare come nota vocale (ideale per Ray-Ban Meta Gen 2).
export function testoVocaleFoto(esito) {
  if (!esito) return "";
  if (esito.tipo === "scena") return esito.risposta;
  if (esito.tipo === "piatto") {
    return `Ho segnato ${esito.descrizione}${esito.calorie ? `, circa ${esito.calorie} calorie` : ""}.`;
  }
  if (esito.tipo === "appunto") {
    return `Ho salvato in memoria: ${esito.titolo}.`;
  }
  return "";
}
