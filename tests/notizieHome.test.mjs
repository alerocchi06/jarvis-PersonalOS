import { test } from "node:test";
import assert from "node:assert/strict";
import { scegliNotizie, punteggio, paroleChiave } from "../lib/notizieHome.js";

const ora = Date.parse("2026-12-04T12:00:00.000Z");
const fa = (h) => new Date(ora - h * 3600000).toISOString();

test("le parole chiave ignorano le parole vuote e gli accenti", () => {
  assert.deepEqual([...paroleChiave("Il Governo approva la manovra: ecco cosa cambia")].sort(), ["approva", "cambia", "governo", "manovra"]);
});

test("conta di più la notizia di cui parlano più giornali", () => {
  const voci = [
    { titolo: "Manovra, il governo approva il testo finale", fonte: "A", quando: fa(3) },
    { titolo: "Il governo approva la manovra in Senato", fonte: "B", quando: fa(2) },
    { titolo: "Manovra approvata: cosa cambia, il governo esulta", fonte: "C", quando: fa(4) },
    { titolo: "Neve in montagna, strade chiuse", fonte: "A", quando: fa(1) },
  ];
  assert.ok(punteggio(voci[0], voci, ora) > punteggio(voci[3], voci, ora));
});

test("apertura, una seconda dalla prima pagina, un interesse fresco per tema, niente doppioni", () => {
  const sezioni = [
    { id: "generali", voci: [
      { titolo: "Manovra, il governo approva il testo finale", fonte: "A", quando: fa(3), link: "https://a/1", immagine: "https://img/1" },
      { titolo: "Il governo approva la manovra in Senato oggi", fonte: "B", quando: fa(2), link: "https://b/1" },
      { titolo: "Neve in montagna, strade chiuse", fonte: "A", quando: fa(1), link: "https://a/2" },
    ] },
    { id: "interessi", voci: [
      { titolo: "Inter, Sarri ritrova i titolari", tema: "Inter", fonte: "X", quando: fa(5), link: "https://x/1" },
      { titolo: "F1, vecchia notizia", tema: "F1", fonte: "Y", quando: fa(80), link: "https://y/1" },
      { titolo: "Borse europee in rialzo", tema: "Mercati", fonte: "Z", quando: fa(2), link: "https://z/1" },
    ] },
    { id: "tech", voci: [{ titolo: "Nuovo iPhone pieghevole", fonte: "H", quando: fa(6), link: "https://h/1" }] },
  ];
  const r = scegliNotizie(sezioni, ora);
  assert.equal(r.apertura.link, "https://a/1");
  assert.deepEqual(r.altre.map((x) => [x.etichetta, x.voce.link]), [
    ["Prima pagina", "https://a/2"], ["Inter", "https://x/1"], ["Mercati", "https://z/1"], ["Tecnologia", "https://h/1"],
  ]);
});

test("senza notizie: niente", () => {
  assert.deepEqual(scegliNotizie([], ora), { apertura: null, altre: [] });
});
