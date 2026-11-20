# Agenti di Jarvis

Un agente = un file qui dentro. Per aggiungerne uno (per un interesse, un lavoro, un progetto):

1. Crea `lib/agenti/<nome>.js` copiando `sport.js` o `interessi.js`.
2. Compila: `id`, `icona`, `nome`, `descrizione` (una frase per la schermata Agenti), `ruolo` (istruzione per il modello), `tools` (nomi di strumenti, vedi `lib/agentTools.js`),
   `gratis`, `priorita`, `trigger` (le parole che lo fanno scegliere).
3. Aggiungilo all'elenco in `lib/agents.js`.
4. Se serve un dato nuovo, aggiungi lo strumento (di sola lettura) in `lib/agentTools.js`.

## Regole che non si piegano
- **Privacy:** `gratis: true` manda quello che l'agente legge a un'AI gratuita (Groq). Dal 6 nov 2026 lo
  fanno tutti gli agenti TRANNE i soldi: Finanze e Generale restano `gratis: false`, e `lib/finanza.js`
  ferma comunque ogni domanda con cifre o parole di soldi, e toglie i dati finanziari dagli strumenti.
  Un nuovo agente gratuito non deve avere strumenti di soldi (`MONEY_TOOLS`).
- Dopo ogni modifica: `npm test` (tests/agents.test.mjs controlla le regole di privacy).
