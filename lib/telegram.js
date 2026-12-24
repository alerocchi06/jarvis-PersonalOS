import { fetchT } from "@/lib/fetchTimeout";
// Poche funzioni sottili sopra l'API HTTP di Telegram — niente SDK, non
// serve (Parte 4, A12).

function apiUrl(method) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  return `https://api.telegram.org/bot${token}/${method}`;
}

// Ritorna l'id del messaggio mandato — serve a chi (come la prenotazione
// automatica) deve modificarlo più tardi con editMessageText, dopo un sì
// o un no ai pulsanti. Chi non ne ha bisogno lo ignora, comportamento
// invariato.
export async function sendMessage(chatId, text, replyMarkup) {
  const body = { chat_id: chatId, text };
  if (replyMarkup) body.reply_markup = replyMarkup;
  const res = await fetchT(apiUrl("sendMessage"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return data?.result?.message_id ?? null;
}

// Aggiorna il messaggio di conferma dopo un'azione sui suoi pulsanti (es.
// una cancellazione) — così il messaggio racconta cosa è successo invece
// di restare con pulsanti ormai senza senso.
export async function editMessageText(chatId, messageId, text, replyMarkup) {
  const body = { chat_id: chatId, message_id: messageId, text };
  body.reply_markup = replyMarkup || { inline_keyboard: [] };
  await fetchT(apiUrl("editMessageText"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// Va chiamata sempre dopo un tap su un pulsante — altrimenti il pulsante
// resta a girare sul telefono di chi ha toccato (Parte 4, A12).
export async function answerCallbackQuery(callbackQueryId, text) {
  await fetchT(apiUrl("answerCallbackQuery"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ callback_query_id: callbackQueryId, text }),
  });
}

// Manda un allegato salvato in base64 (vedi appointments.documents) —
// multipart, non JSON: sendDocument di Telegram vuole il file vero nel
// corpo, un file_id o una URL non bastano per un byte che vive solo nel
// nostro database.
export async function sendDocument(chatId, base64Data, filename, mimeType, caption) {
  const bytes = Buffer.from(base64Data, "base64");
  const form = new FormData();
  form.append("chat_id", String(chatId));
  if (caption) form.append("caption", caption);
  form.append("document", new Blob([bytes], { type: mimeType }), filename);
  await fetchT(apiUrl("sendDocument"), { method: "POST", body: form });
}

// Manda una risposta audio (MP3 o WAV) in chat Telegram — usa sendAudio
// così funziona nativamente sia con MP3 (Deepgram/Cartesia/Azure) sia con WAV (Gemini Charon).
export async function sendAudio(chatId, buffer, { filename = "jarvis.mp3", mimeType = "audio/mpeg", title = "Jarvis", caption = "" } = {}) {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append("title", title);
  if (caption) form.append("caption", caption.slice(0, 1024));
  form.append("audio", new Blob([bytes], { type: mimeType }), filename);
  await fetchT(apiUrl("sendAudio"), { method: "POST", body: form });
}

// Il menu "/" del bot in Telegram (l'elenco che compare toccando l'icona
// accanto al campo di scrittura) — senza questo esiste solo per chi si
// ricorda a memoria i comandi, che è sempre stato solo chi lo ha scritto.
// Va richiamata una volta sola (persiste sul lato di Telegram, non nel
// nostro database): vedi app/api/telegram/setup/route.js.
export async function setMyCommands(commands) {
  const res = await fetchT(apiUrl("setMyCommands"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ commands }),
  });
  const data = await res.json().catch(() => null);
  if (!data?.ok) throw new Error(data?.description || "setMyCommands fallita");
  return data;
}

export async function getFileUrl(fileId) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const res = await fetchT(apiUrl("getFile") + `?file_id=${fileId}`);
  const data = await res.json();
  if (!data.ok) throw new Error("impossibile leggere il file audio da Telegram");
  return `https://api.telegram.org/file/bot${token}/${data.result.file_path}`;
}
