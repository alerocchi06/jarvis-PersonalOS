// La regola dell'8 nov 2026 su quale AI usare: gratuita di default; Anthropic per i lavori complessi (agente generale, classificare le
// catture) e per i dati sensibili (soldi, salute, posta). Qui si controlla che nessun dato sensibile prenda la strada gratuita.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AGENTS, AGENTI_SOLO_ANTHROPIC, puoUsareGratis } from "../lib/agents.js";
import { looksSensitive, looksHealth, looksFinancial } from "../lib/finanza.js";

test("soldi e salute si riconoscono a parole", () => {
  for (const f of ["quanto ho speso a ottobre", "ho pagato 40 euro", "il mio patrimonio"]) assert.ok(looksFinancial(f), f);
  for (const f of ["che saldo ho", "devo pagare la rata del mutuo", "quanti contanti ho"]) assert.ok(looksSensitive(f), f);
  for (const f of ["quanto peso", "ho mangiato 600 kcal", "ho dormito poco", "devo prendere la medicina", "ho la visita dal dentista", "quanti allenamenti ho fatto"]) assert.ok(looksHealth(f), f);
  for (const f of ["chi gioca stasera", "traduci questa frase", "che tempo fa domani", "trova un ristorante a Milano", "le quotazioni di oggi"]) assert.ok(!looksSensitive(f), f);
});

test("gli agenti con dati sensibili non vanno mai sul gratuito, gli altri sì se la domanda è pulita", () => {
  for (const id of ["salute", "posta", "operativo", "finanze", "generale"]) {
    assert.ok(!puoUsareGratis(AGENTS[id], "una domanda qualunque", looksSensitive), `${id} dovrebbe restare su Anthropic`);
  }
  for (const id of ["sport", "ricerca", "universita", "interessi", "persone", "pianificatore"]) {
    assert.ok(puoUsareGratis(AGENTS[id], "una domanda qualunque", looksSensitive), `${id} può usare il gratuito`);
    assert.ok(!puoUsareGratis(AGENTS[id], "quanto ho speso in libri?", looksSensitive), `${id}: con i soldi si resta su Anthropic`);
    assert.ok(!puoUsareGratis(AGENTS[id], "ho dormito poco, che faccio?", looksSensitive), `${id}: con la salute si resta su Anthropic`);
  }
  assert.deepEqual([...AGENTI_SOLO_ANTHROPIC].sort(), ["operativo", "posta", "salute"]);
});

test("posta e biglietti: prima l'AI gratuita, Anthropic solo come pezza (regola del 13 nov 2026); il cibo resta fuori dal gratuito", () => {
  const posta = readFileSync(new URL("../lib/mailDigestRun.js", import.meta.url), "utf8");
  assert.ok(/chiediGratis/.test(posta) && posta.indexOf("chiediGratis(") < posta.indexOf("new Anthropic("), "il riepilogo della posta prova prima il gratuito");
  const biglietti = readFileSync(new URL("../lib/ticketExtraction.js", import.meta.url), "utf8");
  assert.ok(/chiediGratis/.test(biglietti) && biglietti.indexOf("chiediGratis(") < biglietti.indexOf("new Anthropic("), "i biglietti provano prima il gratuito");
  const cibo = readFileSync(new URL("../lib/nutrition.js", import.meta.url), "utf8");
  assert.ok(!/GROQ|estimateMealFromImageGratis/.test(cibo), "le foto del piatto non devono usare l'AI gratuita");
});

test("import del piano di studi: prima l'AI gratuita, Anthropic solo come pezza o se il testo parla di soldi o salute", () => {
  const src = readFileSync(new URL("../lib/importaPianoServer.js", import.meta.url), "utf8");
  assert.ok(src.indexOf("chiediGratis(") < src.indexOf("new Anthropic("), "prova prima il gratuito");
  assert.ok(/looksSensitive\(/.test(src), "un testo sensibile non va al gratuito");
});

test("Siri: gli screenshot si leggono solo con Anthropic (possono contenere qualsiasi cosa personale)", () => {
  const src = readFileSync(new URL("../lib/siriScreenshot.js", import.meta.url), "utf8");
  assert.ok(/new Anthropic\(/.test(src) && !/chiediGratis|GROQ/.test(src), "lo screenshot non passa dall'AI gratuita");
});

test("voli: ricerca cloud usa prima Groq gratuito e solo come ripiego Anthropic; al bot Mac vanno solo dati pubblici", () => {
  const src = readFileSync(new URL("../lib/voliRicerca.js", import.meta.url), "utf8");
  assert.ok(/searchWithGroq\(/.test(src) && src.indexOf("searchWithGroq(") < src.indexOf("new Anthropic("), "prova prima la ricerca web gratuita di Groq");
  assert.ok(/promptRicercaVoloPubblico\(/.test(src), "usa il prompt pubblico senza PNR o dati personali");
});
