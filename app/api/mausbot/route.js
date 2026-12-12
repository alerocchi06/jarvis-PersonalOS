import { NextResponse } from "next/server";
import { enqueueMacCommand, readMacCommandById, readProfile, readRecentMausbotJobs } from "@/lib/store";
import { codificaRichiestaBot, decodificaRichiestaBot, eDatoPrivatoPerBotMac, statoMacLive } from "@/lib/mausbotPonte";

export const dynamic = "force-dynamic";

// Protetta dal login (proxy.js): usata dalla Casa Pixel e dalla Modalità Jarvis per vedere lo stato dei bot del Mac
// e mandare/controllare una richiesta.
export async function GET(request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (id) {
      const job = await readMacCommandById(id);
      if (!job || job.comando !== "mausbot") return NextResponse.json({ error: "non trovato" }, { status: 404 });
      const req = decodificaRichiestaBot(job.argomento);
      return NextResponse.json({
        id: job.id,
        bot: req?.bot || null,
        stato: job.stato,
        esito: job.esito || null,
        createdAt: job.created_at,
        doneAt: job.done_at || null,
      });
    }
    const [profilo, jobs] = await Promise.all([readProfile(), readRecentMausbotJobs(8)]);
    const live = statoMacLive(profilo.university?.mausbotStato || null);
    const recenti = jobs.map((j) => {
      const req = decodificaRichiestaBot(j.argomento);
      return {
        id: j.id,
        bot: req?.bot || "Bot",
        testo: req?.testo || "",
        stato: j.stato,
        esito: j.esito || null,
        createdAt: j.created_at,
        doneAt: j.done_at || null,
      };
    });
    return NextResponse.json({ ...live, recenti });
  } catch (error) {
    console.error("GET /api/mausbot fallita:", error);
    return NextResponse.json({ error: "errore interno" }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const bot = typeof body?.bot === "string" ? body.bot.trim().slice(0, 40) : "";
  const testo = typeof body?.testo === "string" ? body.testo.trim().slice(0, 1500) : "";
  if (!bot || !testo) return NextResponse.json({ error: "servono il nome del bot e la richiesta" }, { status: 400 });
  if (eDatoPrivatoPerBotMac(testo)) {
    return NextResponse.json({ error: "Per privacy soldi e salute restano dentro Jarvis e non vanno ai bot del Mac." }, { status: 400 });
  }
  try {
    const profilo = await readProfile();
    const live = statoMacLive(profilo.university?.mausbotStato || null);
    const id = await enqueueMacCommand({
      comando: "mausbot",
      argomento: codificaRichiestaBot({ bot, testo, fonte: "jarvis" }),
    });
    return NextResponse.json({ ok: true, id, bot, macAcceso: live.macAcceso });
  } catch (error) {
    console.error("POST /api/mausbot fallita:", error);
    return NextResponse.json({ error: "non sono riuscito a inviare la richiesta" }, { status: 500 });
  }
}
