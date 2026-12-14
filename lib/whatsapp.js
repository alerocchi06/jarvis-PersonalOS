// Jarvis su WhatsApp, la parte che parla con Meta (WhatsApp Cloud API, gratuita per i messaggi che inizi tu e per le risposte entro
// 24 ore). Le variabili, tutte sul server (Vercel), mai nel codice:
//   WHATSAPP_TOKEN            la chiave che dà Meta (pagina "API Setup" dell'app)
//   WHATSAPP_PHONE_NUMBER_ID  l'identificativo del numero di Jarvis (stessa pagina)
// La parte pura sta in lib/whatsappTesti.js; il giro dei messaggi in app/api/whatsapp/webhook/route.js. Guida: docs/whatsapp.md.
import { fetchT } from "@/lib/fetchTimeout";
import { indirizzoDiMeta, pezziTwilio, soloCifre } from "@/lib/whatsappTesti";
import { formattaNotificaWhatsApp, puoInviareWhatsAppNotifica, eErroreMetaTemporaneo } from "@/lib/whatsappNotifica";

const GRAPH = "https://graph.facebook.com/v21.0";
const auth = () => ({ Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` });
const attesa = (ms) => new Promise((r) => setTimeout(r, ms));
const ATTESE_RETRY_MS = [800, 2000];

// Chiamata POST verso Meta con retry automatico (fino a 3 tentativi) solo su errori temporanei
// (es. "is_transient: true" / code 2 "Service temporarily unavailable", 429, 5xx o timeout di rete).
async function postMetaConRetry(url, init, etichetta) {
  let ultimoErrore = null;
  for (let tentativo = 0; tentativo <= ATTESE_RETRY_MS.length; tentativo++) {
    try {
      const r = await fetchT(url, init);
      if (r.ok) return r;
      const body = (await r.text().catch(() => "")).slice(0, 240);
      ultimoErrore = new Error(`${etichetta}: ${r.status} ${body}`);
      if (!eErroreMetaTemporaneo(r.status, body) || tentativo === ATTESE_RETRY_MS.length) {
        throw ultimoErrore;
      }
      await attesa(ATTESE_RETRY_MS[tentativo]);
    } catch (err) {
      if (err === ultimoErrore) throw err;
      ultimoErrore = err;
      if (tentativo === ATTESE_RETRY_MS.length) throw err;
      await attesa(ATTESE_RETRY_MS[tentativo]);
    }
  }
  throw ultimoErrore;
}

export const whatsappConfigurato = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

/** Manda un messaggio di testo a un numero (solo cifre, col prefisso: 39…); spezza automaticamente oltre 3900 caratteri. */
export async function inviaTesto(a, testo) {
  for (const parte of pezziTwilio(testo, 3900)) {
    await postMetaConRetry(
      `${GRAPH}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: "POST",
        headers: { ...auth(), "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", to: a, type: "text", text: { body: parte, preview_url: false } }),
      },
      "invio WhatsApp fallito",
    );
  }
}

/** Carica un audio MP3 su Meta e lo invia come messaggio vocale/audio reale su WhatsApp. */
export async function inviaAudio(a, buffer, mimeType = "audio/mpeg") {
  if (!buffer?.length) throw new Error("audio vuoto");
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", mimeType);
  form.append("file", new Blob([buffer], { type: mimeType }), "briefing.mp3");
  const up = await postMetaConRetry(
    `${GRAPH}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/media`,
    { method: "POST", headers: auth(), body: form },
    "upload audio WhatsApp fallito",
  );
  const { id } = await up.json();
  if (!id) throw new Error("upload audio WhatsApp: id mancante");
  await postMetaConRetry(
    `${GRAPH}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: "POST",
      headers: { ...auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: a, type: "audio", audio: { id } }),
    },
    "invio audio WhatsApp fallito",
  );
}

/** Invia una notifica di Jarvis al numero WhatsApp personale (gratis nella finestra 24h; se fuori finestra o non configurato non blocca nulla). */
export async function inviaNotificaWhatsApp({ title = "", body = "", testo = "" } = {}) {
  if (!puoInviareWhatsAppNotifica(process.env)) return { ok: false, motivo: "non-configurato" };
  const msg = formattaNotificaWhatsApp({ title, body, testo });
  if (!msg) return { ok: false, motivo: "vuoto" };
  try {
    await inviaTesto(soloCifre(process.env.WHATSAPP_MIO_NUMERO), msg);
    return { ok: true };
  } catch (err) {
    console.error("notifica WhatsApp non inviata (es. finestra 24h chiusa):", err?.message || err);
    return { ok: false, motivo: "errore" };
  }
}

// 20 MB: sotto il tetto della trascrizione (25 MB), ben sopra un vocale vero (un minuto ≈ 100 KB)
const MAX_BYTE = 20 * 1024 * 1024;

/** Scarica un vocale: prima l'indirizzo del file (vale pochi minuti), poi il file, sempre con la chiave. */
export async function scaricaMedia(mediaId) {
  const info = await fetchT(`${GRAPH}/${encodeURIComponent(mediaId)}`, { headers: auth() });
  if (!info.ok) throw new Error(`media WhatsApp non trovato: ${info.status}`);
  const { url, mime_type, file_size } = await info.json();
  // la chiave viaggia anche nel download: solo verso un indirizzo di Meta, mai dove dica la risposta (dic 2026)
  if (!indirizzoDiMeta(url)) throw new Error("media WhatsApp: indirizzo di download non di Meta");
  if (Number(file_size) > MAX_BYTE) throw new Error("vocale troppo lungo");
  const file = await fetchT(url, { headers: auth() });
  if (!file.ok) throw new Error(`download WhatsApp fallito: ${file.status}`);
  if (Number(file.headers.get("content-length")) > MAX_BYTE) throw new Error("vocale troppo lungo");   // prima di scaricarlo in memoria
  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length > MAX_BYTE) throw new Error("vocale troppo lungo");
  return { buffer, tipo: mime_type || "audio/ogg" };
}
