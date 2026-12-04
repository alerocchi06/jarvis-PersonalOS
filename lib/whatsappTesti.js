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
 * I messaggi utili dentro una chiamata di Meta: [{ id, da, tipo: "testo"|"audio"|"altro", testo, mediaId, quando }].
 * Le conferme di consegna e lettura (statuses) non sono messaggi: si ignorano.
 */
export function messaggiDi(corpo) {
  const out = [];
  for (const entry of corpo?.entry || []) {
    for (const change of entry?.changes || []) {
      for (const m of change?.value?.messages || []) {
        const tipo = m.type === "text" ? "testo" : (m.type === "audio" || m.type === "voice") ? "audio" : "altro";
        out.push({ id: m.id, da: soloCifre(m.from), tipo, testo: m.text?.body || "", mediaId: m.audio?.id || m.voice?.id || null, quando: Number(m.timestamp) * 1000 || null });
      }
    }
  }
  return out;
}

/** I comandi a parole (senza la barra di Telegram, ma accettata): oggi, spesa [cose], peso 82,4, aiuto. */
export function comandoDi(testo) {
  const t = String(testo || "").trim();
  if (/^\/?oggi$/i.test(t)) return { tipo: "oggi" };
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
  "• una domanda («che lezioni ho domani?») → ti rispondo",
  "• un vocale → lo trascrivo e faccio lo stesso",
  "Comandi: «oggi» (la giornata), «spesa» (la lista) o «spesa latte, uova», «peso 82,4».",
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
