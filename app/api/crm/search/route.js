import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { readTasksForList } from "@/lib/store";
import { chiediGratis } from "@/lib/iaGratis";
import { looksSensitive } from "@/lib/finanza";
import { MODELLO_HAIKU, senzaPensiero } from "@/lib/modelliClaude";

const DEFAULT_MODEL = MODELLO_HAIKU;
const CRM_SYSTEM =
  "Ricevi una domanda in italiano e un elenco di elementi di un CRM personale. Rispondi SOLO con un oggetto JSON {\"ids\": [...]} con gli identificativi degli elementi pertinenti alla domanda, in ordine di rilevanza. Se nessuno è pertinente, {\"ids\": []}.";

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

  const tasks = await readTasksForList();
  const openTasks = tasks.filter((t) => !t.completedAt);
  const compact = openTasks.map((t) => ({
    id: t.id,
    titolo: t.title,
    fascia: t.fascia,
    persona: t.persona,
    tag: t.tags,
  }));

  if (compact.length === 0) {
    return NextResponse.json({ ids: [] });
  }

  const userPrompt = `Domanda: ${query}\n\nElementi:\n${JSON.stringify(compact)}`;
  const validIds = new Set(compact.map((c) => c.id));
  const sensibile = looksSensitive(query) || compact.some((c) => looksSensitive(c.titolo));

  // Se né la domanda né i titoli toccano soldi o salute, prova prima la catena gratuita (Groq / Nemotron 3 / Gemini).
  if (!sensibile) {
    const gratis = await chiediGratis({ compito: "crm-cerca", system: CRM_SYSTEM, user: userPrompt, maxTokens: 500, timeoutMs: 12000 });
    const parsedG = gratis ? extractJson(gratis) : null;
    const idsG = Array.isArray(parsedG?.ids) ? parsedG.ids.filter((id) => validIds.has(id)) : null;
    if (idsG) return NextResponse.json({ ids: idsG });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ ids: textSearch(openTasks, query) });
  }

  try {
    const client = new Anthropic({ apiKey, timeout: 50_000, maxRetries: 1 });
    const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;

    const response = await client.messages.create({
      model,
      max_tokens: 500,
      ...senzaPensiero(model),
      system: CRM_SYSTEM,
      messages: [
        { role: "user", content: userPrompt },
      ],
    });

    const text = response.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("");

    const parsed = extractJson(text);
    const ids = Array.isArray(parsed?.ids) ? parsed.ids.filter((id) => validIds.has(id)) : null;

    if (!ids) return NextResponse.json({ ids: textSearch(openTasks, query) });
    return NextResponse.json({ ids });
  } catch {
    return NextResponse.json({ ids: textSearch(openTasks, query) });
  }
}
