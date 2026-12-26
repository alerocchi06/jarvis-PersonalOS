// Jarvis su WhatsApp (dic 2026, richiesta dell'utente: "così posso parlarci da WhatsApp"). Qui la parte PURA, provata in
// tests/whatsapp.test.mjs: la firma di Meta (che il messaggio arrivi davvero da WhatsApp), i comandi a parole, la risposta a una
// cattura e i pezzi di un messaggio in arrivo. La rete sta in lib/whatsapp.js, il giro in app/api/whatsapp/webhook/route.js.
import { createHmac, timingSafeEqual } from "node:crypto";
import { DESTINATION_LABELS } from "./captureTesti.js";

/** Meta firma ogni chiamata: X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(corpo grezzo, segreto dell'app). */
export function firmaValida(corpoGrezzo, intestazione, segreto) {
  if (!segreto || typeof intestazione !== "string" || !intestazione.startsWith("sha256=")) return false;
  const atteso = Buffer.from(createHmac("sha256", segreto).update(corpoGrezzo, "utf8").digest("hex"));
  const arrivato = Buffer.from(intestazione.slice(7));
  return atteso.length === arrivato.length && timingSafeEqual(atteso, arrivato);
}

/** Solo cifre: "+39 333 123 4567" e "393331234567" sono lo stesso numero (WhatsApp manda il secondo). */
export const soloCifre = (n) => String(n || "").replace(/\D/g, "");

/**
 * I messaggi utili dentro una chiamata di Meta: [{ id, da, tipo: "testo"|"audio"|"immagine"|"altro", testo, mediaId, mimeType, inoltrato, quando }].
 * Le conferme di consegna e lettura (statuses) non sono messaggi: si ignorano.
 */
export function messaggiDi(corpo) {
  const out = [];
  for (const entry of corpo?.entry || []) {
    for (const change of entry?.changes || []) {
      for (const m of change?.value?.messages || []) {
        const tipo = m.type === "text" ? "testo" : (m.type === "audio" || m.type === "voice") ? "audio" : m.type === "image" ? "immagine" : "altro";
        out.push({
          id: m.id,
          da: soloCifre(m.from),
          tipo,
          testo: m.text?.body || m.image?.caption || "",
          mediaId: m.audio?.id || m.voice?.id || m.image?.id || null,
          mimeType: m.image?.mime_type || m.audio?.mime_type || m.voice?.mime_type || null,
          inoltrato: Boolean(m.context?.forwarded || m.context?.frequently_forwarded),
          quando: Number(m.timestamp) * 1000 || null,
        });
      }
    }
  }
  return out;
}

/** I comandi a parole (senza la barra di Telegram, ma accettata): oggi, spesa [cose], peso 82,4, incarichi, tieni d'occhio [cosa], aiuto. */
export function comandoDi(testo) {
  const t = String(testo || "").trim();
  if (/^\/?oggi$/i.test(t)) return { tipo: "oggi" };
  if (/^\/?(podcast|briefing(?:\s+vocale)?|leggimi\s+la\s+giornata)$/i.test(t)) return { tipo: "podcast" };
  if (/^\/?(agenti|bot)$/i.test(t)) return { tipo: "agenti" };
  if (/^\/?(doc|docs|file|documenti)$/i.test(t)) return { tipo: "docs" };
  if (/^\/?(voli|volo|check-?in)$/i.test(t)) return { tipo: "voli" };
  if (/^\/(mail|email|posta)$/i.test(t)) return { tipo: "mail" };
  if (/^\/(incarichi|watchlist|watch|tieni[-_ ]?d['’]?occhio)$/i.test(t)) return { tipo: "incarichi" };
  if (/^(?:ok\s+)?(?:intendevo|parlavo\s+di|dico|dicevo)\s+(?:gli\s+|i\s+)?incarichi\b/i.test(t)) return { tipo: "incarichi" };
  if (/^\/?tieni\s+d['’]?occhio$/i.test(t)) return { tipo: "incarichi" };
  const watch = /^(?:\/?tieni\s+d['’]?occhio|(?:puoi\s+|mi\s+)?(?:tieni|tenere|tenermi)\s+d['’]?occhio|(?:aggiungi|metti)\s+(?:a|in|su|nei|negli)\s+(?:tieni\s+d['’]?occhio|incarichi|watchlist)|monitora(?:mi)?)\s*[:,-]?\s*(.+)$/i.exec(t);
  if (watch) {
    const cosa = watch[1]
      .replace(/^(?:per\s+favore\s+|su\s+|per\s+|di\s+|i\s+|gli\s+|le\s+|la\s+|il\s+|lo\s+|l['’])/i, "")
      .replace(/[.!?]+$/, "")
      .trim();
    if (cosa.length >= 2) return { tipo: "tieni_docchio", cosa };
    return { tipo: "incarichi" };
  }
  if (/^\/?(aiuto|help|comandi)$/i.test(t)) return { tipo: "aiuto" };
  const spesa = /^\/?spesa(?:\s*[:,-]?\s*(.+))?$/i.exec(t);
  if (spesa) return { tipo: "spesa", cose: spesa[1] ? spesa[1].split(/\s*,\s*|\s+e\s+/).map((x) => x.trim()).filter(Boolean) : [] };
  const peso = /^\/?peso\s+(\d{2,3}(?:[.,]\d{1,2})?)\s*(kg)?$/i.exec(t);
  if (peso) return { tipo: "peso", kg: Number(peso[1].replace(",", ".")) };
  return null;
}

export const AIUTO = [
  "Scrivimi come in Jarvis:",
  "• «ho speso 12 euro di pizza», «devo chiamare Marco», «domani alle 15 dentista» → lo salvo dove va",
  "• «ricordami 1 ora prima della lezione di pagare» o «ricordami alle 18 di chiamare» → ti avviso all'ora giusta",
  "• «tieni d'occhio Coldplay» → lo aggiungo a Incarichi → Tieni d'occhio e ti avviso su novità e biglietti",
  "• foto / screenshot / Ray-Ban Meta → riconosco appuntamenti, piatti (con calorie), lavagne/appunti e domande visive",
  "• una domanda («che lezioni ho domani?») o un vocale → ti rispondo (ai vocali rispondo anche a voce)",
  "Comandi: «oggi», «/sera» (riepilogo di oggi), «/libero» (spazi liberi), «/spese» (spese del mese), «/esami» (conto alla rovescia), «/incarichi», «/mail», «/podcast» (briefing audio), «/voli», «/agenti», «/doc», «spesa» o «spesa latte, uova», «peso 82,4».",
].join("\n");

/** La conferma di una cattura, in testo (su WhatsApp niente pulsanti). */
export function rispostaCattura(r) {
  if (!r) return "⚠️ Non sono riuscito a salvarla: riprova.";
  if (r.azione === "elimina") return r.trovato ? `🗑 Eliminato: «${r.titolo}»` : r.ambiguo ? "Ho trovato più appuntamenti simili: scrivimi meglio quale (titolo o orario)." : "Non ho trovato nessun appuntamento che corrisponda.";
  if (r.destinazione === "email") return "✉️ Le mail le preparo nell'app, dove puoi controllarle prima di mandarle.";
  const dove = DESTINATION_LABELS[r.destinazione] || r.destinazione || "Jarvis";
  return `✅ ${dove}${r.titolo ? `: ${r.titolo}` : ""}${r.sicurezza === "bassa" ? "\n(non ne sono sicuro: se è sbagliato, spostala dall'app)" : ""}`;
}

/** WhatsApp accetta al massimo 4096 caratteri per messaggio: si taglia con i puntini. */
export const accorcia = (t, max = 3900) => (String(t || "").length > max ? `${String(t).slice(0, max - 1)}…` : String(t || ""));

/** Il download di un vocale porta la chiave di Meta: si fa solo verso un indirizzo https di Meta (dic 2026). */
const DOMINI_META = ["fbsbx.com", "facebook.com", "fbcdn.net", "whatsapp.net"];
export function indirizzoDiMeta(url) {
  try { const u = new URL(url); return u.protocol === "https:" && DOMINI_META.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`)); } catch { return false; }
}

// ── Strada Twilio (sandbox WhatsApp, 5 dic 2026) ────────────────────────────────────────────────────────────────────────────

/**
 * Twilio manda ogni messaggio come modulo (From=whatsapp:+39…, Body, MessageSid, NumMedia, MediaUrl0, MediaContentType0):
 * qui diventa la stessa forma dei messaggi di Meta. Un vocale è un allegato audio; ogni altro allegato è "altro".
 */
export function messaggioTwilio(p) {
  const get = (k) => (typeof p?.get === "function" ? p.get(k) : p?.[k]) ?? "";
  const id = String(get("MessageSid"));
  if (!id) return null;
  const allegati = Number(get("NumMedia")) || 0;
  const tipoFile = String(get("MediaContentType0"));
  const tipo = allegati > 0 ? (tipoFile.startsWith("audio/") ? "audio" : tipoFile.startsWith("image/") ? "immagine" : "altro") : "testo";
  return { id, da: soloCifre(get("From")), tipo, testo: String(get("Body")), mediaUrl: allegati > 0 ? String(get("MediaUrl0")) : null, mimeType: allegati > 0 ? (tipoFile || null) : null, inoltrato: false, quando: null };
}

/** Twilio accetta al massimo 1600 caratteri per messaggio: un testo lungo parte in più pezzi, tagliati dove va a capo. */
export function pezziTwilio(testo, max = 1500) {
  const t = String(testo || "");
  const out = [];
  let resto = t;
  while (resto.length > max) {
    let taglio = resto.lastIndexOf("\n", max);
    if (taglio < max / 2) taglio = resto.lastIndexOf(" ", max);
    if (taglio < max / 2) taglio = max;
    out.push(resto.slice(0, taglio).trimEnd());
    resto = resto.slice(taglio).replace(/^\s+/, "");
  }
  if (resto || !out.length) out.push(resto);
  return out;
}

/** Il download di un vocale porta le chiavi di Twilio: solo verso https://api.twilio.com, mai dove dica il messaggio. */
export function indirizzoDiTwilio(url) {
  try { const u = new URL(url); return u.protocol === "https:" && u.hostname === "api.twilio.com"; } catch { return false; }
}

/** Twilio firma ogni chiamata: X-Twilio-Signature = base64(HMAC-SHA1(indirizzo + ogni chiave+valore del modulo in ordine, Auth Token)). */
export function firmaTwilioValida(indirizzo, parametri, intestazione, token) {
  if (!token || typeof intestazione !== "string" || !intestazione) return false;
  const voci = [...(typeof parametri?.entries === "function" ? parametri.entries() : Object.entries(parametri || {}))];
  const dati = indirizzo + voci.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => k + v).join("");
  const atteso = Buffer.from(createHmac("sha1", token).update(dati, "utf8").digest("base64"));
  const arrivato = Buffer.from(intestazione);
  return atteso.length === arrivato.length && timingSafeEqual(atteso, arrivato);
}
