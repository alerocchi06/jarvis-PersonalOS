// Lo stesso giro di lib/agentLoop.js, ma per i servizi che parlano come
// OpenAI (Groq, Gemini, OpenRouter...): `client.chat.completions.create`,
// strumenti nel formato "function", risultati come messaggi `tool`.
// Gli strumenti sono gli stessi oggetti { name, description, inputSchema, run }
// dell'agente di Claude. Nessuna rete qui dentro: il client arriva da fuori.
import { runTool } from "./agentLoop.js";
import { creaLoopGuard } from "./loopGuard.js";

export async function* runOpenAiAgentLoop({ client, model, system, question, tools, maxSteps = 5, maxTokens = 1200, usage = null, onEvent = null, deadline = null, stream = false }) {
  const byName = new Map(tools.map((t) => [t.name, t]));
  const toolDefs = tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.inputSchema } }));
  const messages = [{ role: "system", content: system }, { role: "user", content: question }];
  const guard = creaLoopGuard({ maxIdentiche: 2 });
  let steps = 0;

  for (let step = 0; step < maxSteps; step++) {
    // Una scadenza complessiva: un servizio lento non deve mangiare il tempo del ripiego.
    if (deadline && Date.now() > deadline) throw new Error("scadenza superata");
    const lastStep = step === maxSteps - 1;
    const req = {
      model,
      max_tokens: maxTokens,
      messages,
      ...(toolDefs.length ? { tools: toolDefs, tool_choice: lastStep ? "none" : "auto" } : {}),
    };

    let message;
    let calls = [];

    if (stream) {
      const response = await client.chat.completions.create({ ...req, stream: true });
      steps += 1;
      const toolMap = new Map();
      let fullText = "";
      let emesso = "";
      let inThink = false;
      let codaThink = "";

      for await (const part of response) {
        if (usage && part?.usage) {
          usage.inputTokens = (usage.inputTokens || 0) + (part.usage.prompt_tokens || 0);
          usage.outputTokens = (usage.outputTokens || 0) + (part.usage.completion_tokens || 0);
        }
        const delta = part?.choices?.[0]?.delta;
        if (!delta) continue;
        if (Array.isArray(delta.tool_calls)) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index ?? 0;
            const cur = toolMap.get(idx) || { id: tc.id || `call_${idx}`, type: "function", function: { name: "", arguments: "" } };
            if (tc.id) cur.id = tc.id;
            if (tc.function?.name) cur.function.name += tc.function.name;
            if (tc.function?.arguments) cur.function.arguments += tc.function.arguments;
            toolMap.set(idx, cur);
          }
        }
        if (typeof delta.content === "string" && delta.content) {
          fullText += delta.content;
          if (toolMap.size > 0) continue;
          codaThink += delta.content;
          while (codaThink) {
            if (inThink) {
              const fine = codaThink.indexOf("</think>");
              if (fine < 0) { codaThink = codaThink.slice(-8); break; }
              codaThink = codaThink.slice(fine + 8).replace(/^\s+/, "");
              inThink = false;
            } else {
              const inizio = codaThink.indexOf("<think>");
              if (inizio >= 0) {
                const prima = codaThink.slice(0, inizio);
                if (prima) { emesso += prima; yield prima; }
                codaThink = codaThink.slice(inizio + 7);
                inThink = true;
              } else {
                // Trattieni al massimo 6 caratteri in coda se potrebbero iniziare "<think>"
                const tag = codaThink.lastIndexOf("<");
                if (tag >= 0 && tag >= codaThink.length - 6 && "<think>".startsWith(codaThink.slice(tag))) {
                  const sicuro = codaThink.slice(0, tag);
                  if (sicuro) { emesso += sicuro; yield sicuro; }
                  codaThink = codaThink.slice(tag);
                  break;
                }
                emesso += codaThink;
                yield codaThink;
                codaThink = "";
              }
            }
          }
        }
      }
      if (!inThink && codaThink && toolMap.size === 0) {
        emesso += codaThink;
        yield codaThink;
      }
      if (usage) usage.steps = steps;
      calls = [...toolMap.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
      message = { role: "assistant", content: fullText || null, ...(calls.length ? { tool_calls: calls } : {}) };
      if (calls.length === 0 || lastStep) {
        if (!emesso.trim()) yield "Il modello non ha restituito una risposta.";
        return;
      }
    } else {
      const response = await client.chat.completions.create(req);
      steps += 1;
      if (usage) {
        usage.steps = steps;
        usage.inputTokens = (usage.inputTokens || 0) + (response.usage?.prompt_tokens || 0);
        usage.outputTokens = (usage.outputTokens || 0) + (response.usage?.completion_tokens || 0);
      }
      message = response.choices?.[0]?.message;
      calls = Array.isArray(message?.tool_calls) ? message.tool_calls : [];
      if (calls.length === 0 || lastStep) {
        const text = typeof message?.content === "string" ? message.content.trim() : "";
        yield text || "Il modello non ha restituito una risposta.";
        return;
      }
    }

    messages.push(message);
    if (usage) usage.tools = [...(usage.tools || []), ...calls.map((c) => c.function?.name).filter(Boolean)];
    const names = calls.map((c) => c.function?.name).filter(Boolean);
    onEvent?.({ type: "strumenti", nomi: names });
    const results = await Promise.all(
      calls.map((c) => {
        let input = {};
        try {
          input = c.function?.arguments ? JSON.parse(c.function.arguments) : {};
        } catch {
          return Promise.resolve({ content: "Argomenti dello strumento non validi.", isError: true });
        }
        const v = guard.controlla(c.function?.name, input);
        if (v.bloccato) return Promise.resolve({ content: v.motivo, isError: true });
        return runTool(byName.get(c.function?.name), input);
      })
    );
    onEvent?.({ type: "strumenti_fine", nomi: names });
    calls.forEach((c, i) => messages.push({ role: "tool", tool_call_id: c.id, content: results[i].content }));
  }
}
