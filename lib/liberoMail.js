// Stessa interfaccia di lib/gmail.js (findTicketEmails, getMessageContent,
// getAttachmentData) ma via IMAP invece di OAuth — per chi, come Luca,
// usa Libero Mail e non Gmail. Libero non ha un'API pubblica come Google:
// qui si legge la posta con utente/password IMAP vera (LIBERO_EMAIL_USER,
// LIBERO_EMAIL_PASSWORD nelle variabili d'ambiente), non un token che si
// può revocare da un pannello — la password resta solo sul server
// (mai nel browser, mai nel database), esattamente come SMTP_USER/
// SMTP_PASS già usate per mandare le email.
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

const HOST = process.env.LIBERO_IMAP_HOST || "imapmail.libero.it";
const PORT = Number(process.env.LIBERO_IMAP_PORT || 993);

export function isLiberoConfigured() {
  return Boolean(process.env.LIBERO_EMAIL_USER && process.env.LIBERO_EMAIL_PASSWORD);
}

async function connect() {
  const client = new ImapFlow({
    host: HOST,
    port: PORT,
    secure: true,
    auth: { user: process.env.LIBERO_EMAIL_USER, pass: process.env.LIBERO_EMAIL_PASSWORD },
    logger: false,
  });
  await client.connect();
  return client;
}

// Stesse frasi di default di lib/gmail.js (buildSearchQuery) — qui il
// filtro è fatto lato nostro dopo aver scaricato i messaggi (Libero non
// garantisce lo stesso supporto di ricerca full-text di Gmail, specie con
// accenti), non con un comando SEARCH sul server.
const DEFAULT_PHRASES = [
  "il tuo biglietto",
  "e-ticket",
  "biglietto elettronico",
  "your ticket",
  "conferma d'acquisto",
  "order confirmation",
  // appuntamenti confermati (dic 2026, idea 37)
  "prenotazione confermata",
  "appuntamento confermato",
  "reservation confirmed",
  "booking confirmed",
  "conferma appuntamento",
  "conferma prenotazione",
];

function matchesQuery(text, userQuery) {
  const haystack = (text || "").toLowerCase();
  if (userQuery?.trim()) return haystack.includes(userQuery.trim().toLowerCase());
  return DEFAULT_PHRASES.some((p) => haystack.includes(p));
}

// Solo mittente/oggetto/anteprima — mai il corpo intero, stesso principio
// di findTicketEmails in lib/gmail.js.
export async function findTicketEmails({ query, sinceDate }) {
  const client = await connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    try {
      const uids = await client.search({ since: new Date(sinceDate) }, { uid: true });
      if (!uids || uids.length === 0) return [];
      // Tetto ai 40 messaggi più recenti: evita timeout serverless su caselle piene.
      const recenti = [...uids].sort((a, b) => b - a).slice(0, 40);

      const results = [];
      for (const uid of recenti) {
        const raw = await client.download(uid, undefined, { uid: true });
        if (!raw) continue;
        const parsed = await simpleParser(raw.content);
        const subject = parsed.subject || "(senza oggetto)";
        const bodyText = parsed.text || parsed.html || "";
        if (!matchesQuery(`${subject} ${bodyText}`, query)) continue;
        results.push({
          id: String(uid),
          from: parsed.from?.text || "",
          subject,
          snippet: bodyText.replace(/\s+/g, " ").trim().slice(0, 200),
        });
      }
      return results;
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
  }
}

// Corpo ed elenco allegati di un messaggio — letto per intero, come
// getMessageContent in lib/gmail.js. L'attachmentId è "indice nell'array
// allegati di quel messaggio": basta a ritrovarlo in getAttachmentData
// sotto, non serve un id vero lato server come per Gmail.
export async function getMessageContent({ messageId }) {
  const client = await connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    let raw;
    try {
      raw = await client.download(Number(messageId), undefined, { uid: true });
    } finally {
      lock.release();
    }
    if (!raw) return { bodyText: "", attachments: [] };
    const parsed = await simpleParser(raw.content);
    const attachments = (parsed.attachments || []).map((a, i) => ({
      attachmentId: String(i),
      filename: a.filename || `allegato-${i}`,
      mimeType: a.contentType || "application/octet-stream",
    }));
    return { bodyText: parsed.text || "", attachments };
  } finally {
    await client.logout().catch(() => {});
  }
}

// Il byte vero di un allegato — ri-scarica e ri-analizza il messaggio
// (stesso principio di sopra: nessun id di allegato persistente da
// tenere in giro, solo la posizione nell'array) e prende quello alla
// posizione indicata. Ritorna base64 "normale", come getAttachmentData
// in lib/gmail.js.
export async function getAttachmentData({ messageId, attachmentId }) {
  const client = await connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    let raw;
    try {
      raw = await client.download(Number(messageId), undefined, { uid: true });
    } finally {
      lock.release();
    }
    if (!raw) throw new Error("messaggio Libero non trovato");
    const parsed = await simpleParser(raw.content);
    const attachment = (parsed.attachments || [])[Number(attachmentId)];
    if (!attachment) throw new Error("allegato Libero non trovato");
    return attachment.content.toString("base64");
  } finally {
    await client.logout().catch(() => {});
  }
}
