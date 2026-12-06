import test from "node:test";
import assert from "node:assert/strict";
import { categoryOf } from "../lib/expenseCategories.js";

test("le descrizioni come le scrive la banca", () => {
  const casi = {
    "Mc Donald S Milano": "🍽 Fuori casa", "Panificio Mimo Di Sha..": "🛒 Spesa", "Sumup *market Mrs Rema Di": "🛒 Spesa",
    "Sisal.it": "🎲 Giochi e scommesse", "Free2move* Nr041529023": "🚗 Trasporti", "Flights By Booking.com": "🚗 Trasporti",
    "Anthropic* Claude Sub": "📱 Abbonamenti", "Apple.com/bill": "📱 Abbonamenti", "Disney Plus": "📱 Abbonamenti",
    "Eventim / Ticketone": "🎮 Svago", "Cinema Ideal Citiplex": "🎮 Svago", "Ikea Collegno": "🏠 Casa",
    "Laura Bianchi": "👥 Persone", "luca verdi": "👥 Persone", "Marco de Santis": "👥 Persone", "Mjl Srl": "🧾 Altro",
  };
  for (const [testo, atteso] of Object.entries(casi)) assert.equal(categoryOf(testo), atteso, testo);
});
test("le parole non si riconoscono dentro altre parole", () => {
  assert.equal(categoryOf("Simone Bianchi"), "👥 Persone");
  assert.equal(categoryOf("Tutto Gaspare"), "🧾 Altro");
});
