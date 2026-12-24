// Mark XIV.2 (D05–D06) — Dettatura italiana sul Mac (parte pura, senza microfono).
// Separa esplicitamente la modalità "dettatura" (inserisce solo testo, MAI comandi)
// dalla modalità "comando" (esegue azioni Jarvis), gestisce annullamento sicuro,
// importi parlati, date, corsi universitari e correzioni in corsa.

const NUMERI_PAROLE = Object.freeze({
  uno: 1, un: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9,
  dieci: 10, undici: 11, dodici: 12, tredici: 13, quattordici: 14, quindici: 15,
  sedici: 16, diciassette: 17, diciotto: 18, diciannove: 19, venti: 20,
  ventuno: 21, ventidue: 22, ventitre: 23, "ventitré": 23, ventiquattro: 24, venticinque: 25,
  trenta: 30, quaranta: 40, cinquanta: 50, sessanta: 60, settanta: 70, ottanta: 80, novanta: 90,
});

function parolaANumero(p) {
  const k = String(p || "").toLowerCase().trim();
  return Object.hasOwn(NUMERI_PAROLE, k) ? NUMERI_PAROLE[k] : null;
}

/**
 * D06 · Normalizza testo dettato in italiano:
 * - correzioni in corsa ("... anzi ...", "... no scusa ..."): tiene la correzione;
 * - importi parlati ("ventitré euro e cinquanta" → "23,50 €");
 * - corsi universitari ("Analisi due" → "Analisi 2", "Fisica uno" → "Fisica 1");
 * - date parlate ("il tredici" → "il 13").
 */
export function normalizzaDettaturaItaliana(raw) {
  let t = String(raw || "").replace(/\s+/g, " ").trim();
  if (!t) return "";

  // Correzione in corsa: "alle nove anzi alle dieci" → sostituisce la parte prima se c'è un marcatore esplicito
  const corr = /^(.*)\b(?:anzi|no\s+scusa|volevo\s+dire)\b[,\s]+(.+)$/i.exec(t);
  if (corr) {
    const prima = corr[1].trim();
    const dopo = corr[2].trim();
    // Se la correzione ripete una preposizione (es. "alle dieci"), sostituisce solo dalla preposizione in poi
    const prep = /^(alle|il|su|per|di|da|in|a)\s+/i.exec(dopo);
    if (prep) {
      const idx = prima.toLowerCase().lastIndexOf(` ${prep[1].toLowerCase()} `);
      t = idx !== -1 ? `${prima.slice(0, idx + 1)}${dopo}` : dopo;
    } else {
      t = dopo;
    }
  }

  // Importi parlati: "ventitré euro e cinquanta" → "23,50 €", "dieci euro" → "10 €"
  t = t.replace(/\b([a-zàéèìòù]+)\s+euro\s+e\s+([a-zàéèìòù]+)\b/gi, (full, a, b) => {
    const eu = parolaANumero(a);
    const ce = parolaANumero(b);
    if (eu == null || ce == null || ce > 99) return full;
    return `${eu},${String(ce).padStart(2, "0")} €`;
  });
  t = t.replace(/\b([a-zàéèìòù]+)\s+euro\b/gi, (full, a) => {
    const eu = parolaANumero(a);
    return eu != null ? `${eu} €` : full;
  });

  // Corsi universitari: "Analisi due" → "Analisi 2", "Fisica uno" → "Fisica 1"
  t = t.replace(/\b(Analisi|Fisica|Geometria|Chimica|Informatica|Meccanica|Elettrotecnica)\s+(uno|due|tre)\b/gi, (full, materia, num) => {
    const n = parolaANumero(num);
    return n != null ? `${materia} ${n}` : full;
  });

  // Giorno del mese parlato: "il tredici" → "il 13"
  t = t.replace(/\b(il|al|dal)\s+([a-zàéèìòù]+)\b/gi, (full, prep, parola) => {
    const n = parolaANumero(parola);
    if (n != null && n >= 1 && n <= 31) return `${prep} ${n}`;
    return full;
  });

  return t;
}

/**
 * D05 · Elabora una sessione di dettatura o comando.
 * - In modalità "dettatura", qualunque frase (anche "Invia questa nota" o "non inviare") rimane puro testo.
 * - Se `annullato === true`, restituisce sempre `inserisci: false` e `testo: ""`.
 * - Se `focusCambiato === true`, sospende l'inserimento automatico e mostra solo anteprima.
 */
export function elaboraDettatura({
  testo,
  modalita = "dettatura",
  annullato = false,
  focusCambiato = false,
} = {}) {
  const modo = modalita === "comando" ? "comando" : "dettatura";
  if (annullato) {
    return { modalita: modo, inserisci: false, eseguiComando: false, sospeso: false, testo: "" };
  }
  const pulito = normalizzaDettaturaItaliana(testo);
  if (!pulito) {
    return { modalita: modo, inserisci: false, eseguiComando: false, sospeso: false, testo: "" };
  }
  if (focusCambiato) {
    return { modalita: modo, inserisci: false, eseguiComando: false, sospeso: true, anteprima: pulito, testo: pulito };
  }
  if (modo === "dettatura") {
    return { modalita: "dettatura", inserisci: true, eseguiComando: false, sospeso: false, testo: pulito };
  }
  return { modalita: "comando", inserisci: false, eseguiComando: true, sospeso: false, testo: pulito };
}
