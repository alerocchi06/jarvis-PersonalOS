import { NextResponse } from "next/server";
import { readMemory, updateState } from "@/lib/store";

export async function GET() {
  try {

    // 150 note bastano alla schermata (che le mostra tutte e le filtra in
    // locale): il tetto a 500 faceva crescere questa risposta per sempre.
    const memory = await readMemory(150);
    return NextResponse.json(memory);

  } catch (error) {
    console.error("GET /api/memoria fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}

// Salva una nota in memoria direttamente, senza passare dal modello (la data e il testo sono già certi): usato dalla posta
// dei documenti e da chi vuole aggiungere una nota a mano. Stesso formato delle note catturate.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, 500) : "";
  if (text.length < 3) return NextResponse.json({ error: "serve il testo della nota" }, { status: 400 });
  const note = { id: crypto.randomUUID(), text, source: "memoria", createdAt: new Date().toISOString() };
  try {
    await updateState((state) => ({ ...state, memory: [...state.memory, note] }));
    return NextResponse.json({ note });
  } catch (error) {
    console.error("POST /api/memoria fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
