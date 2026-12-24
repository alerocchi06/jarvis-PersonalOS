# Mark XIII.2 · B01 — Fotografia catena AI gratuita, voce e bot Mac

Verifica sul codice del 20 dicembre 2026 (prima di installare modelli locali o valutare OmniRoute).

## 1. Sequenza di `freeLlmChain` (`lib/agents.js:103-136`)

- **Ordine normale:** `locale` (se `LOCAL_LLM_URL` valido) → `nvidia` → `openrouter` → `groq` → `gemini` (se `FREE_LLM_PROVIDER` è impostato, quel fornitore passa davanti agli altri cloud).
- **Modalità solo locale (`LOCAL_LLM_PRIVATE=1`):** restituisce solo `[locale]` (o `[]` se manca), zero fornitori cloud.
- **Priorità vocale separata (`ordinaCatenaPerVoce`):** `locale` (-1) → `groq` (0) → `gemini` (1) → `nvidia` (2) → `openrouter` (3), per privilegiare la bassa latenza rispetto ai modelli da 550B.

## 2. Chiamanti di `chiediGratis` e comportamento su risultato vuoto (`null`)

| Chiamante | Compito | Cosa fa se `chiediGratis` ritorna `null` |
|---|---|---|
| `lib/marketSummary.js:24` | `mercati` | Ripiega su Anthropic (o `null` se manca `ANTHROPIC_API_KEY`). |
| `lib/translate.js:23` | `traduzione` | Ripiega su Anthropic (o testo originale invariato se manca chiave). |
| `lib/mailUrgentiJob.js:15` | `posta-urgente` | Ripiega su Anthropic Haiku (o `null` se manca chiave). |
| `lib/importaPianoServer.js:18` | `importa-piano` | Ripiega su Anthropic Sonnet (o `null` se manca chiave). |
| `lib/ticketExtraction.js:43` | `biglietti` | Ripiega su Anthropic Haiku (o `null` se manca chiave). |
| `lib/ricercaApprofonditaAI.js:41` | ricerca approfondita | Ripiega su Anthropic se `null` o risposta bocciata da `sanifica`. |
| `lib/mailDigestRun.js:11` | `posta` | Ripiega su Anthropic Haiku (o `null` se manca chiave). |
| `app/api/crm/search/route.js:62` | `crm-cerca` | Ripiega su Anthropic (o ricerca testuale locale `textSearch` se manca chiave). |

*Nota osservata:* tutti gli 8 chiamanti ripiegano su Anthropic quando `chiediGratis` ritorna `null`; il solo blocco `LOCAL_LLM_PRIVATE=1` oggi ferma il ripiego su Anthropic dentro `streamAgentAnswer` (`lib/agent.js`), non ancora nei singoli job batch sopra.

## 3. Bot Mac (`mac-companion/jarvis-mausbot.mjs:27,193`)

- Usa un **modello NVIDIA fisso** (`DEFAULT_MODEL = "nvidia/nvidia/nemotron-3-ultra-550b-a55b"`) eseguito via `opencode run --standalone --archived --format json -m <DEFAULT_MODEL>`.
- Non ha un secondo modello di riserva sul Mac: se NVIDIA risponde `400 DEGRADED function cannot be invoked`, `erroreBotMac()` (`lib/mausbotPonte.js:83-94`) restituisce un messaggio pulito senza esporre il prompt.
- Il percorso deterministico Excel (`mac-companion/pianoEsamiLocale.mjs`) gira prima di OpenCode e continua a funzionare anche con NVIDIA giù.

## 4. Prova simulata del disservizio

Coperta in `tests/iaLocaleB01.test.mjs`:
- `chiediGratis`: NVIDIA `400 DEGRADED` → passa automaticamente a Groq; se tutti giù → `null` pulito.
- `erroreBotMac`: output JSON OpenCode con `DEGRADED function cannot be invoked` → messaggio pulito, zero fuga del prompt.
