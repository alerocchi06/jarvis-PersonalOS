// Controlli sull'aspetto che non servono né il browser né il login: i file di stile sono tutti caricati e ben formati,
// ogni schermata rifatta ha la frase al posto del titolo, e nessuno dei nuovi stili rimette le cose che abbiamo tolto
// (bordi colorati a sinistra, titoletti sopra i titoli). Gira con `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const leggi = (p) => readFileSync(new URL(p, root), "utf8");
const stili = readdirSync(new URL("app/", root)).filter((f) => /^look-.+\.css$/.test(f));

test("ogni file look-*.css è importato da layout.js (uno dimenticato non si vedrebbe mai)", () => {
  const layout = leggi("app/layout.js");
  for (const f of stili) assert.ok(layout.includes(`"./${f}"`), `${f} non è importato in app/layout.js`);
});

test("i file di stile hanno le parentesi graffe in pari e nessun commento lasciato aperto", () => {
  for (const f of stili) {
    const css = leggi(`app/${f}`);
    const senzaCommenti = css.replace(/\/\*[\s\S]*?\*\//g, "");
    assert.ok(!senzaCommenti.includes("/*"), `${f}: commento non chiuso`);
    const aperte = (senzaCommenti.match(/\{/g) || []).length;
    const chiuse = (senzaCommenti.match(/\}/g) || []).length;
    assert.equal(aperte, chiuse, `${f}: ${aperte} graffe aperte, ${chiuse} chiuse`);
  }
});

test("i nuovi stili non rimettono bordi colorati a sinistra più larghi di 1px", () => {
  for (const f of stili) {
    const css = leggi(`app/${f}`).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of css.matchAll(/border-(?:left|right)(?:-width)?\s*:\s*([^;}]+)/g)) {
      const w = m[1].match(/(\d+(?:\.\d+)?)px/);
      if (w) assert.ok(Number(w[1]) <= 1, `${f}: ${m[0].trim()}`);
    }
  }
});

const RIFATTE = ["ScreenCorpo", "ScreenFinanze", "ScreenCRM", "ScreenUniversita", "ScreenIncarichi", "ScreenAgenti", "ScreenReview", "ScreenSettings"];
const TESTE = { ScreenCorpo: "CorpoTesta", ScreenFinanze: "SoldiTesta" };

test("le schermate rifatte hanno la frase in cima e niente titoletto sopra il titolo", () => {
  for (const nome of RIFATTE) {
    const sorgente = leggi(`components/${nome}.js`);
    const testa = TESTE[nome] ? leggi(`components/${TESTE[nome]}.js`) : sorgente;
    assert.ok(testa.includes("home-frase"), `${nome}: manca la frase in cima`);
    assert.ok(!sorgente.includes("screen-header-eyebrow"), `${nome}: c'è ancora il titoletto sopra il titolo`);
  }
});

test("la frase in cima non chiama il modello (le librerie *Frase.js non importano né chiamano niente di esterno)", () => {
  for (const f of readdirSync(new URL("lib/", root)).filter((n) => /Frase\.js$/.test(n))) {
    const src = leggi(`lib/${f}`);
    assert.ok(!/anthropic|groq|openai|fetch\(/i.test(src), `${f} sembra chiamare qualcosa di esterno`);
  }
});

test("nessuna pagina di prova dimenticata (le app/login/prova-* sono solo per lo sviluppo)", () => {
  const permesse = new Set(["prova-casa"]); // la casa pixel: pagina di prova voluta, in produzione risponde 404
  const trovate = readdirSync(new URL("app/login/", root)).filter((n) => n.startsWith("prova-") && !permesse.has(n));
  assert.deepEqual(trovate, [], `pagine di prova dimenticate: ${trovate.join(", ")}`);
});
