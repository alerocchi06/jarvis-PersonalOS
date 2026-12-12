// Lo stesso giro di lib/agentLoop.js, ma per i servizi che parlano come
// OpenAI (Groq, Gemini, OpenRouter...): `client.chat.completions.create`,
// strumenti nel formato "function", risultati come messaggi `tool`.
// Gli strumenti sono gli stessi oggetti { name, description, inputSchema, run }
// dell'agente di Claude. Nessuna rete qui dentro: il client arriva da fuori.
import { runTool } from "./agentLoop.js";
import { creaLoopGuard } from "./loopGuard.js";

export async function* runOpenAiAgentLoop({ client, model, system, question, tools, maxSteps = 5, maxTokens = 1200, usage = null, onEvent = null, deadline = null }) {
  const byName = new Map(tools.map((t) => [t.name, t]));
  const toolDefs = tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.inputSchema } }));
  const messages = [{ role: "system", content: system }, { role: "user", content: question }];
  const guard = creaLoopGuard({ maxIdentiche: 2 });
  let steps = 0;

  for (let step = 0; step < maxSteps; step++) {
    // Una scadenza complessiva: un servizio lento non deve mangiare il tempo del ripiego.
    if (deadline && Date.now() > deadline) throw new Error("scadenza superata");
    const lastStep = step === maxSteps - 1;
    const response = await client.chat.completions.create({
      model,
      max_tokens: maxTokens,
      messages,
      ...(toolDefs.length ? { tools: toolDefs, tool_choice: lastStep ? "none" : "auto" } : {}),
    });
    steps += 1;
    if (usage) {
      usage.steps = steps;
      usage.inputTokens = (usage.inputTokens || 0) + (response.usage?.prompt_tokens || 0);
      usage.outputTokens = (usage.outputTokens || 0) + (response.usage?.completion_tokens || 0);
    }

    const message = response.choices?.[0]?.message;
    const calls = Array.isArray(message?.tool_calls) ? message.tool_calls : [];
    if (calls.length === 0 || lastStep) {
      const text = typeof message?.content === "string" ? message.content.trim() : "";
      yield text || "Il modello non ha restituito una risposta.";
      return;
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
