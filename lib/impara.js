import { APP } from "./app.js";
import { looksSensitive } from "./finanza.js";
// "Cosa so di te": dopo una conversazione Jarvis può proporre UNA cosa stabile che ha
// imparato di te ("Preferisci le mail brevi", "Marco è tuo fratello") e la salva in memoria
// solo se tocchi Sì. Qui la parte pura: la richiesta al modello e il controllo della risposta.
export const SYSTEM_IMPARA = `Sei ${APP.nome}. Leggi lo scambio fra Mario e te e decidi se Mario ha detto, NELLA SUA domanda, qualcosa di STABILE su di sé che vale la pena ricordare: una preferenza, un'abitudine, una persona e chi è per lui, un obiettivo di lungo periodo, un'informazione fissa (dove vive, cosa studia). NON ricordare: richieste del momento, domande, cose già note, dati della risposta, opinioni su fatti, e MAI soldi, importi o conti.
Rispondi SOLO con JSON: {"fatto":"<una frase breve in italiano, al presente, che parla di Mario in terza persona>"} oppure {"fatto":null}. Nel dubbio, null.`;

export function buildImparaPrompt(q, a, tutte = []) {
  // Va all'AI gratuita: le note di soldi o di salute non escono (restano per il controllo dei doppioni, che è locale).
  const known = tutte.filter((k) => !looksSensitive(k));
  const gia = known.length ? `\n\nGià saputo (non ripeterlo):\n${known.slice(0, 20).map((k) => `- ${String(k).slice(0, 120)}`).join("\n")}` : "";
  return `Domanda di Mario: ${String(q).slice(0, 400)}\nRisposta di ${APP.nome}: ${String(a).slice(0, 500)}${gia}`;
}

// Il fatto proposto, ripulito; null se è vuoto, troppo lungo, sembra un link o parla di soldi.
export function parseFatto(text, isMoney = () => false) {
  const m = String(text || "").match(/\{[\s\S]*\}/);
  if (!m) return null;
  let d;
  try { d = JSON.parse(m[0]); } catch { return null; }
  const f = typeof d?.fatto === "string" ? d.fatto.replace(/\s+/g, " ").trim() : "";
  if (f.length < 8 || f.length > 140 || /https?:|www\./i.test(f) || /^null$/i.test(f) || isMoney(f)) return null;
  return f;
}

// Già presente (quasi) uguale fra le note: non si propone di nuovo.
export function giaNoto(fatto, known = []) {
  const n = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();
  const f = n(fatto);
  return known.some((k) => { const x = n(k); return x === f || x.includes(f) || f.includes(x); });
}
