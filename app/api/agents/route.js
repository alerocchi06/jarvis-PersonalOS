import { NextResponse } from "next/server";
import { AGENT_LIST, freeLlmConfig } from "@/lib/agents";
import { summarizeAgents } from "@/lib/agentStats";
import { readAgentRuns } from "@/lib/store";

// Per la schermata Agenti: chi sono, dove girano, cosa hanno fatto negli
// ultimi 30 giorni e le ultime risposte. Una lettura sola quando si apre la
// schermata, mai un giro periodico.
export async function GET() {
  let runs = [];
  let missing = false;
  try {
    ({ runs, missing } = await readAgentRuns(300));
  } catch (error) {
    console.error("agents: registro non leggibile:", error);
    return NextResponse.json({ error: "registro non leggibile" }, { status: 500 });
  }
  const agents = summarizeAgents(AGENT_LIST, runs, { sinceMs: 30 * 86400000 });
  const free = freeLlmConfig(process.env);
  return NextResponse.json({
    // `missing`: la tabella agent_runs non esiste ancora (migrazione 057).
    missing,
    freeProvider: free ? free.provider : null,
    agents,
    recent: runs.slice(0, 25),
  });
}

export const dynamic = "force-dynamic";
