// Pulisce le vecchie pubblicazioni su Vercel (Jarvis, Profilo2, Profilo3) lasciando intatte le ultime N versioni Production READY.
// Risolve il limite "Functions Storage" (10 GB) senza toccare i siti live né i dati su Supabase.
//   node scripts/pulisci-vercel.mjs           → pulisce tutte e tre, tenendo le ultime 3
//   node scripts/pulisci-vercel.mjs --tieni=5 jarvis → pulisce solo jarvis tenendo le ultime 5
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { scegliDaTogliere } from "../lib/pulisciVercel.js";

const ORG = "team_IL_TUO_TEAM";
const APP = {
  jarvis: "prj_IL_TUO_PROGETTO",
  profilo2: "prj_IL_TUO_PROGETTO",
  profilo3: "prj_IL_TUO_PROGETTO",
};

function leggiTokenVercel() {
  const percorsi = [
    join(homedir(), "Library", "Application Support", "com.vercel.cli", "auth.json"),
    join(homedir(), ".local", "share", "com.vercel.cli", "auth.json"),
  ];
  for (const p of percorsi) {
    if (!existsSync(p)) continue;
    try {
      const t = JSON.parse(readFileSync(p, "utf8"))?.token;
      if (t) return t;
    } catch {}
  }
  return null;
}

async function elencaDeploy(token, projectId) {
  const tutti = [];
  let until = null;
  for (let pagina = 0; pagina < 20; pagina++) {
    const params = new URLSearchParams({ projectId, teamId: ORG, limit: "100" });
    if (until) params.set("until", String(until));
    const res = await fetch(`https://api.vercel.com/v6/deployments?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`lista deploy fallita (${res.status})`);
    const data = await res.json();
    const list = Array.isArray(data.deployments) ? data.deployments : [];
    tutti.push(...list);
    if (!data.pagination?.next || list.length < 100) break;
    until = data.pagination.next;
  }
  return tutti;
}

export async function pulisciProgetti(nomi = Object.keys(APP), { quanti = 3, silenzioso = false } = {}) {
  const token = leggiTokenVercel();
  if (!token) {
    if (!silenzioso) console.error("Token Vercel CLI non trovato sul Mac.");
    return [];
  }
  const risultati = [];
  for (const nome of nomi) {
    const projectId = APP[nome];
    if (!projectId) continue;
    const tutti = await elencaDeploy(token, projectId);
    const { tieni, togli } = scegliDaTogliere(tutti, { quanti });
    let eliminati = 0;
    let falliti = 0;
    // Cancellazione a piccoli gruppi per non sovraccaricare l'API di Vercel
    for (let i = 0; i < togli.length; i += 6) {
      const batch = togli.slice(i, i + 6);
      const esiti = await Promise.all(
        batch.map((d) =>
          fetch(`https://api.vercel.com/v13/deployments/${encodeURIComponent(d.uid)}?teamId=${ORG}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(15000),
          }).then((r) => r.ok || r.status === 404).catch(() => false),
        ),
      );
      for (const ok of esiti) if (ok) eliminati += 1; else falliti += 1;
    }
    risultati.push({ nome, trovati: tutti.length, tenuti: tieni.length, eliminati, falliti });
    if (!silenzioso) console.log(`   ${nome}: trovati ${tutti.length} · tenuti ${tieni.length} · eliminati ${eliminati}${falliti ? ` · falliti ${falliti}` : ""}`);
  }
  return risultati;
}

// Esecuzione diretta da terminale
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const tieniArg = args.find((a) => a.startsWith("--tieni="));
  const quanti = tieniArg ? Math.max(1, Number(tieniArg.split("=")[1]) || 3) : 3;
  const scelte = args.filter((a) => APP[a]);
  const quali = scelte.length ? scelte : Object.keys(APP);
  console.log(`Pulizia vecchie pubblicazioni Vercel (tengo le ultime ${quanti} per app)…`);
  await pulisciProgetti(quali, { quanti });
}
