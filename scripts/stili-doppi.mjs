// Trova gli stili in conflitto (dic 2026, step "riordinare gli stili"): lo stesso selettore che riceve la stessa proprietà con
// valori DIVERSI in file CSS diversi. Non tutti sono errori (i file "ritocco" correggono apposta quelli vecchi), ma è da qui che
// nascono i pannelli che non si chiudono (Ultime spese: display:flex in look-soldi.css batteva [hidden] in 05-dieta…).
//   npm run stili-doppi            → il riepilogo, file per file
//   npm run stili-doppi -- display → solo una proprietà
import { readFileSync, readdirSync } from "node:fs";

const solo = process.argv[2] || null;
const cartelle = ["app", "app/css"];
const file = cartelle.flatMap((c) => readdirSync(new URL(`../${c}/`, import.meta.url)).filter((f) => f.endsWith(".css")).map((f) => `${c}/${f}`));

const regole = new Map();   // "selettore|proprietà|contesto" → [{ file, valore }]
for (const f of file) {
  let css = readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  // le regole dentro @media restano separate: stesso selettore in un @media diverso non è un conflitto
  const blocchi = [];
  const reMedia = /@media([^{]+)\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g;
  css = css.replace(reMedia, (_, cond, dentro) => { blocchi.push({ cond: cond.trim(), css: dentro }); return ""; });
  blocchi.push({ cond: "", css });
  for (const { cond, css: parte } of blocchi) {
    for (const [, sel, corpo] of parte.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
      for (const s of sel.split(",").map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean)) {
        for (const dich of corpo.split(";")) {
          const i = dich.indexOf(":");
          if (i < 0) continue;
          const prop = dich.slice(0, i).trim();
          const valore = dich.slice(i + 1).trim();
          if (!prop || !valore || (solo && prop !== solo)) continue;
          const k = `${s}|${prop}|${cond}`;
          if (!regole.has(k)) regole.set(k, []);
          regole.get(k).push({ file: f, valore });
        }
      }
    }
  }
}

const conflitti = [...regole].filter(([, v]) => new Set(v.map((x) => x.file)).size > 1 && new Set(v.map((x) => x.valore)).size > 1);
const perFile = new Map();
for (const [k, v] of conflitti) for (const x of v) perFile.set(x.file, (perFile.get(x.file) || 0) + 1);
console.log(`${file.length} file CSS · ${conflitti.length} conflitti (stesso selettore e proprietà, valori diversi in file diversi)\n`);
for (const [f, n] of [...perFile].sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(4)}  ${f}`);
const disp = conflitti.filter(([k]) => k.split("|")[1] === "display");
console.log(`\nSu "display" (i più pericolosi: possono far apparire o sparire un pannello): ${disp.length}`);
for (const [k, v] of disp.slice(0, 40)) console.log(`  ${k.split("|")[0]}${k.split("|")[2] ? `  @media ${k.split("|")[2]}` : ""}\n      ${v.map((x) => `${x.file.replace(/^app\//, "")}: ${x.valore}`).join("  →  ")}`);
