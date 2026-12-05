// I testi fissi della barra di cattura (spostati da components/CaptureBar.js il 4 dic 2026, step "spezzare la barra"): le etichette
// delle destinazioni (a schermo e a voce), i suggerimenti che cambiano con l'ora e la soglia delle catture multiple. Puri.

export const DESTINATION_LABELS = {
  task: "Task",
  persone: "Persone",
  finanze: "Soldi",          // dic 2026: i nomi delle schermate (Soldi, Cibo), non quelli vecchi
  nutrizione: "Cibo",
  salute: "Salute",
  obiettivi: "Obiettivi",
  memoria: "Memoria",
  debiti: "Debiti e crediti",
  calendario: "Calendario",
};

// Solo per quello che Jarvis dice a voce (spokenText, mai mostrato a
// schermo) — l'utente scrive in italiano, la conferma a schermo resta in
// italiano (DESTINATION_LABELS sopra), ma quello che sente detto ad alta
// voce è in inglese: gli piace di più su questa voce (ElevenLabs) che
// sull'italiano ci fa un accento marcato.
export const SPOKEN_DESTINATION_LABELS = {
  task: "tasks",
  persone: "people",
  finanze: "finances",
  nutrizione: "nutrition",
  salute: "health",
  obiettivi: "goals",
  memoria: "memory",
  debiti: "debts and credits",
  calendario: "calendar",
};

// Le liste vivono in lib/captureDestinations.js (le usano anche le rotte):
// qui servono solo a decidere se mostrare "Annulla" e "Sposta", la
// sicurezza vera sta nelle rotte.

// Spunti rapidi sopra la barra quando è a fuoco e vuota — come i
// suggerimenti degli assistenti che si vedono in giro, ma con le frasi
// vere che Jarvis capisce. Cambiano con l'ora: la mattina il peso e la
// colazione, la sera la cena. Un tocco mette il pezzo di frase e lascia
// il cursore alla fine: si finisce di scrivere, mai inviato da solo.
export function quickChipsFor(hour) {
  const chips = [];
  if (hour >= 5 && hour < 11) {
    chips.push({ label: "⚖️ Peso", text: "Pesato " });
    chips.push({ label: "🥐 Colazione", text: "A colazione ho mangiato " });
  } else if (hour >= 11 && hour < 15) {
    chips.push({ label: "🍝 Pranzo", text: "A pranzo ho mangiato " });
  } else if (hour >= 18 && hour < 24) {
    chips.push({ label: "🍽️ Cena", text: "A cena ho mangiato " });
  } else {
    chips.push({ label: "🍎 Spuntino", text: "Ho mangiato " });
  }
  chips.push({ label: "💶 Spesa", text: "Ho speso " });
  chips.push({ label: "🛒 Lista", text: "Compra " });
  chips.push({ label: "✅ Task", text: "Devo " });
  chips.push({ label: "📅 Evento", text: "Appuntamento " });
  chips.push({ label: "🤝 Debito", text: "Devo dare " });
  chips.push({ label: "❓ Domanda", text: "Quanto " });
  return chips;
}

// Caratteri, non parole — una frase come "gelato 15 euro" resta ben sotto,
// una nota vocale dettata di getto la supera quasi sempre.
export const MULTI_CAPTURE_MIN_LENGTH = 60;

// Vale la pena chiedere al modello "sono più cose?" (5 dic 2026, brainstorming: ogni frase sopra i 60 caratteri faceva DUE attese,
// la divisione e poi la classificazione, anche quando era una cosa sola). Solo se ci sono segni di più cose: un punto o una virgola o
// un punto e virgola in mezzo, oppure "poi", "anche", "inoltre", "ricordami", "e devo"/"e domani"… Una frase lunga senza questi
// segni ("ho speso 30 euro per la cena con Marco e Giulia al ristorante") va dritta alla classificazione.
export function sembraPiuCose(testo) {
  const t = String(testo || "").trim();
  if (t.length < MULTI_CAPTURE_MIN_LENGTH) return false;
  return /[.;,!?]\s+\S/.test(t) || /\b(poi|anche|inoltre|ricordami|e devo|e domani|e dopodomani|e stasera|e oggi|e lunedì|e martedì|e mercoledì|e giovedì|e venerdì|e sabato|e domenica)\b/i.test(t);
}
