import { NextRequest, NextResponse } from "next/server";
import { GET as profilo } from "../profile/route";
import { GET as task } from "../tasks/route";
import { GET as abitudini } from "../habits/route";
import { GET as storicoAbitudini } from "../habits/history/route";
import { GET as riepilogoOggi } from "../today-summary/route";
import { GET as striscia } from "../streak/route";
import { GET as nutrizione } from "../nutrition/route";
import { inUnGiro, domandeDelGiro } from "@/lib/storeParts/db";
import { LETTURE_INSIEME } from "@/lib/lettureInsieme";

export const dynamic = "force-dynamic";

// Più letture in UNA richiesta (Fase 3, intervento 1). All'apertura la Home chiedeva otto letture separate: il telefono le
// manda al massimo tre alla volta (lib/fetchCache.js, perché il server pubblicato le serviva quasi in fila), quindi i dati
// arrivavano a ondate e l'ultima solo dopo ~1 s. Qui il server le fa tutte insieme e risponde una volta sola.
//
// Ogni lettura è la STESSA funzione della sua rotta (stesso codice, stessi controlli): niente logica copiata. Solo letture veloci
// del nostro database: quelle che aspettano un servizio esterno (calendario, sport, F1, mercati) restano richieste a parte, così
// un sito esterno lento non fa aspettare tutto il resto. Il permesso lo controlla già proxy.js, come per ogni altra rotta /api.
// Quali letture vanno nel pacchetto lo dice lib/lettureInsieme.js (uguale per telefono e server): qui ognuna ha la sua funzione.
//
// GET /api/insieme?u=/api/tasks&u=/api/habits → { risultati: { "/api/tasks": { ok: true, data }, "/api/habits": { ok: false, status } } }
const FUNZIONI = {
  "/api/profile?light=1": profilo,
  "/api/profile": profilo,
  "/api/tasks": task,
  "/api/habits": abitudini,
  "/api/habits/history": storicoAbitudini,
  "/api/today-summary": riepilogoOggi,
  "/api/streak": striscia,
  "/api/nutrition": nutrizione,
};
const LETTURE = Object.fromEntries(LETTURE_INSIEME.map((u) => [u, FUNZIONI[u]]).filter(([, f]) => f));

export function GET(request) {
  // tutto il pacchetto è un "giro": le letture uguali (il profilo, il log di oggi) si fanno una volta sola
  return inUnGiro(() => leggiTutto(request));
}

async function leggiTutto(request) {
  const chieste = [...new Set(request.nextUrl.searchParams.getAll("u"))].filter((u) => Object.hasOwn(LETTURE, u));
  if (!chieste.length) return NextResponse.json({ error: "nessuna lettura valida" }, { status: 400 });
  const risultati = {};
  const tempi = [];   // quanto ha impiegato ogni lettura: si vede negli strumenti del browser (Rete → Tempi), intestazione Server-Timing
  await Promise.all(chieste.map(async (u) => {
    const t0 = performance.now();
    try {
      const res = await LETTURE[u](new NextRequest(new URL(u, request.nextUrl.origin), { headers: request.headers }));
      risultati[u] = res.ok ? { ok: true, data: await res.json() } : { ok: false, status: res.status };
    } catch (error) {
      console.error(`insieme: lettura ${u} fallita:`, error);
      risultati[u] = { ok: false, status: 500 };
    }
    tempi.push(`${u.replace(/^\/api\//, "").replace(/[^a-z0-9]+/gi, "-")};dur=${Math.round(performance.now() - t0)}`);
  }));
  tempi.push(`domande;desc="${domandeDelGiro()} domande al database"`);
  return NextResponse.json({ risultati }, { headers: { "Cache-Control": "no-store", "Server-Timing": tempi.join(", ") } });
}
