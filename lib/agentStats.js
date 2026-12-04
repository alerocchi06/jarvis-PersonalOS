// Dal registro delle risposte (agent_runs) a "cosa fa ogni agente": quante
// domande, quanto costano, quali strumenti usa di più, quando ha lavorato
// l'ultima volta. Pura, senza database: la usano la schermata Agenti e il
// comando /agenti di Telegram.

import { AGENTI_SOLO_ANTHROPIC } from "./agents.js";

export function summarizeAgents(agents, runs, { sinceMs = 0, now = Date.now() } = {}) {
  const from = now - sinceMs;
  const inWindow = sinceMs > 0 ? runs.filter((r) => Date.parse(r.createdAt) >= from) : runs;
  return agents.map((a) => {
    const mine = inWindow.filter((r) => r.agent === a.id);
    const tools = new Map();
    for (const r of mine) for (const t of r.tools || []) tools.set(t, (tools.get(t) || 0) + 1);
    const providers = {};
    for (const r of mine) providers[r.provider] = (providers[r.provider] || 0) + 1;
    return {
      id: a.id,
      nome: a.nome,
      icona: a.icona || "🤖",
      ruolo: a.ruolo,
      descrizione: a.descrizione || a.ruolo,
      // salute, posta ed esecutore restano SEMPRE su Anthropic (lib/agents.js): l'etichetta "gratis" li mostrava come gratuiti (dic 2026)
      gratis: a.gratis === true && !AGENTI_SOLO_ANTHROPIC.includes(a.id),
      strumenti: a.tools,
      domande: mine.length,
      fallite: mine.filter((r) => r.ok === false).length,
      costoUsd: Math.round(mine.reduce((s, r) => s + (r.costUsd || 0), 0) * 10000) / 10000,
      token: mine.reduce((s, r) => s + (r.inputTokens || 0) + (r.outputTokens || 0), 0),
      durataMediaMs: mine.length ? Math.round(mine.reduce((s, r) => s + (r.durationMs || 0), 0) / mine.length) : 0,
      ultima: mine.length ? mine.reduce((m, r) => (r.createdAt > m ? r.createdAt : m), mine[0].createdAt) : null,
      strumentiUsati: [...tools.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([nome, n]) => ({ nome, n })),
      provider: providers,
    };
  });
}

// Il testo di /agenti per Telegram: una riga per agente, in breve.
export function formatAgentsText(summary, giorni) {
  const lines = [`🤖 I miei agenti (ultimi ${giorni} giorni)`, ""];
  for (const a of summary) {
    const dove = a.gratis ? "gratis" : "Claude";
    const attivita = a.domande ? `${a.domande} ${a.domande === 1 ? "risposta" : "risposte"}${a.costoUsd ? `, $${a.costoUsd.toFixed(3)}` : ""}` : "nessuna risposta";
    lines.push(`${a.icona} ${a.nome} (${dove}) — ${attivita}`);
    lines.push(`   ${a.descrizione || a.ruolo}`);
    if (a.strumentiUsati.length) lines.push(`   usa di più: ${a.strumentiUsati.map((t) => t.nome).join(", ")}`);
  }
  lines.push("", "Per chiedere a uno in particolare: /finanze quanto ho speso?");
  return lines.join("\n");
}
