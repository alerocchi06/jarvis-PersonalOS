import { test } from "node:test";
import assert from "node:assert/strict";
import { tokenize, spezza, cerca, conFonti, paginaDaTesto } from "../lib/appunti.js";

const pagine = [
  { pagina: 1, testo: "La derivata di una funzione in un punto misura la velocità di variazione della funzione. La derivata del seno è il coseno." },
  { pagina: 2, testo: "Il teorema di Weierstrass afferma che una funzione continua su un intervallo chiuso e limitato ha massimo e minimo." },
  { pagina: 3, testo: "L'energia cinetica di un corpo di massa m che si muove con velocità v vale un mezzo m v al quadrato." },
  { pagina: 4, testo: "12" },
];

test("le parole si normalizzano: accenti, maiuscole, parole vuote, radici", () => {
  assert.deepEqual(tokenize("La Velocità è IL rapporto"), ["veloci", "rappor"]);
  assert.deepEqual(tokenize("derivata derivate derivazione"), ["deriva", "deriva", "deriva"]);
  assert.deepEqual(tokenize(""), []);
});

test("le pagine si spezzano a fine frase, e le pagine vuote si saltano", () => {
  const lunga = [{ pagina: 7, testo: "Prima frase molto lunga. ".repeat(80) }];
  const p = spezza(lunga, 300);
  assert.ok(p.length > 4 && p.every((x) => x.testo.length <= 300 && x.pagina === 7));
  assert.ok(p.every((x) => x.testo.endsWith(".")));
  assert.equal(spezza(pagine).length, 3);                        // la pagina "12" non conta
});

test("la ricerca trova la pagina giusta, anche con parole diverse della stessa radice", () => {
  const c = spezza(pagine).map((x) => ({ ...x, doc: "Analisi.pdf" }));
  assert.equal(cerca(c, "Cosa afferma il teorema di Weierstrass?")[0].pagina, 2);
  assert.equal(cerca(c, "come si deriva il seno")[0].pagina, 1);
  assert.equal(cerca(c, "energia cinetica")[0].pagina, 3);
  assert.deepEqual(cerca(c, "xyz sconosciuto"), []);
  assert.deepEqual(cerca([], "derivata"), []);
  assert.ok(cerca(c, "funzione", 2).length <= 2);
});

test("le fonti davanti ai pezzi e le pagine da un testo semplice", () => {
  assert.match(conFonti([{ doc: "A.pdf", pagina: 3, testo: "ciao" }]), /^\[A\.pdf p\.3\] ciao$/);
  const p = paginaDaTesto("x".repeat(6000), 2500);
  assert.equal(p.length, 3);
  assert.equal(p[2].pagina, 3);
});
