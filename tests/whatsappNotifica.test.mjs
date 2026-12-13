import { test } from "node:test";
import assert from "node:assert/strict";
import { formattaNotificaWhatsApp, puoInviareWhatsAppNotifica, componiTitoloNotifica } from "../lib/whatsappNotifica.js";

test("puoInviareWhatsAppNotifica è vero solo quando token, phone id e numero personale ci sono", () => {
  assert.equal(puoInviareWhatsAppNotifica({}), false);
  assert.equal(puoInviareWhatsAppNotifica({ WHATSAPP_TOKEN: "EAA", WHATSAPP_PHONE_NUMBER_ID: "123" }), false);
  assert.equal(puoInviareWhatsAppNotifica({ WHATSAPP_TOKEN: "EAA", WHATSAPP_PHONE_NUMBER_ID: "123", WHATSAPP_MIO_NUMERO: "   " }), false);
  assert.equal(puoInviareWhatsAppNotifica({ WHATSAPP_TOKEN: "EAA", WHATSAPP_PHONE_NUMBER_ID: "123", WHATSAPP_MIO_NUMERO: "393331234567" }), true);
});

test("formattaNotificaWhatsApp combina titolo e testo completo senza ripetizioni e rispetta il limite", () => {
  assert.equal(
    formattaNotificaWhatsApp({ title: "📬 Posta", body: "breve", testo: "Hai 2 email importanti oggi." }),
    "*📬 Posta*\nHai 2 email importanti oggi.",
  );
  assert.equal(
    formattaNotificaWhatsApp({ title: "Jarvis", body: "Ricordati di bere acqua" }),
    "*Jarvis*\nRicordati di bere acqua",
  );
  assert.equal(
    formattaNotificaWhatsApp({ title: "Esame domani", body: "Esame domani" }),
    "*Esame domani*",
  );
  assert.equal(formattaNotificaWhatsApp({ title: "", body: "" }), "");

  const lungo = formattaNotificaWhatsApp({ title: "Ricerca", testo: "a".repeat(4500) });
  assert.ok(lungo.length <= 3800);
  assert.ok(lungo.endsWith("…"));
});

test("componiTitoloNotifica evita titoli ripetuti e doppi emoji", () => {
  assert.equal(componiTitoloNotifica("🌙 La giornata", "La giornata, in breve"), "🌙 La giornata, in breve");
  assert.equal(componiTitoloNotifica("🚨 Mail urgente", "2 mail urgenti"), "🚨 2 mail urgenti");
  assert.equal(componiTitoloNotifica("🎫 Biglietti", "🎟️ Coldplay"), "🎫 Biglietti · Coldplay");
  assert.equal(componiTitoloNotifica("⚡ Automazione", "⚡ Promemoria acqua"), "⚡ Automazione · Promemoria acqua");
  assert.equal(componiTitoloNotifica("🎫 Biglietti", "Check-in aperto · Wizz Air W4 6803"), "🎫 Biglietti · Check-in aperto · Wizz Air W4 6803");
  assert.equal(componiTitoloNotifica("📬 Posta", ""), "📬 Posta");
});
