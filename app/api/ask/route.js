import { NextResponse } from "next/server";
import { streamAgentAnswer } from "@/lib/agent";
import { AGENTS } from "@/lib/agents";
import { sanitizeHistory, historyContext, chooseAgent } from "@/lib/conversation";

// Un agente può fare fino a 5 giri di strumenti e una ricerca web: più largo del solito.
export const maxDuration = 60;

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (!question) return NextResponse.json({ error: "domanda mancante" }, { status: 400 });

  // Stesso scudo privacy di Modalità Jarvis: la cronologia dal browser è ripulita
  // e gli agenti gratuiti non vedono mai scambi privati (soldi, salute, posta, Claude).
  const history = sanitizeHistory(body?.history);
  const voce = body?.voce === true;
  const agentId = chooseAgent({ text: question, isQuestion: true, history });
  const agent = AGENTS[agentId];
  const context = historyContext(agent, history);

  const encoder = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream({
    async start(controller) {
      const write = (t) => { if (closed) return; try { controller.enqueue(encoder.encode(t)); } catch { closed = true; } };
      request.signal.addEventListener("abort", () => { closed = true; });
      try {
        for await (const chunk of streamAgentAnswer(question, { agentId: agent.id, context, voce })) {
          if (closed) break;
          write(chunk);
        }
      } catch (error) {
        console.error("ask fallita:", error);
        write("Non sono riuscito a rispondere — riprova tra poco.");
      }
      try { controller.close(); } catch {}
    },
    cancel() { closed = true; },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Agente": encodeURIComponent(`${agent.icona} ${agent.nome}`),
      "X-Agente-Id": agent.id,
      // Senza questo un proxy davanti all'app accumula la risposta e la
      // consegna tutta insieme alla fine, che è esattamente ciò che lo
      // streaming serve a evitare.
      "X-Accel-Buffering": "no",
    },
  });
}
