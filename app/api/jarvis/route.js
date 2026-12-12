import { NextResponse } from "next/server";
import { streamAgentAnswer } from "@/lib/agent";
import { AGENTS, freeLlmConfig } from "@/lib/agents";
import { squadraPer } from "@/lib/squadra";
import { lavoraInSquadra, sintesi } from "@/lib/squadraRun";
import { isQuestion } from "@/lib/question";
import { sanitizeHistory, historyContext, chooseAgent } from "@/lib/conversation";
import { signAction } from "@/lib/actionToken";
import { readTasksForList } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// La Modalità Jarvis (components/JarvisMode.js): come /api/ask, ma racconta
// tutto mentre succede — righe JSON una per riga: quale agente ha preso la
// domanda, quali strumenti sta leggendo, il testo man mano, e le eventuali
// PROPOSTE d'azione (con il gettone firmato che serve a confermarle).
// Una domanda va all'agente scelto per parole; una richiesta in forma di
// ordine va all'Esecutore, che non fa niente da solo: propone.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, 1000) : "";
  if (!text) return NextResponse.json({ error: "testo mancante" }, { status: 400 });

  // Gli ultimi scambi (dal browser, ripuliti) e l'eventuale agente scelto toccando una
  // stanza. Quale agente risponde e cosa può vedere della conversazione lo decide
  // lib/conversation.js, con la privacy sopra a tutto.
  const history = sanitizeHistory(body?.history);
  const voce = body?.voce === true;
  const agentId = chooseAgent({ text, isQuestion: isQuestion(text), history, forced: typeof body?.agente === "string" ? body.agente : null });
  const context = historyContext(AGENTS[agentId], history);
  const ctx = { proposals: [] };
  // Una domanda che attraversa più mondi (e senza soldi) la prende una squadra di agenti gratuiti.
  const team = !body?.agente && isQuestion(text) && freeLlmConfig(process.env) ? squadraPer(text) : null;
  const enc = new TextEncoder();

  let closed = false;
  const stream = new ReadableStream({
    async start(controller) {
      // Se chi guarda chiude (tasto X, Esc, rete persa) non si scrive più e il
      // giro dell'agente si ferma: niente chiamate a pagamento per una risposta
      // che nessuno leggerà.
      const send = (obj) => {
        if (closed) return;
        try { controller.enqueue(enc.encode(`${JSON.stringify(obj)}\n`)); } catch { closed = true; }
      };
      request.signal.addEventListener("abort", () => { closed = true; });
      try {
        if (team) {
          const contributi = await lavoraInSquadra({ text, ids: team, history, onEvent: send, ctx });
          if (!closed) {
            // la sintesi la scrive la sala di controllo: si accende e le consegne arrivano lì
            send({ type: "agente", id: "generale", nome: "Squadra di Jarvis", icona: "🧩", gratis: true });
            send({ type: "provider", provider: "groq" });
            if (contributi.length === 0) send({ type: "testo", testo: "Gli agenti non sono riusciti a rispondere: riprova tra poco." });
            else for await (const chunk of sintesi({ text, contributi, voce })) { if (closed) break; send({ type: "testo", testo: chunk }); }
          }
        } else {
          for await (const chunk of streamAgentAnswer(text, { agentId, onEvent: send, ctx, context, voce })) {
            if (closed) break;
            send({ type: "testo", testo: chunk });
          }
        }
        for (const p of ctx.proposals) {
          if (closed) break;
          let proposal = p;
          if (p.kind === "completa_task") {
            // Il titolo sul pulsante è quello VERO del task, non quello scritto
            // dal modello: un testo ingannevole non può far completare un altro task.
            const real = (await readTasksForList()).find((t) => t.id === p.args.id && !t.completedAt);
            if (!real) continue;
            proposal = { ...p, testo: `Completa il task: ${real.title}` };
          }
          send({ type: "azione", kind: proposal.kind, testo: proposal.testo, token: await signAction(process.env.AUTH_SECRET, proposal) });
        }
      } catch (error) {
        console.error("modalità Jarvis fallita:", error);
        send({ type: "errore" });
      }
      send({ type: "fine" });
      try { controller.close(); } catch {}
    },
    cancel() { closed = true; },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
