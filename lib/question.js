// Non decidi in anticipo se quello che stai per dire è un'informazione o
// una domanda (Parte 6) — lo dici e basta, e si capisce da solo. Una sola
// regola condivisa da barra di cattura (web), WhatsApp, Telegram, Siri e Modalità Jarvis:
// riconosce domande (anche senza "?"), forme apostrofate italiane ("com'è", "qual è"),
// richieste esplicite di lettura ("leggi le mail", "mostrami le spese") e consultazioni
// mirate di sezioni di Jarvis ("ultime mail", "spese del mese", "prossimi esami", "mail di Amazon").

const INTERROGATIVES = [
  "chi", "cosa", "come", "quando", "dove", "perché", "perche",
  "quanto", "quanti", "quanta", "quante", "quale", "quali", "qual",
];

// Forme apostrofate italiane e attacchi tipici di domanda senza "?"
const DOMANDA_SENZA_PUNTO_RE = /^(?:(?:com['’]?[eè]|cos['’]?[eè]|dov['’]?[eè]|quand['’]?[eè]|qual['’]?\s*[eè]|chi\s+[eè]|a\s+che|in\s+che|di\s+che|da\s+che|per\s+che|c['’][eè]|ci\s+sono|sono\s+libero|sono\s+libera)(?=[\s,.?!]|$)|che\s+(?:ora|ore|giorno|tempo|meteo|mail|email|esami|spese|impegni|task|voli|notifiche|lezioni|appuntamenti|libri|viaggi|obiettivi|ricette|abbonamenti|debiti|prestiti|partite|news|notizie|incarichi|compleanni|ristoranti|abitudini|c['’][eè]|cosa)\b|ho\s+(?:qualcosa|mail|email|notifiche|esami|voli|impegni|appuntamenti|lezioni|lezione|task|debiti|prestiti|obiettivi|incarichi|compleanni|biglietti|treni)\b)/i;

// Verbi imperativi di lettura/consultazione: "leggi le mail", "mostrami le spese", "cerca Amazon nelle mail"
const LETTURA_DIRETTA_RE = /^(?:leggi(?:mi)?|mostra(?:mi)?|dammi|fammi\s+vedere|controlla(?:mi)?|apri(?:mi)?|vedi|cerca(?:mi)?|riassumi(?:mi)?|elenca(?:mi)?|dimmi|trovami|trova\s+(?:le|la|il|i|gli|un|una|su|in|tra))\b/i;

// Consultazioni dirette con qualificatore: "ultime mail", "mail di oggi", "mail da Amazon",
// "spese del mese", "prossimi esami", "impegni di domani", "meteo domani", "calorie di oggi"
const CONSULTAZIONE_SEZIONE_RE = /^(?:(?:ultim[eia]|prossim[eio]|nuov[eio])\s+(?:mail|email|e-mail|posta|notifiche|spese|esami|voli|treni|impegni|appuntamenti|lezioni|task|notizie|news|viaggi|partite|compleanni)\b|(?:mail|email|e-mail|posta)\s+(?:importanti|urgenti|non\s+lette|recenti|di\s+oggi|di\s+ieri|di\s+\S+|da\s+\S+|su\s+\S+)|(?:spese|entrate|uscite|impegni|appuntamenti|lezioni|task|calorie|pasti|abitudini|notifiche|notizie|news|voli|esami|meteo)\s+(?:di\s+oggi|oggi|di\s+domani|domani|di\s+ieri|ieri|del\s+mese|di\s+questo\s+mese|questa\s+settimana|della\s+settimana|settimana\s+prossima|di\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre))\b)/i;

// Frasi temporali dichiarative ("quando arrivo chiamo mamma", "quando torno a casa compro il latte"):
// senza "?" sono promemoria/task, non domande.
const TEMPORALE_DICHIARATIVA_RE = /^quando\s+(?:arrivo|torno|rientro|esco|finisco|ho\s+finito|mi\s+sveglio|mi\s+alzo|passo)(?:\s+(?:a\s+casa|da\s+\S+|in\s+\S+|l[ìi]))?[\s,]+(?:devo|ricordami|chiamo|chiamare|compro|comprare|prendo|prendere|mando|mandare|scrivo|scrivere|faccio|fare|vado|andare|studio|studiare|pago|pagare|segna|segnare|metti|mettere|porta|portare)\b/i;

export function isQuestion(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return false;
  if (trimmed.endsWith("?")) return true;
  if (TEMPORALE_DICHIARATIVA_RE.test(trimmed)) return false;
  const firstWord = trimmed.split(/\s+/)[0]?.toLowerCase().replace(/[^a-zàèéìòù]/g, "");
  if (INTERROGATIVES.includes(firstWord)) return true;
  if (trimmed.length <= 240) {
    if (DOMANDA_SENZA_PUNTO_RE.test(trimmed)) return true;
    if (LETTURA_DIRETTA_RE.test(trimmed)) return true;
    if (CONSULTAZIONE_SEZIONE_RE.test(trimmed)) return true;
  }
  return false;
}
