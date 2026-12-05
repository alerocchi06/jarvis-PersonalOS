import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { readTasks } from "@/lib/store";
import { MODELLO_SONNET, senzaPensiero } from "@/lib/modelliClaude";

const DEFAULT_MODEL = MODELLO_SONNET;

function extractJson(raw) {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
}

// Ripiego testuale semplice: la ricerca non si rompe mai, al massimo
// diventa meno intelligente (Parte 5.4).
function textSearch(tasks, query) {
  const q = query.toLowerCase();
  return tasks
    .filter(
      (t) =>
        t.title?.toLowerCase().includes(q) ||
        t.persona?.toLowerCase().includes(q) ||
        (t.tags || []).some((tag) => tag.toLowerCase().includes(q))
    )
    .map((t) => t.id);
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const query = typeof body?.query === "string" ? body.query.trim() : "";
  if (!query) return NextResponse.json({ ids: [] });

  const tasks = await readTasks();
  const openTasks = tasks.filter((t) => !t.completedAt);
  const compact = openTasks.map((t) => ({
    id: t.id,
    titolo: t.title,
    fascia: t.fascia,
    persona: t.persona,
    tag: t.tags,
  }));

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || compact.length === 0) {
    return NextResponse.json({ ids: textSearch(openTasks, query) });
  }

  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;

    const response = await client.messages.create({
      model,
      max_tokens: 500,
      ...senzaPensiero(model),
      system:
        "Ricevi una domanda in italiano e un elenco di elementi di un CRM personale. Rispondi SOLO con un oggetto JSON {\"ids\": [...]} con gli identificativi degli elementi pertinenti alla domanda, in ordine di rilevanza. Se nessuno è pertinente, {\"ids\": []}.",
      messages: [
        { role: "user", content: `Domanda: ${query}\n\nElementi:\n${JSON.stringify(compact)}` },
      ],
    });

    const text = response.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("");

    const parsed = extractJson(text);
    const validIds = new Set(compact.map((c) => c.id));
    const ids = Array.isArray(parsed?.ids) ? parsed.ids.filter((id) => validIds.has(id)) : null;

    if (!ids) return NextResponse.json({ ids: textSearch(openTasks, query) });
    return NextResponse.json({ ids });
  } catch {
    return NextResponse.json({ ids: textSearch(openTasks, query) });
  }
}
