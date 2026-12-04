// Le migrazioni del database (dic 2026). Ogni app ha il suo database Supabase e una migrazione nuova va lanciata a mano su
// ciascuno, nel SQL Editor (qui non c'è una chiave di amministrazione per farlo da soli). Questo script mostra il testo da
// incollare e dove: npm run migrazione -- 070   (il numero, o una parte del nome del file in supabase/)
import { readdirSync, readFileSync } from "node:fs";

const cerca = process.argv[2];
if (!cerca) { console.error("Quale migrazione? Es.: npm run migrazione -- 070"); process.exit(1); }
const file = readdirSync(new URL("../supabase/", import.meta.url)).filter((f) => f.endsWith(".sql") && f.includes(cerca));
if (file.length !== 1) { console.error(file.length ? `Più file corrispondono: ${file.join(", ")}` : `Nessuna migrazione con "${cerca}"`); process.exit(1); }
const testo = readFileSync(new URL(`../supabase/${file[0]}`, import.meta.url), "utf8");
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }));
const ref = (env.NEXT_PUBLIC_SUPABASE_URL || "").match(/https:\/\/([a-z0-9]+)\./)?.[1];

console.log(`\n${file[0]}\n${"─".repeat(file[0].length)}\n${testo.trim()}\n`);
console.log("Dove lanciarla (SQL Editor → incolla → Run):");
console.log(`  • Jarvis: ${ref ? `https://supabase.com/dashboard/project/${ref}/sql/new` : "il progetto Supabase di Jarvis"}`);
console.log("  • Profilo2 e Profilo3: solo se il commento in cima al file dice che serve anche a loro (dal pannello di Supabase, il loro progetto).");
