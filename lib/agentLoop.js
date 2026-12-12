import { senzaPensiero } from "./modelliClaude.js";
import { creaLoopGuard } from "./loopGuard.js";
// Il giro "chiedi → il modello sceglie uno strumento → leggi il risultato →
// chiedi di nuovo" per rispondere a una domanda in più passi. Niente rete e
// niente database qui dentro: il client del modello e gli strumenti arrivano
// da fuori, così si prova tutto con un finto modello (tests/agentLoop.test.mjs).
//
// Due freni, perché ogni giro è una chiamata a pagamento: un tetto ai passi
// (`maxSteps`) e, all'ultimo passo, il divieto di chiamare altri strumenti —
// il modello deve rispondere con quello che ha.

const MAX_TOOL_OUTPUT_CHARS = 12000;

export function toolResultText(result) {
  const blocks = Array.isArray(result?.content) ? result.content : null;
  const raw = blocks ? blocks.map((b) => (typeof b?.text === "string" ? b.text : "")).join("\n") : typeof result === "string" ? result : JSON.stringify(result ?? null);
  return raw.length > MAX_TOOL_OUTPUT_CHARS ? `${raw.slice(0, MAX_TOOL_OUTPUT_CHARS)}… (troncato)` : raw;
}

export async function runTool(tool, input) {
  if (!tool) return { content: "Strumento sconosciuto.", isError: true };
  try {
    const result = await tool.run(input && typeof input === "object" ? input : {});
    return { content: toolResultText(result), isError: result?.isError === true };
  } catch (error) {
    console.error(`agente: ${tool.name} fallito:`, error);
    return { content: `Errore: ${error?.message || "qualcosa è andato storto"}`, isError: true };
  }
}

// Restituisce, un pezzo alla volta, il testo della risposta finale.
// `usage` (opzionale) viene riempito con i token consumati in totale.
export async function* runAgentLoop({ client, model, system, question, tools, maxSteps = 5, maxTokens = 1200, usage = null, onEvent = null }) {
  const byName = new Map(tools.map((t) => [t.name, t]));
  const toolDefs = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
  const messages = [{ role: "user", content: question }];
  const guard = creaLoopGuard({ maxIdentiche: 2 });
  let steps = 0;

  for (let step = 0; step < maxSteps; step++) {
    const lastStep = step === maxSteps - 1;
    const reqParams = {
      model,
      max_tokens: maxTokens,
      ...senzaPensiero(model),
      // istruzioni e strumenti sono uguali a ogni passo del giro: con questo segno (copre anche gli strumenti, che vengono
      // prima) dal secondo passo si rileggono dalla cache, a un ventesimo del prezzo. La prima scrittura costa 1,25×.
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      tools: toolDefs,
      ...(lastStep ? { tool_choice: { type: "none" } } : {}),
      messages,
    };

    let response;
    let streamedText = false;
    // Su step > 0 (dopo aver già letto gli strumenti), sull'ultimo passo o senza strumenti,
    // trasmettiamo parola per parola in diretta così testo e voce partono subito!
    const canStreamText = step > 0 || lastStep || toolDefs.length === 0;
    if (typeof client.messages.stream === "function") {
      const stream = client.messages.stream(reqParams);
      for await (const ev of stream) {
        if (canStreamText && ev.type === "content_block_delta" && ev.delta?.type === "text_delta" && ev.delta.text) {
          streamedText = true;
          yield ev.delta.text;
        }
      }
      response = await stream.finalMessage();
    } else {
      response = await client.messages.create(reqParams);
    }

    steps += 1;
    if (usage) {
      usage.steps = steps;
      usage.inputTokens = (usage.inputTokens || 0) + (response.usage?.input_tokens || 0);
      usage.outputTokens = (usage.outputTokens || 0) + (response.usage?.output_tokens || 0);
      usage.cacheReadTokens = (usage.cacheReadTokens || 0) + (response.usage?.cache_read_input_tokens || 0);
      usage.cacheWriteTokens = (usage.cacheWriteTokens || 0) + (response.usage?.cache_creation_input_tokens || 0);
    }

    const content = Array.isArray(response.content) ? response.content : [];
    const calls = content.filter((b) => b.type === "tool_use");
    if (calls.length === 0 || lastStep) {
      if (!streamedText) {
        const text = content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
        yield text || "Il modello non ha restituito una risposta.";
      }
      return;
    }

    messages.push({ role: "assistant", content });
    if (usage) usage.tools = [...(usage.tools || []), ...calls.map((c) => c.name)];
    onEvent?.({ type: "strumenti", nomi: calls.map((c) => c.name) });
    const results = await Promise.all(
      calls.map((c) => {
        const v = guard.controlla(c.name, c.input);
        if (v.bloccato) return Promise.resolve({ content: v.motivo, isError: true });
        return runTool(byName.get(c.name), c.input);
      }),
    );
    onEvent?.({ type: "strumenti_fine", nomi: calls.map((c) => c.name) });
    messages.push({
      role: "user",
      content: calls.map((c, i) => ({ type: "tool_result", tool_use_id: c.id, content: results[i].content, ...(results[i].isError ? { is_error: true } : {}) })),
    });
  }
}
