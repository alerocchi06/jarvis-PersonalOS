import { test } from "node:test";
import assert from "node:assert/strict";
import { classificaInteresseWatch, buildWatchlistPrompts, normalizeWatchState, isDuplicateAlert } from "../lib/ticketWatchPure.js";

test("classificaInteresseWatch distingue nomi ampi (band/sport) da date e soglie precise", () => {
  assert.equal(classificaInteresseWatch("Coldplay"), "ampio");
  assert.equal(classificaInteresseWatch("Artista Esempio"), "ampio");
  assert.equal(classificaInteresseWatch("Formula 1"), "ampio");
  assert.equal(classificaInteresseWatch("biglietti fiorentina-inter"), "ampio");
  assert.equal(classificaInteresseWatch("juve-inter 18 ottobre"), "specifico");
  assert.equal(classificaInteresseWatch("iPad Air sotto 500€"), "specifico");
  assert.equal(classificaInteresseWatch(""), "ampio");
});

test("buildWatchlistPrompts: per interessi ampi chiede tour mondiali e calendario eventi sportivi", () => {
  const p = buildWatchlistPrompts("Coldplay", { todayLabel: "mercoledì 23 dicembre 2026" });
  assert.equal(p.modo, "ampio");
  assert.match(p.system, /tour mondiali/i);
  assert.match(p.system, /calendario aggiornato/i);
  assert.match(p.userMessage, /tour mondiali/i);
  assert.match(p.userMessage, /Coldplay/);
});

test("buildWatchlistPrompts: per interessi con data precisa mantiene il controllo stretto e favoriteTeam", () => {
  const p = buildWatchlistPrompts("juve-inter 18 ottobre", {
    todayLabel: "mercoledì 23 dicembre 2026",
    favoriteTeam: "Inter",
    lastKnownSummary: "Settore ospiti non ancora aperto.",
    sentAlerts: [{ text: "Prevendita 10 ottobre" }],
  });
  assert.equal(p.modo, "specifico");
  assert.doesNotMatch(p.userMessage, /tour mondiali/i);
  assert.match(p.system, /SETTORE OSPITI/);
  assert.match(p.userMessage, /Settore ospiti non ancora aperto/);
  assert.match(p.userMessage, /Prevendita 10 ottobre/);
});

test("normalizeWatchState e isDuplicateAlert gestiscono formato vecchio, vuoto e duplicati", () => {
  assert.deepEqual(normalizeWatchState(null), { summary: "", alerts: [] });
  assert.equal(normalizeWatchState("Vecchio riassunto").alerts.length, 1);
  assert.equal(isDuplicateAlert("Prevendita Coldplay aperta", "prev-2027", [{ key: "prev-2027", text: "altro" }]), true);
  assert.equal(isDuplicateAlert("Prevendita Coldplay aperta Milano", "", [{ key: "", text: "Prevendita Coldplay aperta a Milano oggi" }]), true);
  assert.equal(isDuplicateAlert("Nuove date europee Coldplay", "eu-2027", [{ key: "us-2026", text: "Concerto Londra terminato" }]), false);
});
