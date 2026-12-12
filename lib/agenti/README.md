# Agenti di Jarvis

Un agente interno = un file qui dentro (`lib/agenti/`). I 9 agenti attuali sono: **Finanze**, **Salute**, **Posta**, **Pianificatore**, **Università**, **Persone**, **Interessi**, **Sport** e **Generale** (tutti con prompt strutturato e strumenti mirati, rilavorati a dicembre 2026).

Per aggiungerne uno nuovo (per un interesse, un lavoro, un progetto):

1. Crea `lib/agenti/<nome>.js` copiando `sport.js` o `interessi.js`.
2. Compila: `id`, `icona`, `nome`, `descrizione` (una frase per la schermata Agenti), `ruolo` (istruzione chiara e concisa per il modello), `tools` (nomi di strumenti, vedi `lib/agentTools.js`), `gratis`, `priorita`, `trigger` (le parole che lo fanno scegliere).
3. Aggiungilo all'elenco in `lib/agents.js`.
4. Se serve un dato nuovo, aggiungi lo strumento in `lib/agentTools.js` (e ricorda: qualsiasi azione che scrive o invia qualcosa passa sempre dalla conferma a due tocchi).

## Regole che non si piegano

- **Privacy AI gratuita vs Anthropic:** `gratis: true` manda ciò che l'agente legge a un'AI gratuita (Groq/Gemini). **Finanze, Salute, Posta e Generale restano sempre `gratis: false`** (solo Anthropic). `lib/finanza.js` (`looksSensitive`) ferma comunque qualsiasi domanda su soldi o salute prima che raggiunga un'AI gratuita e toglie gli strumenti sensibili (`MONEY_TOOLS`).
- **Bot esterni sul Mac (MCP sicuro):** i bot che girano sul Mac (`mac-companion/jarvis-mausbot.mjs`) **non** usano questi agenti né l'MCP completo: accedono solo a `/api/mcp?sicuro=1` (`lib/mcpSicuro.js`), che non espone mai soldi, salute o email (solo agenda, task, università, note e `aggiungi_ripasso` per le flashcard).
- **Verifiche:** dopo ogni modifica lancia `npm test` — `tests/agents.test.mjs`, `tests/politicaIA.test.mjs` e `tests/mcpSicuro.test.mjs` controllano tutte le regole di privacy.
