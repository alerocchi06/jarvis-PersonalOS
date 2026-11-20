import test from "node:test";
import assert from "node:assert/strict";
import { leggiCanale } from "../lib/canaleTelegram.js";

const html = `<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="jakidale/10"><div class="tgme_widget_message_text js-message_text">Nuovo video!<br/>Guarda <a href="https://youtu.be/abcDEF12345?si=x">link</a> &amp; ciao</div><time datetime="2026-11-13T22:42:12+00:00"></time></div></div>
<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="jakidale/11"><div class="tgme_widget_message_text js-message_text">Secondo</div><time datetime="2026-11-14T10:00:00+00:00"></time></div></div>`;

test("leggiCanale: il più recente per primo, con link e miniatura di YouTube", () => {
  const p = leggiCanale(html, "jakidale");
  assert.equal(p.length, 2);
  assert.equal(p[0].id, "11");
  assert.equal(p[1].link, "https://youtu.be/abcDEF12345?si=x");
  assert.equal(p[1].miniatura, "https://i.ytimg.com/vi/abcDEF12345/mqdefault.jpg");
  assert.match(p[1].testo, /Nuovo video!/);
  assert.ok(!p[1].testo.includes("http"));
  assert.equal(p[0].link, "https://t.me/jakidale/11");
});
const offerta = `<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="offertedale/5"><div class="tgme_widget_message_text js-message_text">💻 Monitor Samsung 27<br/>👉🏻 Samsung Odyssey<br/>💶 199,00€ invece di 299,00€<br/><a href="https://link.offertedale.it/img/x.jpg">&#8205;</a><a href="https://amzn.to/abc">ACQUISTA QUI</a><br/>Condiviso da @offertedale</div><time datetime="2026-11-16T20:00:00+00:00"></time></div></div>`;
test("leggiCanale: offerte, titolo, prezzi e link che non è l'immagine", () => {
  const [p] = leggiCanale(offerta, "offertedale");
  assert.equal(p.titolo, "💻 Monitor Samsung 27");
  assert.deepEqual(p.dettagli, ["👉🏻 Samsung Odyssey", "💶 199,00€ invece di 299,00€"]);
  assert.equal(p.link, "https://amzn.to/abc");
});
test("leggiCanale: pagina vuota → nessun post", () => assert.deepEqual(leggiCanale("", "jakidale"), []));
