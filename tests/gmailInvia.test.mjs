import { test } from "node:test";
import assert from "node:assert/strict";
import {
  estraiIndirizzoEmail,
  oggettoRisposta,
  validaEmailProposta,
  costruisciRawMime,
  descriviPropostaEmail,
} from "../lib/gmailInvia.js";

test("estraiIndirizzoEmail pulisce indirizzi con o senza nome e rifiuta valori non validi o con a capo", () => {
  assert.equal(estraiIndirizzoEmail("marco@esempio.it"), "marco@esempio.it");
  assert.equal(estraiIndirizzoEmail("Marco Rossi <Marco.Rossi@universita.it>"), "Marco.Rossi@universita.it");
  assert.equal(estraiIndirizzoEmail("non-una-mail"), null);
  assert.equal(estraiIndirizzoEmail("a@b.it\r\nBcc: evil@x.it"), null);
  assert.equal(estraiIndirizzoEmail(""), null);
});

test("oggettoRisposta aggiunge Re: solo se non c'è già", () => {
  assert.equal(oggettoRisposta("Esame di Fisica"), "Re: Esame di Fisica");
  assert.equal(oggettoRisposta("Re: Esame di Fisica"), "Re: Esame di Fisica");
  assert.equal(oggettoRisposta("RE: Appello"), "RE: Appello");
  assert.equal(oggettoRisposta(""), "Re: (senza oggetto)");
});

test("validaEmailProposta accetta invia e bozza, blocca campi vuoti o header injection", () => {
  const ok = validaEmailProposta({ a: "Prof <prof@universita.it>", oggetto: "Ricevimento giovedì", testo: "Buongiorno, confermo alle 10." });
  assert.equal(ok.errore, undefined);
  assert.equal(ok.a, "prof@universita.it");
  assert.equal(ok.modo, "invia");

  const bozza = validaEmailProposta({ a: "marco@esempio.it", oggetto: "Cena", testo: "Ci vediamo venerdì?", modo: "bozza", rispondiA: "1~abcdef123456" });
  assert.equal(bozza.errore, undefined);
  assert.equal(bozza.modo, "bozza");
  assert.equal(bozza.rispondiA, "1~abcdef123456");

  assert.ok(validaEmailProposta({ a: "marco", oggetto: "Ciao", testo: "Test" }).errore);
  assert.ok(validaEmailProposta({ a: "marco@esempio.it", oggetto: " ", testo: "Test" }).errore);
  assert.ok(validaEmailProposta({ a: "marco@esempio.it", oggetto: "Ciao", testo: "" }).errore);
  assert.ok(validaEmailProposta({ a: "marco@esempio.it", oggetto: "Ciao\r\nBcc: x@y.it", testo: "Test" }).errore);
  assert.ok(validaEmailProposta({ a: "marco@esempio.it", oggetto: "Ciao", testo: "Test", rispondiA: "../bad" }).errore);
});

test("costruisciRawMime produce base64url valido con UTF-8, accenti e header di risposta", () => {
  const raw = costruisciRawMime({
    a: "prof@universita.it",
    oggetto: "Re: È possibile giovedì?",
    testo: "Buongiorno,\nconfermo per giovedì alle 10.",
    inReplyTo: "<msg1@universita.it>",
    references: "<msg0@universita.it> <msg1@universita.it>",
  });
  assert.ok(!/[+/=]/.test(raw), "deve essere base64url senza +, / o =");
  const decoded = Buffer.from(raw.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf-8");
  assert.match(decoded, /^To: prof@universita\.it\r\n/);
  assert.match(decoded, /Subject: =\?UTF-8\?B\?/);
  assert.match(decoded, /In-Reply-To: <msg1@universita\.it>\r\n/);
  assert.match(decoded, /References: <msg0@universita\.it> <msg1@universita\.it>\r\n/);
  assert.match(decoded, /Content-Type: text\/plain; charset="UTF-8"\r\n\r\nBuongiorno,\r\nconfermo per giovedì alle 10\./);
});

test("descriviPropostaEmail mostra chiaramente destinatario, oggetto e testo per invio e bozza", () => {
  const invia = descriviPropostaEmail({ a: "marco@esempio.it", oggetto: "Cena", testo: "Facciamo venerdì?", modo: "invia", daCasella: "tu@example.com" });
  assert.match(invia, /Invia email a marco@esempio\.it/);
  assert.match(invia, /da tu@example\.com/);
  assert.match(invia, /Oggetto: Cena/);
  assert.match(invia, /Facciamo venerdì\?/);

  const bozza = descriviPropostaEmail({ a: "marco@esempio.it", oggetto: "Cena", testo: "Facciamo venerdì?", modo: "bozza" });
  assert.match(bozza, /Salva bozza Gmail per marco@esempio\.it/);
});
