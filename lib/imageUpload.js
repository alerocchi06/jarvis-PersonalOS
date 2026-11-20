const MAX_BYTES = 8 * 1024 * 1024; // 8MB — oltre non ha senso, è una foto di un piatto o di uno scontrino
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"];

// Stessa validazione per ogni rotta che riceve una foto base64 da leggere col
// modello (nutrizione, scontrini) — tipo e dimensione, prima di spendere una
// chiamata. Ritorna { error } se non valida, altrimenti { base64Image, mediaType }.
export function validateImagePayload(body) {
  const base64Image = typeof body?.image === "string" ? body.image : "";
  const mediaType = typeof body?.mediaType === "string" ? body.mediaType : "";

  if (!base64Image || !ALLOWED_TYPES.includes(mediaType)) {
    return { error: "serve un'immagine (jpeg, png, webp o heic)" };
  }
  if (base64Image.length * 0.75 > MAX_BYTES) {
    return { error: "immagine troppo grande" };
  }
  return { base64Image, mediaType };
}
