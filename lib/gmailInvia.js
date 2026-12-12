// Costruzione MIME, validazione e descrizione per inviare email o salvare bozze dal Gmail collegato dell'utente.
// Pura: nessuna rete, nessun token. Provata in tests/gmailInvia.test.mjs.

const EMAIL_RE = /^[^\s@<>",;()]+@[^\s@<>",;()]+\.[^\s@<>",;()]{2,}$/;
const MSG_ID_RE = /^(\d{1,2}~)?[0-9a-f]{8,32}$/i;
const HEADER_BAD = /[\r\n]/;

/** Estrae l'indirizzo email pulito da "Nome <a@b.it>" o "a@b.it"; null se non valido o sospetto. */
export function estraiIndirizzoEmail(raw) {
  if (typeof raw !== "string" || HEADER_BAD.test(raw)) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const m = /<([^<>]+)>/.exec(trimmed);
  const candidate = (m ? m[1] : trimmed).trim();
  return EMAIL_RE.test(candidate) ? candidate : null;
}

/** Oggetto per una risposta: aggiunge "Re: " solo se non inizia già con Re:. */
export function oggettoRisposta(subject) {
  const s = typeof subject === "string" ? subject.replace(/[\r\n]+/g, " ").trim() : "";
  if (!s) return "Re: (senza oggetto)";
  return /^re\s*:/i.test(s) ? s : `Re: ${s}`;
}

/** Valida una proposta di invio o bozza Gmail. Ritorna i campi puliti oppure { errore }. */
export function validaEmailProposta({ a, oggetto, testo, modo = "invia", rispondiA = null, threadId = null, inReplyTo = null, references = null, casella = null } = {}) {
  const destinatario = estraiIndirizzoEmail(a);
  if (!destinatario) return { errore: "Serve un indirizzo email valido del destinatario." };
  if (typeof oggetto !== "string" || HEADER_BAD.test(oggetto)) return { errore: "L'oggetto non può contenere ritorni a capo." };
  const subj = oggetto.trim().slice(0, 200);
  if (!subj) return { errore: "Serve l'oggetto dell'email." };
  const body = typeof testo === "string" ? testo.trim().slice(0, 4000) : "";
  if (!body) return { errore: "Serve il testo dell'email." };
  const mode = modo === "bozza" ? "bozza" : "invia";
  const replyId = rispondiA ? String(rispondiA).trim() : null;
  if (replyId && !MSG_ID_RE.test(replyId)) return { errore: "Id del messaggio a cui rispondere non valido." };
  const cleanHeader = (v) => (typeof v === "string" && !HEADER_BAD.test(v) ? v.trim().slice(0, 500) : null);
  return {
    a: destinatario,
    oggetto: subj,
    testo: body,
    modo: mode,
    rispondiA: replyId,
    threadId: cleanHeader(threadId),
    inReplyTo: cleanHeader(inReplyTo),
    references: cleanHeader(references),
    casella: casella ? estraiIndirizzoEmail(casella) : null,
  };
}

function encodeSubjectHeader(subject) {
  // RFC 2047 UTF-8 base64 quando contiene caratteri non ASCII (lettere accentate italiane, ecc.)
  if (/^[\x20-\x7E]*$/.test(subject)) return subject;
  return `=?UTF-8?B?${Buffer.from(subject, "utf-8").toString("base64")}?=`;
}

/** Costruisce il messaggio MIME RFC 2822 codificato in base64url, pronto per le API di Gmail. */
export function costruisciRawMime({ a, oggetto, testo, inReplyTo = null, references = null }) {
  const headers = [
    `To: ${a}`,
    `Subject: ${encodeSubjectHeader(oggetto)}`,
    ...(inReplyTo ? [`In-Reply-To: ${inReplyTo}`] : []),
    ...(references ? [`References: ${references}`] : []),
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
  ];
  const body = String(testo || "").replace(/\r?\n/g, "\r\n");
  const raw = `${headers.join("\r\n")}\r\n\r\n${body}`;
  return Buffer.from(raw, "utf-8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Il testo completo mostrato sulla scheda di conferma prima che l'utente tocchi Conferma. */
export function descriviPropostaEmail({ a, oggetto, testo, modo = "invia", daCasella = null }) {
  const azione = modo === "bozza" ? `Salva bozza Gmail per ${a}` : `Invia email a ${a}`;
  const mittente = daCasella ? ` (da ${daCasella})` : "";
  const anteprima = testo.length > 500 ? `${testo.slice(0, 500)}…` : testo;
  return `${azione}${mittente}\nOggetto: ${oggetto}\n\n${anteprima}`;
}
