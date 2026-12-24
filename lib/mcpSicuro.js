// Filtro di privacy per collegare bot esterni (es. OpenMausBot su NVIDIA Nemotron 3) a Jarvis via /api/mcp?sicuro=1:
// lascia vedere SOLO task, calendario, piano di studio, università e registrazioni non sensibili, oscurando qualsiasi voce
// che riguardi soldi o salute (riusa lib/finanza.js). Pura, senza rete. Provata in tests/mcpSicuro.test.mjs.
import { looksSensitive, redactFinancial } from "./finanza.js";

export const TOOLS_SICURI = new Set(["anticipo_appello", "anteprima_studio", "task_aperti", "calendario", "piano_studio", "universita", "registra", "aggiungi_ripasso"]);

export const toolConsentitoSicuro = (name) => TOOLS_SICURI.has(name);

export const filtraToolsSicuri = (tools = []) => tools.filter((t) => toolConsentitoSicuro(t?.name));

export const testoConsentitoSicuro = (testo) => !looksSensitive(String(testo || ""));

export const pulisciRisultatoSicuro = (result) => redactFinancial(result);
