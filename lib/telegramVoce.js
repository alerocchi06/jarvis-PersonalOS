// Regole pure per la risposta vocale su Telegram (Gruppo 3):
// quando arriva una nota vocale (o l'utente chiede esplicitamente un audio),
// Jarvis risponde sia in testo sia con un messaggio audio sintetizzato.

export function vuoleRispostaVocale({ daVocale = false, testo = "" } = {}) {
  if (daVocale) return true;
  const s = String(testo || "").toLowerCase();
  return /\b(rispondi\w*\s+(?:a\s+voce|con\s+un\s+(?:vocale|audio))|mandami\s+un\s+(?:vocale|audio)|dimmelo\s+a\s+voce)\b/.test(s);
}

export function preparaTestoAudioTelegram(risposta, maxChars = 900) {
  const testo = String(risposta || "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[*_`#]+/g, " ")
    .replace(/[•▪◦→←|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!testo) return "";
  if (testo.length <= maxChars) return testo;
  const taglio = testo.slice(0, maxChars);
  const ultimoPunto = Math.max(taglio.lastIndexOf(". "), taglio.lastIndexOf("! "), taglio.lastIndexOf("? "));
  return (ultimoPunto > maxChars * 0.5 ? taglio.slice(0, ultimoPunto + 1) : taglio).trim();
}

export function estensioneDaMime(mime = "audio/mpeg") {
  if (/wav/i.test(mime)) return "wav";
  if (/ogg|opus/i.test(mime)) return "ogg";
  return "mp3";
}
