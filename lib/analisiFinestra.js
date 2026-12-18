import { preparaFoto } from "./fotoComando.js";

// Il proxy verifica la sessione. Richiediamo inoltre un invio dalla stessa origine.
export async function analisiFinestra(request, rispondiSuScreenshot) {
  const fine = (text, status) => new Response(text, { status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });
  if (request.headers.get("origin") !== new URL(request.url).origin ||
      request.headers.get("x-jarvis-preview") !== "confirmed") return fine("Invio non autorizzato", 403);
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) return fine("Formato non valido", 415);
  if (Number(request.headers.get("content-length")) > 4000000) return fine("Immagine troppo grande", 413);
  const dati = await request.formData().catch(() => null);
  const immagine = dati?.get("immagine");
  const domanda = dati?.get("domanda");
  if (!(immagine instanceof Blob) || !immagine.size || immagine.size > 3800000 ||
      typeof domanda !== "string" || domanda.length > 1200) return fine("Dati non validi", 400);
  const foto = await preparaFoto(immagine);
  if (foto.mediaType !== "image/jpeg") return fine("Serve un JPEG", 415);
  const risposta = await rispondiSuScreenshot({ ...foto, domanda });
  return risposta ? fine(risposta, 200) : fine("Analisi non disponibile", 503);
}
