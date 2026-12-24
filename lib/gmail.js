import { fetchT } from "@/lib/fetchTimeout";
// Poche funzioni sottili sopra le API di Google — niente SDK, stesso
// principio di lib/telegram.js. Lettura posta (gmail.readonly), bozze/invio
// SOLO dopo conferma esplicita dell'utente (gmail.compose), e calendario
// (calendar.events) per sincronizzare gli appuntamenti.

const SCOPE = "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.compose https://www.googleapis.com/auth/calendar.events";

export const OAUTH_STATE_COOKIE = "google_oauth_state";

function redirectUri() {
  return process.env.GOOGLE_REDIRECT_URI;
}

// access_type=offline + prompt=consent: senza prompt=consent, ri-autorizzare
// un'app già autorizzata in passato NON restituisce un nuovo refresh token
// (Google lo manda solo la prima volta) — se mai servisse riconnettere dopo
// una revoca, questo garantisce che arrivi sempre.
// `scegliAccount`: per aggiungere UN'ALTRA casella (dic 2026) Google deve chiedere quale account usare, invece di
// riprendere in silenzio quello già aperto nel browser.
export const ADD_ACCOUNT_COOKIE = "google_aggiungi";
export function getGoogleAuthUrl(state, { scegliAccount = false } = {}) {
  const params = new URLSearchParams({
    state,
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPE,
    access_type: "offline",
    prompt: scegliAccount ? "select_account consent" : "consent",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeCodeForTokens(code) {
  const res = await fetchT("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.refresh_token) {
    throw new Error(`scambio codice Google fallito: ${data?.error_description || data?.error || res.status}`);
  }
  return data; // { access_token, refresh_token, expires_in, ... }
}

// L'access token dura un'ora — invece di tenerlo in giro con una scadenza
// da controllare, se ne chiede uno nuovo a ogni giro di controllo (il
// refresh token non scade e questa chiamata costa pochissimo).
export async function getAccessToken(refreshToken) {
  const res = await fetchT("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      grant_type: "refresh_token",
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) {
    const err = new Error(`rinnovo token Google fallito: ${data?.error_description || data?.error || res.status}`);
    // "invalid_grant" = il permesso non vale più (scaduto o revocato): serve ricollegare. Ogni altro errore è
    // passeggero (rete, Google giù) e non va spacciato per un collegamento rotto.
    err.scaduto = data?.error === "invalid_grant";
    throw err;
  }
  return data.access_token;
}

export async function getGmailAddress(accessToken) {
  const res = await fetchT("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`lettura profilo Gmail fallita: ${res.status}`);
  const data = await res.json();
  return data.emailAddress;
}

// Frasi da conferma vera, non da pubblicità — usate solo quando l'utente
// non ha impostato un filtro suo (evento/artista) in Impostazioni. Prima
// c'erano anche "biglietti"/"ticket" al plurale/generico: sono la stessa
// lingua di ogni newsletter promozionale (una email di Italo su un'offerta
// treni è passata proprio per questo, verificato in pratica) — frasi più
// personali ("il tuo biglietto", "e-ticket") e l'esclusione delle
// categorie Gmail Promozioni/Social tagliano la maggior parte di quel
// rumore senza sapere in anticipo l'evento.
// "after:" in secondi Unix limita ai messaggi arrivati dall'ultimo giro,
// altrimenti ogni controllo ritroverebbe (e riavviserebbe di) le stesse
// email vecchie.
// Voli, treni e soggiorni (13 nov 2026): le conferme di queste compagnie e siti usano parole diverse da "il tuo biglietto" (easyJet:
// "booking confirmation", Booking: "conferma della prenotazione", Airbnb: "prenotazione confermata"…). Si cercano per MITTENTE più una
// parola di conferma: le newsletter e le offerte restano fuori (anche dalle categorie Promozioni/Social), e poi l'estrazione resta severa
// sulla data — niente evento senza una data chiara.
export const MITTENTI_VIAGGI = [
  "easyjet.com", "ryanair.com", "wizzair.com", "emirates.com", "ita-airways.com", "qatarairways.com",
  "vueling.com", "volotea.com", "lufthansa.com", "airfrance.fr", "airfrance.it", "klm.com",
  "britishairways.com", "iberia.com", "turkishairlines.com", "transavia.com", "neosair.it", "eurowings.com", "swiss.com", "flytap.com",
  "trenitalia.com", "italotreno.it", "thetrainline.com", "trainline.com", "skyscanner.net", "skyscanner.com", "booking.com", "airbnb.com", "airbnb.it",
  // biglietti di concerti, partite ed eventi (14 nov 2026): TicketOne, Ticketoo, Vivaticket, Ticketmaster e Dice
  "ticketone.it", "ticketoo.com", "ticketoo.it", "vivaticket.com", "vivaticket.it", "ticketmaster.it", "ticketmaster.com", "dice.fm",
  // prenotazioni di ristoranti (dic 2026, idea 37: appuntamenti confermati dalla posta)
  "thefork.it", "thefork.com", "quandoo.it", "quandoo.com",
];
const PAROLE_CONFERMA = '"conferma" OR "confirmation" OR "confirmed" OR "prenotazione" OR "reservation" OR "itinerary" OR "itinerario" OR "biglietto" OR "biglietti" OR "e-ticket" OR "booking" OR "ordine" OR "order"';

export function buildSearchQuery(userQuery, afterDate) {
  const terms = userQuery?.trim()
    ? userQuery.trim()
    : `("il tuo biglietto" OR "e-ticket" OR "biglietto elettronico" OR "your ticket" OR "conferma d'acquisto" OR "order confirmation" OR "prenotazione confermata" OR "appuntamento confermato" OR "reservation confirmed" OR "booking confirmed" OR "conferma appuntamento" OR "conferma prenotazione" OR (has:attachment filename:pdf ("biglietto" OR "biglietti" OR "ticket" OR "tickets")) OR (from:(${MITTENTI_VIAGGI.join(" OR ")}) (${PAROLE_CONFERMA}))) -category:promotions -category:social`;
  const afterSeconds = Math.floor(new Date(afterDate).getTime() / 1000);
  return `${terms} after:${afterSeconds}`;
}

// Ritorna solo mittente/oggetto/anteprima/link — mai il corpo intero del
// messaggio: basta a capire se è rilevante e a mandarlo su Telegram, non
// serve altro e così non si porta in giro più posta del necessario.
export async function findTicketEmails({ refreshToken, query, sinceDate }) {
  const accessToken = await getAccessToken(refreshToken);
  const q = buildSearchQuery(query, sinceDate);

  const listRes = await fetchT(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${new URLSearchParams({ q, maxResults: "10" })}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!listRes.ok) throw new Error(`ricerca Gmail fallita: ${listRes.status}`);
  const listData = await listRes.json();
  const messageIds = (listData.messages || []).map((m) => m.id);
  if (messageIds.length === 0) return [];

  const messages = await Promise.all(
    messageIds.map(async (id) => {
      const params = new URLSearchParams({ format: "metadata" });
      params.append("metadataHeaders", "From");
      params.append("metadataHeaders", "Subject");
      const res = await fetchT(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?${params.toString()}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!res.ok) return null;
      const data = await res.json();
      const headers = data.payload?.headers || [];
      const from = headers.find((h) => h.name === "From")?.value || "";
      const subject = headers.find((h) => h.name === "Subject")?.value || "(senza oggetto)";
      return { id, from, subject, snippet: data.snippet || "" };
    })
  );
  return messages.filter(Boolean);
}

// Gmail incapsula base64 "url-safe" (- e _ al posto di + e /, spesso senza
// padding) — Buffer di Node non lo capisce da solo, va convertito prima.
function decodeBase64Url(data) {
  const base64 = data.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(base64, "base64");
}

// Cammina l'albero delle "parts" di un messaggio (multipart/alternative
// dentro multipart/mixed, spesso più livelli) raccogliendo il primo testo
// leggibile e ogni allegato vero (un file con un nome, non un'altra parte
// di solo testo) — un messaggio semplice non ha "parts" affatto, il corpo
// sta direttamente in payload.body.
function walkParts(part, state) {
  if (!part) return;
  const mimeType = part.mimeType || "";
  if (part.filename && part.body?.attachmentId) {
    state.attachments.push({ attachmentId: part.body.attachmentId, filename: part.filename, mimeType });
  } else if (mimeType === "text/plain" && part.body?.data && !state.bodyText) {
    state.bodyText = decodeBase64Url(part.body.data).toString("utf-8");
  } else if (mimeType === "text/html" && part.body?.data && !state.htmlText) {
    state.htmlText = decodeBase64Url(part.body.data).toString("utf-8");
  }
  for (const child of part.parts || []) walkParts(child, state);
}

// Corpo (solo testo — se la mail è solo HTML, i tag vengono tolti alla
// buona: basta a un modello per capire di cosa parla, non serve un parser
// HTML vero) ed elenco allegati di un messaggio — a differenza di
// findTicketEmails, letto per intero: serve per capire SE è davvero un
// biglietto e per QUALE evento, non solo se sembra rilevante dall'oggetto.
export async function getMessageContent({ refreshToken, messageId }) {
  const accessToken = await getAccessToken(refreshToken);
  const res = await fetchT(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}?format=full`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) throw new Error(`lettura messaggio Gmail fallita: ${res.status}`);
  const data = await res.json();

  const state = { bodyText: null, htmlText: null, attachments: [] };
  walkParts(data.payload, state);

  let bodyText = state.bodyText;
  if (!bodyText && state.htmlText) {
    bodyText = state.htmlText
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  return { bodyText: bodyText || "", attachments: state.attachments };
}

// Il byte vero di un allegato — mai scaricato per ogni candidato, solo per
// quelli che l'estrazione (lib/ticketExtraction.js) ha già confermato
// essere un biglietto vero. Riconvertito in base64 "normale": è quello
// che il resto dell'app già usa per i documenti allegati agli appuntamenti
// (vedi app/api/appointments/[id]/documents/route.js), un solo formato in
// giro invece di due.
export async function getAttachmentData({ refreshToken, messageId, attachmentId }) {
  const accessToken = await getAccessToken(refreshToken);
  const res = await fetchT(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}/attachments/${attachmentId}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) throw new Error(`lettura allegato Gmail fallita: ${res.status}`);
  const data = await res.json();
  return decodeBase64Url(data.data).toString("base64");
}

// Ricerca libera nella posta (sola lettura): la sintassi è quella di Gmail
// ("from:marco", "is:unread", "subject:fattura"). Restituisce al massimo `max`
// messaggi con mittente, oggetto, data e un'anteprima — mai il testo intero.
export async function searchMail({ refreshToken, query, max = 8 }) {
  const accessToken = await getAccessToken(refreshToken);
  const q = String(query || "").trim().slice(0, 200);
  const listRes = await fetchT(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${new URLSearchParams({ q, maxResults: String(Math.min(Math.max(1, max), 10)) })}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!listRes.ok) throw new Error(`ricerca Gmail fallita: ${listRes.status}`);
  const ids = ((await listRes.json()).messages || []).map((m) => m.id);
  const messages = await Promise.all(
    ids.map(async (id) => {
      const params = new URLSearchParams({ format: "metadata" });
      for (const h of ["From", "Subject", "Date", "List-Unsubscribe", "Auto-Submitted", "Precedence"]) params.append("metadataHeaders", h);
      const res = await fetchT(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?${params.toString()}`, { headers: { Authorization: `Bearer ${accessToken}` } });
      if (!res.ok) return null;
      const data = await res.json();
      const h = (name) => (data.payload?.headers || []).find((x) => x.name.toLowerCase() === name.toLowerCase())?.value || "";
      const autoSub = h("Auto-Submitted").trim().toLowerCase();
      return {
        id,
        da: h("From").slice(0, 120),
        oggetto: h("Subject").slice(0, 160) || "(senza oggetto)",
        data: h("Date"),
        anteprima: (data.snippet || "").slice(0, 200),
        non_letta: (data.labelIds || []).includes("UNREAD"),
        lista: Boolean(h("List-Unsubscribe")),
        automatica: Boolean(autoSub && autoSub !== "no"),
        massa: /^(bulk|list|junk)$/i.test(h("Precedence").trim()),
      };
    })
  );
  return messages.filter(Boolean);
}

// Metadati di un messaggio per rispondere nel thread giusto (Reply-To/From, Subject, Message-ID, References, threadId).
export async function getReplyHeaders({ refreshToken, messageId }) {
  const accessToken = await getAccessToken(refreshToken);
  const params = new URLSearchParams({ format: "metadata" });
  for (const h of ["From", "Reply-To", "Subject", "Message-ID", "References"]) params.append("metadataHeaders", h);
  const res = await fetchT(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}?${params.toString()}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) throw new Error(`lettura intestazioni Gmail fallita: ${res.status}`);
  const data = await res.json();
  const h = (name) => (data.payload?.headers || []).find((x) => x.name.toLowerCase() === name.toLowerCase())?.value || "";
  return {
    threadId: data.threadId || null,
    from: h("From"),
    replyTo: h("Reply-To"),
    subject: h("Subject"),
    messageIdHeader: h("Message-ID"),
    references: h("References"),
  };
}

// Invia una email tramite Gmail (chiamata SOLO da /api/jarvis/azione dopo il tocco su Conferma).
export async function sendGmailMessage({ refreshToken, raw, threadId = null }) {
  const accessToken = await getAccessToken(refreshToken);
  const res = await fetchT("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw, ...(threadId ? { threadId } : {}) }),
  });
  if (res.status === 401 || res.status === 403) {
    const err = new Error("permesso invio Gmail mancante");
    err.permessoMancante = true;
    throw err;
  }
  if (!res.ok) throw new Error(`invio Gmail fallito: ${res.status}`);
  return res.json();
}

// Salva una bozza su Gmail (chiamata SOLO dopo il tocco su Conferma).
export async function createGmailDraft({ refreshToken, raw, threadId = null }) {
  const accessToken = await getAccessToken(refreshToken);
  const res = await fetchT("https://gmail.googleapis.com/gmail/v1/users/me/drafts", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message: { raw, ...(threadId ? { threadId } : {}) } }),
  });
  if (res.status === 401 || res.status === 403) {
    const err = new Error("permesso bozze Gmail mancante");
    err.permessoMancante = true;
    throw err;
  }
  if (!res.ok) throw new Error(`salvataggio bozza Gmail fallito: ${res.status}`);
  return res.json();
}

