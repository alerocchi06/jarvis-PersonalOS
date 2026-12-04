import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeAgents, formatAgentsText } from "../lib/agentStats.js";

const agents = [
  { id: "finanze", nome: "Finanze", icona: "💶", ruolo: "Soldi.", gratis: false, tools: ["spese"] },
  { id: "sport", nome: "Sport", icona: "⚽", ruolo: "Calcio.", gratis: true, tools: ["sport"] },
];
const now = Date.parse("2026-11-06T12:00:00Z");
const runs = [
  { agent: "finanze", tools: ["spese", "debiti"], provider: "claude", inputTokens: 1000, outputTokens: 100, costUsd: 0.02, durationMs: 4000, ok: true, createdAt: "2026-11-06T10:00:00Z" },
  { agent: "finanze", tools: ["spese"], provider: "claude", inputTokens: 500, outputTokens: 50, costUsd: 0.01, durationMs: 2000, ok: false, createdAt: "2026-11-05T10:00:00Z" },
  { agent: "finanze", tools: ["spese"], provider: "claude", inputTokens: 1, outputTokens: 1, costUsd: 9, durationMs: 1, ok: true, createdAt: "2026-10-01T10:00:00Z" },
  { agent: "sport", tools: ["sport"], provider: "groq", inputTokens: 300, outputTokens: 30, costUsd: 0, durationMs: 3000, ok: true, createdAt: "2026-11-06T09:00:00Z" },
];

test("somma domande, costi e token per agente, solo nella finestra di tempo", () => {
  const [fin, spo] = summarizeAgents(agents, runs, { sinceMs: 7 * 86400000, now });
  assert.deepEqual([fin.domande, fin.fallite, fin.costoUsd, fin.token, fin.durataMediaMs], [2, 1, 0.03, 1650, 3000]);
  assert.equal(fin.ultima, "2026-11-06T10:00:00Z");
  assert.deepEqual(fin.strumentiUsati, [{ nome: "spese", n: 2 }, { nome: "debiti", n: 1 }]);
  assert.deepEqual([spo.domande, spo.costoUsd, spo.provider], [1, 0, { groq: 1 }]);
});

test("un agente senza attività ha zeri e nessuna data", () => {
  const [fin] = summarizeAgents(agents, [], { sinceMs: 86400000, now });
  assert.deepEqual([fin.domande, fin.costoUsd, fin.ultima, fin.durataMediaMs], [0, 0, null, 0]);
});

test("il testo di /agenti dice dove gira ognuno e cosa ha fatto", () => {
  const text = formatAgentsText(summarizeAgents(agents, runs, { sinceMs: 7 * 86400000, now }), 7);
  assert.match(text, /💶 Finanze \(Claude\) — 2 risposte, \$0\.030/);
  assert.match(text, /⚽ Sport \(gratis\) — 1 risposta/);
  assert.match(text, /usa di più: spese, debiti/);
  assert.match(text, /\/finanze quanto ho speso/);
});

test("salute, posta ed esecutore non risultano mai gratis, anche se l'agente lo permetterebbe", () => {
  const r = summarizeAgents([{ id: "salute", nome: "Salute", gratis: true }, { id: "posta", nome: "Posta", gratis: true }, { id: "sport", nome: "Sport", gratis: true }], []);
  assert.deepEqual(r.map((a) => a.gratis), [false, false, true]);
});
