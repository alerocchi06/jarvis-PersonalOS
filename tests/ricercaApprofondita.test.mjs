import { test } from "node:test";
import assert from "node:assert/strict";
import { sanificaPiano, prossimoPasso, avanzamento, sanificaPasso, sanificaRapporto, contattiTrovati, azioniPronte, nuovaRicerca, conPasso, MAX_PASSI } from "../lib/ricercaApprofondita.js";

test("il piano: da 2 a 5 domande vere, numerate, da fare", () => {
  const p = sanificaPiano({ passi: ["Quali dentisti ci sono a Milano Centrale?", "  Quanto costa una prima visita?  ", "boh", "Chi ha posto questa settimana?", "d4 lunga abbastanza", "d5 lunga abbastanza", "d6 lunga abbastanza"] });
  assert.equal(p.passi.length, MAX_PASSI);
  assert.deepEqual(p.passi[0], { id: 1, domanda: "Quali dentisti ci sono a Milano Centrale?", stato: "da-fare", risultato: null });
  assert.equal(p.passi[1].domanda, "Quanto costa una prima visita?");
  assert.equal(sanificaPiano({ passi: ["una sola domanda abbastanza lunga"] }), null);
  assert.equal(sanificaPiano(null), null);
  assert.equal(sanificaPiano({ domande: ["Prima domanda lunga", "Seconda domanda lunga"] }).passi.length, 2);
});

test("il passo: telefono, sito https e mail validati; il resto scartato", () => {
  const r = sanificaPasso({ sintesi: "Due studi vicini.", opzioni: ["Studio Rossi, via Roma 1", "Studio Bianchi"], telefono: "011 123 4567", sito: "https://www.example.com/prenota", email: "info@example.com" });
  assert.deepEqual(r.contatti, { telefono: "011 123 4567", sito: "https://www.example.com/prenota", email: "info@example.com", luogo: null });
  const strano = sanificaPasso({ sintesi: "x", telefono: "chiama subito", sito: "javascript:alert(1)", email: "non-una-mail" });
  assert.deepEqual(strano.contatti, { telefono: null, sito: null, email: null, luogo: null });
  assert.equal(sanificaPasso({ sito: "http://insicuro.it" }), null);          // niente testo e niente opzioni: non serve a niente
  assert.equal(sanificaPasso(null), null);
});

test("avanzamento e prossimo passo", () => {
  let r = nuovaRicerca("Trovare un dentista", sanificaPiano({ passi: ["Domanda numero uno", "Domanda numero due", "Domanda numero tre"] }));
  assert.equal(prossimoPasso(r).id, 1);
  assert.deepEqual(avanzamento(r), { fatti: 0, totale: 3, perc: 0, finita: false });
  r = conPasso(r, 1, { sintesi: "ok", opzioni: [], contatti: { telefono: null, sito: null, email: null } });
  r = conPasso(r, 2, null);                                                   // un passo fallito non blocca il resto
  assert.equal(r.passi[1].stato, "non-riuscito");
  assert.equal(prossimoPasso(r).id, 3);
  r = conPasso(r, 3, { sintesi: "ok", opzioni: [], contatti: { telefono: "+39 011 111222", sito: null, email: null } });
  assert.deepEqual(avanzamento(r), { fatti: 3, totale: 3, perc: 100, finita: true });
  assert.equal(prossimoPasso(r), null);
});

test("contatti e azioni pronte: senza doppioni, solo collegamenti sicuri", () => {
  const contatti = (c) => ({ sintesi: "x", opzioni: [], contatti: { telefono: null, sito: null, email: null, ...c } });
  const r = nuovaRicerca("x", { passi: [{ id: 1, domanda: "a", stato: "fatto", risultato: contatti({ telefono: "011 123 4567", sito: "https://www.a.it/x", luogo: "Studio A" }) }, { id: 2, domanda: "b", stato: "fatto", risultato: contatti({ telefono: "011 123 4567", email: "info@example.com" }) }] });
  assert.deepEqual(contattiTrovati(r), { telefoni: [{ valore: "011 123 4567", luogo: "Studio A" }], siti: [{ valore: "https://www.a.it/x", luogo: "Studio A" }], email: [{ valore: "info@example.com", luogo: null }] });
  const az = azioniPronte(r);
  assert.deepEqual(az.map((a) => a.tipo), ["chiama", "sito", "email"]);
  assert.equal(az[0].href, "tel:0111234567");
  assert.equal(az[0].etichetta, "Chiama 011 123 4567 (Studio A)");
  assert.equal(az[1].etichetta, "Apri a.it (Studio A)");
  assert.equal(az[2].valore, "info@example.com");
});

test("il rapporto finale", () => {
  const r = sanificaRapporto({ sintesi: "Conviene lo studio Rossi.", consigli: ["Chiama al mattino", "Chiedi se accettano la tessera", "", "x".repeat(400)] });
  assert.equal(r.consigli.length, 3);
  assert.equal(r.consigli[2].length, 260);
  assert.equal(sanificaRapporto({}), null);
});

import { scegliDaAvanzare } from "../lib/ricercaApprofondita.js";

test("quale ricerca far avanzare in background: la più vecchia, non occupata, non ferma da troppo", () => {
  const ora = Date.parse("2026-11-08T12:00:00Z");
  const r = (id, createdAt, extra = {}, passi = [{ id: 1, stato: "da-fare" }]) => ({ id, createdAt, params: { approfondita: { passi, ...extra } } });
  const lista = [
    r("nuova", "2026-11-08T11:00:00Z"),
    r("vecchia", "2026-11-08T09:00:00Z"),
    r("ferma", "2026-11-05T09:00:00Z"),                                                    // oltre due giorni
    r("occupata", "2026-11-08T08:00:00Z", { inCorso: "2026-11-08T11:59:30Z" }),             // un passo in corso da 30 secondi
    r("finita", "2026-11-08T07:00:00Z", { rapporto: { sintesi: "x" } }, [{ id: 1, stato: "fatto" }]),
  ];
  assert.equal(scegliDaAvanzare(lista, ora).id, "vecchia");
  assert.equal(scegliDaAvanzare([lista[3], lista[4], lista[2]], ora), null);
  // passi finiti ma rapporto da scrivere: va ancora avanzata
  assert.equal(scegliDaAvanzare([r("senzarapporto", "2026-11-08T10:00:00Z", {}, [{ id: 1, stato: "fatto" }])], ora).id, "senzarapporto");
  // occupata da più di 90 secondi: si può riprendere
  assert.equal(scegliDaAvanzare([r("bloccata", "2026-11-08T10:00:00Z", { inCorso: "2026-11-08T11:55:00Z" })], ora).id, "bloccata");
  assert.equal(scegliDaAvanzare([], ora), null);
});
