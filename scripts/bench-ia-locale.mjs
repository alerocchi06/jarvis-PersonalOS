#!/usr/bin/env node
// Runner ripetibile per Mark XIII.2 · B05 (10 casi sintetici: 1 giro a freddo + 2 a caldo).
// Uso: LOCAL_LLM_URL=http://127.0.0.1:11434 LOCAL_LLM_MODEL=qwen3:4b node scripts/bench-ia-locale.mjs
import { localLlmConfig } from "../lib/iaLocale.js";
import { CASI_B05, ISTRUZIONE_B05, valutaCasoB05, riepilogoBenchB05 } from "../lib/benchIaLocale.js";
import { metricaSicura } from "../lib/registriSicuri.js";

async function eseguiCaso(cfg, caso, freddo) {
  const inizio = Date.now();
  const headers = { "Content-Type": "application/json" };
  if (cfg.apiKey && cfg.apiKey !== "ollama") headers.Authorization = `Bearer ${cfg.apiKey}`;
  const res = await fetch(`${cfg.baseURL}/chat/completions`, {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0,
      max_tokens: 200,
      messages: [
        { role: "system", content: ISTRUZIONE_B05 },
        { role: "user", content: caso.prompt },
      ],
    }),
  });
  const totaleMs = Date.now() - inizio;
  if (!res.ok) return { id: caso.id, freddo, ok: false, invenzione: false, ttftMs: totaleMs, totaleMs, motivo: `HTTP ${res.status}` };
  const data = await res.json().catch(() => ({}));
  const testo = String(data?.choices?.[0]?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const v = valutaCasoB05(caso.id, testo);
  return { id: caso.id, freddo, ...v, ttftMs: totaleMs, totaleMs };
}

async function main() {
  const cfg = localLlmConfig(process.env);
  if (!cfg) {
    console.error("Imposta LOCAL_LLM_URL (es. http://127.0.0.1:11434) e LOCAL_LLM_MODEL prima di lanciare il benchmark B05.");
    process.exit(1);
  }
  console.log(`B05 · Modello: ${cfg.model} · Endpoint: ${cfg.baseURL}`);
  const tutti = [];
  for (let giro = 0; giro < 3; giro++) {
    const freddo = giro === 0;
    const giroRis = [];
    for (const caso of CASI_B05) {
      const r = await eseguiCaso(cfg, caso, freddo);
      giroRis.push(r);
      tutti.push(r);
    }
    const okGiro = giroRis.filter((r) => r.ok).length;
    console.log(`Giro ${giro + 1} (${freddo ? "freddo" : "caldo"}): ${okGiro}/${CASI_B05.length}`);
  }
  const ultimoCaldo = tutti.slice(-CASI_B05.length);
  const sintesi = riepilogoBenchB05(ultimoCaldo);
  console.log("Sintesi ultimo giro a caldo:", sintesi);
  console.log("Metrica sicura:", metricaSicura({ categoria: "bench-b05", durataMs: sintesi.medianaTotaleMs || 0, esito: sintesi.esito !== "bocciato", motore: cfg.model }));
}

main().catch((err) => {
  console.error("Errore B05:", err?.message || err);
  process.exit(1);
});
