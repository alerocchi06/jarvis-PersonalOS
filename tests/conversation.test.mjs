import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeHistory, visibleHistory, historyContext, routeWithHistory, chooseAgent, MAX_TURNS, MAX_A } from "../lib/conversation.js";
import { AGENTS, routeQuestion } from "../lib/agents.js";

const turn = (agente, q = "domanda", a = "risposta") => ({ q, a, agente });

test("la cronologia dal browser si ripulisce: forma, agente noto, lunghezze, ultimi sei", () => {
  assert.deepEqual(sanitizeHistory(null), []);
  assert.deepEqual(sanitizeHistory("x"), []);
  const dirty = [turn("finanze"), turn("sport"), turn("salute"), turn("finanze"), { q: 1, a: "x", agente: "finanze" }, turn("non-esiste"), turn("constructor"), { q: "a", a: "b" }, null,
    turn("sport", "x".repeat(900), "y".repeat(900)), turn("sport"), turn("pianificatore"), turn("salute")];
  const clean = sanitizeHistory(dirty);
  assert.equal(clean.length, MAX_TURNS);
  assert.deepEqual(clean.map((t) => t.agente), ["salute", "finanze", "sport", "sport", "pianificatore", "salute"]);
  assert.ok(sanitizeHistory([turn("sport", "x".repeat(900), "y".repeat(900))])[0].q.length <= 200);
  assert.ok(sanitizeHistory([turn("sport", "x".repeat(900), "y".repeat(900))])[0].a.length <= MAX_A);
});

test("PRIVACY: un agente gratuito non vede mai scambi con Claude né discorsi di soldi", () => {
  const history = [turn("finanze", "quanto ho speso?", "1.234 euro"), turn("persone", "pago 50 euro a Anna", "ok"), turn("sport", "quando gioca la Inter?", "domenica"), turn("generale", "dimmi tutto", "boh")];
  for (const free of ["pianificatore", "sport", "ricerca"]) {
    const seen = visibleHistory(AGENTS[free], history);
    assert.deepEqual(seen.map((t) => t.agente), ["sport"], free);
    const ctx = historyContext(AGENTS[free], history);
    assert.ok(!/1\.234|euro|boh/i.test(ctx), `${free} vede dati di soldi: ${ctx}`);
    assert.match(ctx, /domenica/);
  }
  // posta e salute stanno solo su Claude (regola dell'8 nov): le loro risposte non escono verso un'AI gratuita
  assert.deepEqual(visibleHistory(AGENTS.sport, [turn("posta", "ho mail?", "Marco ti ha scritto della vacanza"), turn("salute", "come sto?", "bene")]), []);
  // e nemmeno uno scambio di salute capitato a un altro agente
  assert.deepEqual(visibleHistory(AGENTS.sport, [turn("pianificatore", "quando ho il dentista?", "domani")]), []);
  // l'agente Salute, che sta su Claude, ricorda il suo discorso
  assert.equal(visibleHistory(AGENTS.salute, [turn("salute", "quanto peso?", "82 kg")]).length, 1);
});

test("un agente su Claude vede tutta la conversazione", () => {
  const history = [turn("finanze", "a", "b"), turn("sport", "c", "d")];
  assert.equal(visibleHistory(AGENTS.finanze, history).length, 2);
  assert.equal(visibleHistory(AGENTS.generale, history).length, 2);
  assert.match(historyContext(AGENTS.generale, history), /Utente: a\nJarvis: b\nUtente: c\nJarvis: d/);
});

test("senza storia, o solo privata per un agente gratuito, il contesto è vuoto", () => {
  assert.equal(historyContext(AGENTS.sport, []), "");
  assert.equal(historyContext(AGENTS.sport, [turn("finanze")]), "");
});

test("una frase breve che continua il discorso resta con l'ultimo agente", () => {
  const h = [turn("pianificatore")];
  for (const q of ["E dopodomani?", "e poi?", "Anche lui?", "Quindi?", "Perché?", "Cioè?", "e quello di giovedì", "Spiegami meglio", "Approfondisci", "Dimmi di più", "In che senso?", "Fai un esempio"]) {
    assert.equal(routeWithHistory(q, h, routeQuestion), "pianificatore", q);
  }
  assert.equal(routeWithHistory("E domani?", [turn("sport")], routeQuestion), "pianificatore"); // ha parole sue: vince la regola
});

test("PRIVACY: la continuazione non scavalca le parole private, e non vale dopo il Generale o l'Esecutore", () => {
  const h = [turn("pianificatore")];
  assert.equal(routeWithHistory("E quanto mi deve Anna?", h, routeQuestion), "finanze");
  assert.equal(routeWithHistory("E il mio peso?", h, routeQuestion), "salute");
  assert.equal(routeWithHistory("Spiegami quanto ho speso", h, routeQuestion), "finanze");
  assert.equal(routeWithHistory("Approfondisci il mio sonno", h, routeQuestion), "salute");
  assert.equal(routeWithHistory("e poi?", [turn("generale")], routeQuestion), "generale");
  assert.equal(routeWithHistory("Approfondisci", [turn("generale")], routeQuestion), "generale");
  assert.equal(routeWithHistory("e poi?", [turn("operativo")], routeQuestion), "generale");
  assert.equal(routeWithHistory("e poi?", [], routeQuestion), "generale");
});

test("una domanda lunga e senza parole proprie non viene incollata all'agente di prima", () => {
  assert.equal(routeWithHistory("Raccontami una storia lunga sulla vita nella città di Roma antica", [turn("pianificatore")], routeQuestion), "generale");
});

test("chooseAgent: la stanza toccata vale, ma i soldi vincono", () => {
  assert.equal(chooseAgent({ text: "cosa ho domani?", isQuestion: true, forced: "sport" }), "sport");       // scelta dell'utente
  assert.equal(chooseAgent({ text: "cosa ho domani?", isQuestion: true, forced: "finanze" }), "finanze");   // un agente privato scelto: ok
  assert.equal(chooseAgent({ text: "quanto ho speso oggi?", isQuestion: true, forced: "pianificatore" }), "finanze"); // privacy
  assert.equal(chooseAgent({ text: "pago 50 euro a Marco", isQuestion: true, forced: "persone" }), "finanze");
  assert.equal(chooseAgent({ text: "quanto peso?", isQuestion: true, forced: "ricerca" }), "ricerca");
  assert.equal(chooseAgent({ text: "com'è messa la classifica?", isQuestion: true, forced: "sport" }), "sport");   // nessuna parola privata: la scelta resta
  assert.equal(chooseAgent({ text: "cosa scade nei prossimi giorni?", isQuestion: true, forced: "pianificatore" }), "pianificatore");
  assert.equal(chooseAgent({ text: "segna 12 euro di caffè", isQuestion: false }), "operativo");
  assert.equal(chooseAgent({ text: "e domani?", isQuestion: true, history: [turn("sport")] }), "pianificatore");
  assert.equal(chooseAgent({ text: "x", isQuestion: true, forced: "non-esiste" }), "generale");
  assert.equal(chooseAgent({ text: "x", isQuestion: true, forced: "constructor" }), "generale");
});
