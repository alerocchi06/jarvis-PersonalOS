import test from "node:test";
import assert from "node:assert/strict";
import { leggiRichiesta, estraiVoci, cercaOfferta, contiene } from "../lib/offerte.js";

const lista = { id: "10", titolo: "💻 Migliori offerte tech di oggi", testo: "💻 Migliori offerte tech di oggi\n\n1) 👉🏻 Blink videocamera esterna 2K\n💶 45,99€ invece di 114,97€\n➡ ACQUISTA QUI\n\n2) 👉🏻 Monitor Samsung Odyssey 27 pollici\n💶 189,00€ invece di 299,00€\n➡ ACQUISTA QUI\n\nCondiviso da @offertedale", link: "https://amzn.to/x" };
const singola = { id: "11", titolo: "🔌 Anker 30W GaN", testo: "🔌 Anker 30W GaN\n\n👉🏻 Anker Caricatore USB-C 30W\n💶 12,99€ invece di 14,99€\n➡ ACQUISTA QUI\n\nCondiviso da @offertedale", link: "https://amzn.to/y" };

test("leggiRichiesta: parole e prezzo massimo", () => {
  assert.deepEqual(leggiRichiesta("Monitor 27 pollici sotto 200 euro"), { parole: ["monitor", "27"], maxPrezzo: 200 });
  assert.deepEqual(leggiRichiesta("cuffie Sony max 99,90€"), { parole: ["cuffie", "sony"], maxPrezzo: 99.9 });
  assert.deepEqual(leggiRichiesta("SSD 1TB"), { parole: ["ssd", "1tb"], maxPrezzo: null });
});
test("estraiVoci: un elenco si separa in prodotti coi loro prezzi", () => {
  const v = estraiVoci(lista);
  assert.equal(v.length, 2);
  assert.equal(v[1].nome, "Monitor Samsung Odyssey 27 pollici");
  assert.equal(v[1].prezzo, 189);
  assert.equal(v[1].vecchio, 299);
});
test("cercaOfferta: trova il prodotto giusto dentro un elenco, solo se il prezzo va bene", () => {
  assert.equal(cercaOfferta([lista, singola], leggiRichiesta("monitor 27 sotto 200")).voce.prezzo, 189);
  assert.equal(cercaOfferta([lista, singola], leggiRichiesta("monitor 27 sotto 150")), null);
  assert.equal(cercaOfferta([lista, singola], leggiRichiesta("videocamera")).voce.prezzo, 45.99);
});
test("cercaOfferta: non pesca un prodotto dell'elenco con le parole di un altro", () => {
  assert.equal(cercaOfferta([lista], leggiRichiesta("monitor videocamera")), null);
});
test("cercaOfferta: salta i post già visti e una frase vuota non trova niente", () => {
  assert.equal(cercaOfferta([lista], leggiRichiesta("monitor"), { dopoId: 10 }), null);
  assert.equal(cercaOfferta([lista], leggiRichiesta("di un")), null);
  assert.equal(cercaOfferta([singola], leggiRichiesta("caricatore anker")).post.id, "11");
});
test("contiene: parole intere e numeri che non sono pezzi di prezzi", () => {
  assert.equal(contiene("monitor lg 24 pollici 127,99€", "27"), false);
  assert.equal(contiene("monitor lg 27 pollici", "27"), true);
  assert.equal(contiene("offerta a 27,99€", "27"), false);
  assert.equal(contiene("due monitors lg", "monitor"), true);
  assert.equal(contiene("premonitore", "monitor"), false);
  assert.equal(contiene("ssd samsung 1 tb", "1tb"), true);
  assert.equal(contiene("tv oled 55\"", "55"), true);
});
test("cercaOfferta: un monitor da 24 a 127 euro non passa per un 27 pollici", () => {
  const p = { id: "20", titolo: "Monitor LG", testo: "Monitor LG\n👉🏻 LG UltraGear 24 pollici\n💶 127,99€ invece di 179,00€" };
  assert.equal(cercaOfferta([p], leggiRichiesta("monitor 27 pollici")), null);
  assert.equal(cercaOfferta([p], leggiRichiesta("monitor 24")).voce.prezzo, 127.99);
});

import { vociDelCanale, filtraVoci } from "../lib/offerte.js";
test("sfoglia: voci con sconto e filtro", () => {
  const posts = [{ id: "5", titolo: "Monitor", testo: "Monitor 27 pollici\n👉 Monitor Samsung 27\" 💶 100,00€ invece di 200,00€", link: "https://x", telegram: "https://t.me/o/5", miniatura: null }];
  const v = vociDelCanale(posts);
  assert.equal(v.length, 1);
  assert.equal(v[0].sconto, 50);
  assert.equal(filtraVoci(v, "monitor").length, 1);
  assert.equal(filtraVoci(v, "tastiera").length, 0);
});

import { cercaOfferte } from "../lib/offerte.js";
test("la ricerca raccoglie tutte le offerte nuove", () => {
  const posts = [
    { id: "9", titolo: "Monitor LG", testo: "Monitor LG 24\n💶 90,00€ invece di 120,00€" },
    { id: "8", titolo: "Monitor Dell", testo: "Monitor Dell 27\n💶 150,00€ invece di 200,00€" },
    { id: "7", titolo: "Tastiera", testo: "Tastiera\n💶 20,00€" },
  ];
  assert.equal(cercaOfferte(posts, { parole: ["monitor"], maxPrezzo: null }).length, 2);
  assert.equal(cercaOfferte(posts, { parole: ["monitor"], maxPrezzo: null }, { dopoId: 8 }).length, 1);
});

test("il punto decimale non diventa separatore delle migliaia", () => {
  assert.equal(leggiRichiesta("cuffie sotto 99.90 euro").maxPrezzo, 99.9);
  assert.equal(leggiRichiesta("tv sotto 1.000 euro").maxPrezzo, 1000);
  const [voce] = estraiVoci({ titolo: "Cuffie", testo: "👉 Cuffie XY\n💶 199.99€ invece di 1.299,00€" });
  assert.equal(voce.prezzo, 199.99);
  assert.equal(voce.vecchio, 1299);
});
