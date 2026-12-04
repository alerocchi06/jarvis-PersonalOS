import { NextResponse } from "next/server";
import { cronAutorizzato } from "@/lib/cronAuth";
import { runMailUrgenti } from "@/lib/mailUrgentiJob";

export const maxDuration = 60;

// Le mail urgenti, subito (13 nov 2026): la sveglia di Supabase (pg_cron, supabase/migration_064_mail_urgenti.sql) chiama questa rotta ogni
// 15 minuti di giorno; il piano gratuito di Vercel permette un solo lavoro al giorno. Stessa protezione della sveglia delle ricerche: vale il
// suo segreto (RICERCHE_CRON_SECRET) o il CRON_SECRET di sempre. ?prova=1 calcola e restituisce senza salvare né avvisare niente.
// Spegnibile con MAIL_URGENTI=off.
export async function GET(request) { return giro(request); }
export async function POST(request) { return giro(request); }

async function giro(request) {
  const segreti = [process.env.RICERCHE_CRON_SECRET, process.env.CRON_SECRET].filter(Boolean);
  if (segreti.length === 0) return NextResponse.json({ error: "nessun segreto configurato" }, { status: 500 });
  if (!cronAutorizzato(request, ["RICERCHE_CRON_SECRET", "CRON_SECRET"])) return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  if (process.env.MAIL_URGENTI === "off") return NextResponse.json({ ok: true, skipped: "mail urgenti spente" });
  try {
    const { status, body } = await runMailUrgenti({ prova: new URL(request.url).searchParams.get("prova") === "1" });
    return NextResponse.json(body, { status });
  } catch (error) {
    console.error("cron mail-urgenti fallito:", error);
    return NextResponse.json({ error: "giro non riuscito" }, { status: 500 });
  }
}
