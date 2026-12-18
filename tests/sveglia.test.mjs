import { test } from "node:test";
import assert from "node:assert/strict";
import { comandoSveglia } from "../lib/sveglia.js";

test("'Ehi Jarvis' (la frase che l'app suggerisce) sveglia davvero", () => {
  assert.equal(comandoSveglia("Ehi Jarvis compra il latte"), "compra il latte");
  assert.equal(comandoSveglia("hey giarvis, che ho oggi"), "che ho oggi");
  assert.equal(comandoSveglia("ei jarvis"), "");
  assert.equal(comandoSveglia("ho visto Jarvis al cinema"), null);
});

test("ogni app risponde al suo nome", () => {
  assert.equal(comandoSveglia("Ehi Profilo3 ricordami il pane", "Profilo3"), "ricordami il pane");
  assert.equal(comandoSveglia("ok edit, acqua", "Profilo2"), "acqua");
  assert.equal(comandoSveglia("Ehi Jarvis ciao", "Profilo3"), null);
});

import { interpretaAscolto } from "../lib/sveglia.js";
import { avviaAscolto } from "../lib/ascoltoAmbientale.js";

test("non si attiva per citazioni, congiunzioni o nomi in mezzo al discorso", () => {
  for (const frase of ["quando dico ehi Jarvis si accende", "e Jarvis cosa fa", "Jarvis è un film", "eh Jarvis", "parlo di Jarvis"]) {
    assert.equal(comandoSveglia(frase), null);
  }
  assert.equal(comandoSveglia("Jarvis, che ho domani?"), "che ho domani?");
  assert.equal(comandoSveglia("Jarvis"), "");
});
test("attende dopo il nome o una frase incompleta", () => {
  for (const t of ["", "ricordami di", "segna un", "compra il latte e", "domani alle", "aggiungi"]) {
    assert.equal(interpretaAscolto(t).tipo, "attendi");
  }
  assert.equal(interpretaAscolto("ricordami di comprare il latte").tipo, "invia");
});
test("annulla e correzioni si distinguono da una richiesta completa", () => {
  for (const t of ["lascia stare", "compra il latte, no lascia stare", "annulla", "fermati"]) assert.equal(interpretaAscolto(t).tipo, "annulla");
  assert.equal(interpretaAscolto("compra il latte, anzi compra il pane").testo, "compra il pane");
  assert.equal(interpretaAscolto("domani alle tre, anzi alle quattro").tipo, "rivedi");
});
test("le continuazioni accettano solo domande brevi e con contesto", () => {
  assert.equal(interpretaAscolto("e domani?", "Che ho oggi?").tipo, "domanda");
  assert.equal(interpretaAscolto("e domani?").tipo, "attendi");
  assert.notEqual(interpretaAscolto("e domani compra il pane", "Che ho oggi?").tipo, "domanda");
});

function prova(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const inviati = [], stati = [];
  let rec, precedente = null;
  class SR {
    start() { rec = this; }
    abort() {}
  }
  const stop = avviaAscolto({ SR, nome:"Jarvis", stato: s => stati.push(s), richiamo: () => stati.push("segnale"), sospendi: () => stati.push("pausa"), invia: (...x) => inviati.push(x), precedente: () => precedente });
  return { inviati, stati, stop, tick: n => t.mock.timers.tick(n), contesto: x => { precedente=x; }, rec: () => rec,
    parla: (...frasi) => rec.onresult({ results: frasi.map(x => Object.assign([{transcript: String(x).replace(/^~/,"")}], {isFinal: !x.startsWith("~")})) }) };
}
test("aspetta il risultato definitivo, unisce le pause e invia una volta", t => {
  const x = prova(t);
  x.parla("~Ehi Jarvis compra il"); x.tick(2000);
  x.parla("Ehi Jarvis ricordami di"); x.tick(2500);
  assert.equal(x.inviati.length,0);
  x.parla("Ehi Jarvis ricordami di","studiare"); x.tick(2000);
  assert.deepEqual(x.inviati,[["ricordami di studiare",false]]);
});
test("dopo stop ignora risultati tardivi e timer", t => {
  const x=prova(t);
  x.parla("Jarvis dimmi le notizie"); x.stop(); x.parla("Jarvis compra il pane"); x.tick(6000);
  assert.equal(x.inviati.length,0);
});
test("annullamento dopo una pausa e risultati provvisori non partono", t => {
  const x=prova(t);
  x.parla("Ehi Jarvis compra il pane"); x.parla("Ehi Jarvis compra il pane","no lascia stare"); x.tick(2000);
  x.parla("~Jarvis compra il pane"); x.rec().onend(); x.tick(7000);
  assert.equal(x.inviati.length,0);
});
test("una correzione del browser revoca un’attivazione provvisoria", t => {
  const x=prova(t);
  x.parla("~Jarvis dimmi la data"); x.parla("parlavo del film"); x.tick(3000);
  assert.equal(x.inviati.length,0);
});
test("il permesso negato ferma i tentativi e segnala il problema", t => {
  const x=prova(t), r=x.rec();
  r.onerror({error:"not-allowed"}); r.onend(); x.tick(10000);
  assert.equal(x.rec(),r); assert.match(x.stati.at(-1),/permesso/i);
});
test("domanda collegata senza nome, mai un comando di scrittura", t => {
  const x=prova(t); x.contesto("Che ho oggi?");
  x.parla("compra il latte"); x.tick(2000); assert.equal(x.inviati.length,0);
  x.parla("compra il latte","e domani"); x.tick(2000);
  assert.equal(x.inviati[0][1],true); assert.match(x.inviati[0][0],/Che ho oggi/);
});
test("se il browser chiude dopo il nome, il nuovo ascolto completa la frase una volta", t => {
  const x = prova(t);
  x.parla("Ehi Jarvis"); const vecchio = x.rec(); vecchio.onend(); x.tick(500);
  assert.notEqual(x.rec(),vecchio);
  x.parla("che ho oggi"); x.tick(1700);
  assert.deepEqual(x.inviati,[["che ho oggi",false]]);
});
test("la frase incompleta scade e non cattura la conversazione successiva", t => {
  const x = prova(t);
  x.parla("Jarvis ricordami di"); x.rec().onend(); x.tick(500); x.tick(5700); x.tick(500);
  x.parla("comprare il pane"); x.tick(2000);
  assert.equal(x.inviati.length,0);
});
test("una domanda fuori tempo non viene inviata né registrata", t => {
  const x = prova(t);
  x.contesto("Che ho oggi?"); x.parla("e domani"); x.contesto(null); x.tick(2000);
  assert.equal(x.inviati.length,0);
});
test("un errore di rete invalida la trascrizione in sospeso", t => {
  const x = prova(t);
  x.parla("Jarvis compra il latte"); x.rec().onerror({ error:"network" }); x.tick(3000);
  assert.equal(x.inviati.length,0);
});
test("smetti di ascoltare mette in pausa senza inviare", t => {
  const x=prova(t);
  x.parla("Jarvis smetti di ascoltare"); x.tick(7000);
  assert.equal(x.stati.at(-1),"pausa");
  assert.equal(x.inviati.length,0);
});
test("richiamo singolo e varianti prudenti del nome", () => {
  for (const frase of ["Jarvis!", "Jervis", "Gervis", "Svegliati Jarvis", "Jarvis sei sveglio?", "Jarvis, ascolta"]) {
    assert.equal(comandoSveglia(frase), "");
  }
  assert.equal(comandoSveglia("Sveglia Jarvis, che ho oggi?"), "che ho oggi?");
  for (const frase of ["service", "Davis", "Travis", "svegliati che è tardi", "ho detto svegliati Jarvis"]) assert.equal(comandoSveglia(frase), null);
});
test("il solo nome dà un segnale una volta e non viene salvato", t => {
  const x = prova(t);
  x.parla("~Jarvis"); assert.ok(!x.stati.includes("segnale"));
  x.parla("Jarvis"); x.parla("Jarvis"); x.tick(2000);
  assert.equal(x.stati.filter(s => s === "segnale").length,1);
  assert.equal(x.inviati.length,0);
  x.parla("Jarvis", "che ho oggi"); x.tick(1800);
  assert.deepEqual(x.inviati,[["che ho oggi",false]]);
});
test("il richiamo con domanda non fa suonare il segnale sopra la voce", t => {
  const x=prova(t); x.parla("Jervis che ho oggi"); x.tick(1800);
  assert.equal(x.stati.includes("segnale"),false);
  assert.deepEqual(x.inviati,[["che ho oggi",false]]);
});
test("dopo un richiamo scaduto la conversazione resta esclusa", t => {
  const x=prova(t); x.parla("Jarvis"); x.tick(8200); x.tick(500);
  x.parla("compra il pane"); x.tick(2000); assert.equal(x.inviati.length,0);
});

import { riconoscitoreMac } from "../lib/ascoltoAmbientale.js";
import { sembraDomandaParlata } from "../lib/siri.js";
import { ordinaCatenaPerVoce } from "../lib/agents.js";

test("approfondisci e seguiti naturali funzionano sia col nome sia subito dopo una risposta", () => {
  for (const frase of ["Jarvis, approfondisci", "Jarvis parlami della mia giornata", "Jarvis spiegami meglio", "Jarvis riassumi"]) {
    assert.ok(comandoSveglia(frase), frase);
  }
  for (const seguito of ["approfondisci", "spiegami meglio", "dimmi di più", "perché?", "in che senso?", "continua"]) {
    assert.deepEqual(interpretaAscolto(seguito, "Che ho oggi?"), { tipo: "domanda", testo: seguito.replace(/[?]+$/, "") });
    assert.equal(interpretaAscolto(seguito, null).tipo, "invia");
    assert.equal(sembraDomandaParlata(seguito), true, seguito);
  }
  assert.equal(sembraDomandaParlata("parlami della mia giornata"), true);
});

test("ordinaCatenaPerVoce mette i motori rapidi (Groq, Gemini) davanti a quelli lenti", () => {
  const catena = [{ provider: "nvidia" }, { provider: "openrouter" }, { provider: "gemini" }, { provider: "groq" }];
  assert.deepEqual(ordinaCatenaPerVoce(catena).map((c) => c.provider), ["groq", "gemini", "nvidia", "openrouter"]);
});

test("il Mac ascolta solo gli eventi della sessione corrente", () => {
  const eventi = new EventTarget(), log = [], testi = [];
  const SR = riconoscitoreMac(eventi, { postMessage: m => log.push(m) });
  const a = new SR();
  a.onresult = e => testi.push(e.results[0][0].transcript);
  a.start();
  const id = log[0].id;
  const emetti = id => eventi.dispatchEvent(new CustomEvent("jarvis:mac-frase", { detail:{ id, frase:"Jarvis" } }));
  emetti("altra"); emetti(id); a.abort(); emetti(id);
  assert.deepEqual(testi,["Jarvis"]);
  assert.deepEqual(log.map(m=>m.azione),["inizia","fine"]);
});
