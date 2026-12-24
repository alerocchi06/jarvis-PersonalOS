// Pipeline "Audio lezione -> Riassunto + Flashcard FSRS" (Università):
// validazione file audio/trascrizione, parsing sicuro del JSON prodotto dal modello
// e conversione in carte pronte per la sezione Ripasso. Logica pura: zero rete, zero AI.
import { pulisciTestoEsterno } from "./scudoTesto.js";

export const ESTENSIONI_AUDIO_LEZIONE = new Set([".m4a", ".mp3", ".wav", ".webm", ".ogg", ".mp4", ".aac"]);
export const MAX_AUDIO_BYTES = 24 * 1024 * 1024; // 24 MB (limite sicuro per Whisper)

export function validaFileAudioLezione(file) {
  if (!file || typeof file !== "object") return { ok: false, error: "Scegli un file audio di una lezione." };
  const nome = String(file.name || "").trim();
  const tipo = String(file.type || "").toLowerCase();
  const m = /(\.[a-z0-9]+)$/i.exec(nome);
  const extOk = Boolean(m && ESTENSIONI_AUDIO_LEZIONE.has(m[1].toLowerCase()));
  const mimeOk = tipo.startsWith("audio/") || tipo === "video/mp4" || tipo === "video/webm";
  if (!extOk && !mimeOk) {
    return { ok: false, error: "Formato non supportato: usa .m4a, .mp3, .wav, .ogg o .webm." };
  }
  const size = Number(file.size || 0);
  if (size <= 0) return { ok: false, error: "Il file audio è vuoto." };
  if (size > MAX_AUDIO_BYTES) {
    return { ok: false, error: "File troppo grande (massimo 24 MB). Dividi la registrazione o incolla la trascrizione." };
  }
  return { ok: true };
}

export function preparaTrascrizioneLezione(testo, maxChars = 18000) {
  const pulito = pulisciTestoEsterno(String(testo || ""))
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return pulito.length > maxChars ? `${pulito.slice(0, maxChars)}\n[…trascrizione troncata…]` : pulito;
}

export function parseSintesiLezione(raw, titoloFallback = "Lezione") {
  const s = String(raw || "").trim();
  if (!s) return null;
  const match = s.match(/\{[\s\S]*\}/);
  if (!match) return null;
  let obj;
  try {
    obj = JSON.parse(match[0]);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object") return null;
  const titolo = String(obj.titolo || titoloFallback || "Lezione").trim().slice(0, 100) || "Lezione";
  const riassunto = String(obj.riassunto || "").trim().slice(0, 1400);
  const puntiChiave = (Array.isArray(obj.puntiChiave) ? obj.puntiChiave : [])
    .map((p) => String(p || "").trim().slice(0, 220))
    .filter(Boolean)
    .slice(0, 8);
  const flashcard = (Array.isArray(obj.flashcard) ? obj.flashcard : [])
    .map((c) => ({
      domanda: String(c?.domanda || "").trim().slice(0, 260),
      risposta: String(c?.risposta || "").trim().slice(0, 600),
    }))
    .filter((c) => c.domanda.length >= 8 && c.risposta.length >= 6)
    .slice(0, 8);
  if (!riassunto && !puntiChiave.length && !flashcard.length) return null;
  return { titolo, riassunto, puntiChiave, flashcard };
}

export function costruisciCarteDaLezione({ materia, titolo, flashcard = [], oggi, nuovaCartaFn, makeId }) {
  const mat = String(materia || "Generale").trim() || "Generale";
  const fonte = String(titolo || "Lezione audio").trim().slice(0, 60);
  return (Array.isArray(flashcard) ? flashcard : [])
    .filter((c) => c?.domanda && c?.risposta)
    .slice(0, 8)
    .map((c, idx) => {
      const id = typeof makeId === "function" ? makeId(idx) : `lez-${Date.now()}-${idx}`;
      const base = nuovaCartaFn({ id, materia: mat, testo: c.domanda.slice(0, 110), oggi });
      return {
        ...base,
        qa: { d: c.domanda, r: `${c.risposta} [${fonte}]` },
      };
    });
}
