import { test } from "node:test";
import assert from "node:assert/strict";
import { queryUrgenti, soloNuove, filtraNonUrgenti, formattaMailUrgenti, SYSTEM_URGENTI, FINESTRA_MIN } from "../lib/mailUrgenti.js";

test("queryUrgenti: non lette, nella finestra, senza promozioni; 'after' in secondi", () => {
  const adesso = Date.UTC(2026, 10, 13, 12, 0, 0);
  const q = queryUrgenti(adesso);
  assert.ok(q.includes("in:inbox") && q.includes("is:unread"));
  assert.ok(q.includes("-category:promotions") && q.includes("-category:social") && q.includes("-category:forums"));
  const after = Number(q.match(/after:(\d+)/)[1]);
  assert.equal(after, Math.floor(adesso / 1000) - FINESTRA_MIN * 60);
  assert.ok(!/newer_than/.test(q));
});

test("soloNuove: toglie le mail già avvisate (anche rif accorpati con virgola) e quelle senza id", () => {
  const mails = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }, {}, null];
  assert.deepEqual(soloNuove(mails, new Set(["b,d"])).map((m) => m.id), ["a", "c"]);
  assert.deepEqual(soloNuove(mails, ["a", "c"]).map((m) => m.id), ["b", "d"]);
  assert.deepEqual(soloNuove([], new Set()), []);
});

test("filtraNonUrgenti: scarta newsletter, spedizioni, ricevute e sondaggi ma salva sempre vere urgenze", () => {
  const mails = [
    { id: "1", da: "Newsletter <newsletter@shop.it>", oggetto: "Novità della settimana", anteprima: "Scopri le novità" },
    { id: "2", da: "Amazon <auto-confirm@amazon.it>", oggetto: "Ordine confermato #123", anteprima: "Grazie per il tuo ordine" },
    { id: "3", da: "BRT <info@brt.it>", oggetto: "Il tuo pacco è in consegna oggi", anteprima: "Corriere in arrivo" },
    { id: "4", da: "Banca <noreply@banca.it>", oggetto: "Pagamento fallito sulla carta", anteprima: "Aggiorna subito il metodo" },
    { id: "5", da: "Wizz Air <noreply@wizzair.com>", oggetto: "Volo W4 6803 cancellato", anteprima: "Seleziona un altro volo" },
    { id: "6", da: "Marco Rossi <marco@esempio.it>", oggetto: "Riesci a mandarmi i documenti entro le 18?", anteprima: "Serve per oggi" },
    { id: "7", da: "GitHub <notifications@github.com>", oggetto: "New comment on PR #4", anteprima: "LGTM" },
    { id: "8", da: "Shop <promo@shop.it>", oggetto: "Accesso sospetto al tuo account", anteprima: "Verifica subito" },
  ];
  assert.deepEqual(filtraNonUrgenti(mails).map((m) => m.id), ["4", "5", "6", "8"]);
});

test("formattaMailUrgenti: formato pulito senza duplicazioni per 1 mail e accorpato per 2+ mail", () => {
  const singola = formattaMailUrgenti([
    {
      mail: { id: "m1", da: "Intesa <noreply@intesa.it>", oggetto: "Carta bloccata" },
      it: { chi: "Intesa Sanpaolo", dice: "Carta bloccata per movimento sospetto", azione: "Conferma o blocca in app oggi" },
    },
  ]);
  assert.equal(singola.titolo, "Intesa Sanpaolo: Carta bloccata");
  assert.equal(singola.testo, "Carta bloccata per movimento sospetto\n👉 Conferma o blocca in app oggi");
  assert.equal(singola.rif, "m1");

  const multipla = formattaMailUrgenti([
    {
      mail: { id: "m1", da: "Intesa <noreply@intesa.it>", oggetto: "Carta bloccata" },
      it: { chi: "Intesa", dice: "Carta bloccata", azione: "Verifica in app" },
    },
    {
      mail: { id: "m2", da: "Wizz Air <noreply@wizzair.com>", oggetto: "Cambio gate" },
      it: { chi: "Wizz Air", dice: "Gate spostato al B12", azione: "niente" },
    },
  ]);
  assert.equal(multipla.titolo, "2 mail urgenti");
  assert.equal(multipla.testo, "• *Intesa* — Carta bloccata\n  👉 Verifica in app\n\n• *Wizz Air* — Gate spostato al B12");
  assert.equal(multipla.breve, "2 mail urgenti: Intesa, Wizz Air");
  assert.equal(multipla.rif, "m1,m2");
  assert.equal(formattaMailUrgenti([]), null);
});

test("la domanda dice 'nel dubbio non è urgente' e chiede il formato del riepilogo", () => {
  assert.ok(/nel dubbio non è urgente/i.test(SYSTEM_URGENTI));
  assert.ok(SYSTEM_URGENTI.includes('"importanti"'));
});
