import { test } from "node:test";
import assert from "node:assert/strict";
import { AGENTS, routeQuestion, freeLlmConfig, freeLlmChain } from "../lib/agents.js";

import { readFileSync } from "node:fs";
import { AGENT_LIST } from "../lib/agents.js";
import { looksFinancial, redactFinancial, MONEY_TOOLS } from "../lib/finanza.js";

test("agenda e task vanno al pianificatore", () => {
  for (const q of ["Cosa ho domani?", "Che task ho da fare oggi?", "Quando sono libero questa settimana?", "Ho appuntamenti giovedì?"]) {
    assert.equal(routeQuestion(q), "pianificatore", q);
  }
});

test("ogni dominio va al suo agente", () => {
  assert.equal(routeQuestion("Quanto ho speso oggi?"), "finanze");
  assert.equal(routeQuestion("Quanti debiti ho con Marco?"), "finanze");
  assert.equal(routeQuestion("Che peso avevo la settimana scorsa?"), "salute");
  assert.equal(routeQuestion("Cosa ho mangiato oggi?"), "salute");
  assert.equal(routeQuestion("Quando è il compleanno di Anna domani?"), "persone");
  assert.equal(routeQuestion("Cosa dice la mia memoria su domani?"), "persone");
  assert.equal(routeQuestion("Quando è il prossimo esame di analisi?"), "universita");
  assert.equal(routeQuestion("Che libro sto leggendo?"), "interessi");
  assert.equal(routeQuestion("Quando apre il check-in del mio volo?"), "interessi");
  assert.equal(routeQuestion("Da che terminal parto domani?"), "interessi");
  assert.equal(routeQuestion("Qual è il PNR dei miei voli?"), "interessi");
  assert.equal(routeQuestion("Quando gioca la Inter?"), "sport");
  assert.equal(routeQuestion("Quando c'è la prossima gara di Formula 1?"), "sport");
  assert.equal(routeQuestion("Quando aprono i biglietti di Inter-Roma?"), "ricerca");
  assert.equal(routeQuestion("Che tempo fa domani?"), "ricerca");
});

test("una domanda mista fra dati privati, o senza indizi, va al generale", () => {
  assert.equal(routeQuestion("Quanto ho speso in cibo e quanto peso?"), "generale");
  assert.equal(routeQuestion("Raccontami qualcosa"), "generale");
  assert.equal(routeQuestion(""), "generale");
  assert.equal(routeQuestion(undefined), "generale");
});

test("un dato privato batte sempre un agente gratuito (la privacy vince)", () => {
  // "oggi" e "biglietti" sono gratuiti, "spesa" no: deve restare su Claude.
  assert.equal(routeQuestion("Quanto ho speso oggi in biglietti?"), "finanze");
  assert.equal(routeQuestion("Che peso avevo oggi?"), "salute");
});

test("fra due agenti gratuiti vince la priorità più alta", () => {
  assert.equal(routeQuestion("Quando apre la vendita dei biglietti per la partita di domani?"), "ricerca");
});

test("la regola di privacy: solo i soldi restano su Claude", () => {
  const free = AGENT_LIST.filter((a) => a.gratis).map((a) => a.id).sort();
  assert.deepEqual(free, ["interessi", "operativo", "persone", "pianificatore", "posta", "ricerca", "salute", "sport", "universita"]);
  // Finanze e Generale (che ha gli strumenti dei soldi) non escono mai
  assert.equal(AGENTS.finanze.gratis, false);
  assert.equal(AGENTS.generale.gratis, false);
  // e nessun agente gratuito ha un'altra via ai soldi se non quella che la guardia filtra
  for (const a of AGENT_LIST.filter((x) => x.gratis)) {
    for (const t of a.tools) assert.equal(MONEY_TOOLS.includes(t) && !["debiti"].includes(t), false, `${a.id}: ${t}`);
  }
});

test("la guardia dei soldi: riconosce frasi e cifre, e toglie i dati finanziari dagli strumenti", () => {
  assert.equal(looksFinancial("Quanto ho speso oggi?"), true);
  assert.equal(looksFinancial("ho pagato 15 euro"), true);
  assert.equal(looksFinancial("€20 a Marco"), true);
  assert.equal(looksFinancial("Quando gioca la Inter?"), false);
  const res = { content: [{ type: "text", text: JSON.stringify([{ testo: "chiamare Anna" }, { testo: "pagare affitto 500 euro" }, { tipo: "spesa", testo: "pizza" }]) }] };
  const out = JSON.parse(redactFinancial(res).content[0].text);
  assert.equal(out[0].testo, "chiamare Anna");
  assert.equal(out.length, 2);
  assert.match(out[1].nota, /2 elementi finanziari omessi/);
  assert.match(redactFinancial({ content: [{ type: "text", text: "stipendio 1.200 euro" }] }).content[0].text, /omesso/);
  // anche dentro un oggetto, a qualunque profondità
  const annidato = JSON.parse(redactFinancial({ content: [{ type: "text", text: JSON.stringify({ giorni: [{ studio: ["Fisica File 2", "pagare 500 euro di affitto"] }], elenco: [{ t: "ok" }, { t: "bonifico 40 euro" }] }) }] }).content[0].text);
  assert.deepEqual(annidato.elenco, [{ t: "ok" }]);
  assert.match(annidato.nota_omessi || "", /finanziari omessi/, "anche dentro un oggetto l'AI sa che qualcosa è stato tolto");
  assert.ok(!JSON.stringify(annidato).includes("affitto") || annidato.giorni[0].studio.length === 2);
});

test("nessun agente scrive da solo: solo l'esecutore propone", () => {
  for (const a of AGENT_LIST) assert.equal(a.tools.includes("registra"), false, a.id);
  const propongono = AGENT_LIST.filter((a) => a.tools.some((t) => t.startsWith("proponi_"))).map((a) => a.id);
  assert.deepEqual(propongono, ["operativo"]);
  // e non viene mai scelto dalle parole: lo chiama solo la Modalità Jarvis
  for (const q of ["completa il task", "segna 12 euro", "aggiungi una spesa", "prepara una proposta"]) assert.notEqual(routeQuestion(q), "operativo", q);
});

test("ogni agente è fatto bene e usa strumenti che esistono", () => {
  const known = new Set([...readFileSync(new URL("../lib/agentTools.js", import.meta.url), "utf8").matchAll(/name: "([a-z_0-9]+)"/g)].map((m) => m[1]));
  for (const n of [...readFileSync(new URL("../lib/mcp.js", import.meta.url), "utf8").matchAll(/name: "([a-z_0-9]+)"/g)].map((m) => m[1])) known.add(n);
  const ids = new Set();
  for (const a of AGENT_LIST) {
    assert.ok(a.id && a.nome && a.ruolo && a.descrizione && a.icona, a.id);
    assert.equal(typeof a.gratis, "boolean", a.id);
    assert.equal(typeof a.priorita, "number", a.id);
    assert.equal(ids.has(a.id), false, `id doppio: ${a.id}`);
    ids.add(a.id);
    for (const t of a.tools) assert.ok(known.has(t), `${a.id}: strumento sconosciuto ${t}`);
    if (!["generale", "operativo"].includes(a.id)) assert.ok(a.trigger instanceof RegExp, `${a.id}: manca il trigger`);
  }
  assert.equal(AGENT_LIST.at(-1).id, "generale");
});

test("l'agente di ricerca non vede nessun dato di Jarvis", () => {
  const r = AGENTS.ricerca;
  assert.deepEqual(r.tools, []);
  assert.equal(r.webSearch, true);
});

test("senza chiavi l'AI gratuita non c'è", () => {
  assert.equal(freeLlmConfig({}), null);
  assert.equal(freeLlmConfig({ FREE_LLM_PROVIDER: "groq" }), null);
});

test("sceglie il servizio dalla chiave presente, rispetta le preferenze e costruisce la catena con Nemotron 3", () => {
  assert.equal(freeLlmConfig({ GROQ_API_KEY: "k" }).provider, "groq");
  assert.equal(freeLlmConfig({ GEMINI_API_KEY: "k" }).provider, "gemini");
  assert.equal(freeLlmConfig({ OPENROUTER_API_KEY: "k" }).provider, "openrouter");
  assert.equal(freeLlmConfig({ OPENROUTER_API_KEY: "k" }).model, "nvidia/nemotron-3-ultra-550b-a55b:free");
  assert.equal(freeLlmConfig({ NVIDIA_API_KEY: "k" }).provider, "nvidia");
  assert.equal(freeLlmConfig({ NVIDIA_API_KEY: "k" }).model, "nvidia/nemotron-3-ultra-550b-a55b");
  assert.equal(freeLlmConfig({ GROQ_API_KEY: "a", GEMINI_API_KEY: "b", FREE_LLM_PROVIDER: "gemini" }).provider, "gemini");
  assert.equal(freeLlmConfig({ GROQ_API_KEY: "a", FREE_LLM_MODEL: "x/y" }).model, "x/y");
  assert.equal(freeLlmConfig({ GROQ_API_KEY: "a", FREE_LLM_PROVIDER: "boh" }).provider, "groq");

  const catena = freeLlmChain({
    GROQ_API_KEY: "g",
    OPENROUTER_API_KEY: "o",
    NVIDIA_API_KEY: "n",
    GEMINI_API_KEY: "m",
    FREE_LLM_PROVIDER: "openrouter",
    OPENROUTER_MODEL: "nvidia/nemotron-3-nano-30b-a3b:free",
  });
  assert.deepEqual(catena.map((c) => c.provider), ["openrouter", "nvidia", "groq", "gemini"]);
  assert.equal(catena[0].model, "nvidia/nemotron-3-nano-30b-a3b:free");
  assert.equal(catena[1].model, "nvidia/nemotron-3-ultra-550b-a55b");
  assert.equal(catena[2].model, "openai/gpt-oss-120b");

  // Senza FREE_LLM_PROVIDER, Nemotron 3 Ultra su NVIDIA NIM è il primo della catena quando configurato
  assert.deepEqual(
    freeLlmChain({ NVIDIA_API_KEY: "n", GROQ_API_KEY: "g", GEMINI_API_KEY: "m" }).map((c) => c.provider),
    ["nvidia", "groq", "gemini"]
  );
});

test("scatola nera e Go/No-Go vanno al Generale (Claude), senza rubare le domande normali (5 dic 2026)", () => {
  for (const q of ["cos'è andato storto questa settimana?", "perché sono così indietro con lo studio?", "dovrei uscire stasera?", "posso comprare le cuffie?", "vale la pena andare alla festa sabato?"]) {
    assert.equal(routeQuestion(q), "generale", q);
  }
  assert.equal(routeQuestion("Che task ho da fare oggi?"), "pianificatore");
  assert.equal(routeQuestion("Quando sono libero questa settimana?"), "pianificatore");
});

test("le cose prestate: la domanda arriva a un agente che ha lo strumento dei prestiti", () => {
  assert.equal(routeQuestion("Chi ha il mio caricatore?"), "persone");
  assert.equal(routeQuestion("Cosa devo restituire?"), "persone");
  for (const q of ["Chi ha il mio caricatore?", "Cosa devo restituire?", "A chi ho prestato il caricatore?"]) {
    assert.ok(AGENTS[routeQuestion(q)].tools.includes("prestiti"), q);
  }
  assert.ok(AGENTS.generale.tools.includes("prestiti"));
});

test("chi prepara i piani può vedere i buchi liberi", () => {
  assert.ok(AGENTS.operativo.tools.includes("tempo_libero"));
  assert.ok(AGENTS.operativo.tools.includes("proponi_piano"));
});
