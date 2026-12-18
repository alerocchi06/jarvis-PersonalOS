import { constants, lstatSync, mkdirSync, openSync, closeSync, readFileSync, readdirSync, writeFileSync, linkSync, unlinkSync, fstatSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { eNomeFileSensibile, pulisciTestoDocumento, normalizzaTesto } from "../lib/macDocsSicuri.js";

const sezioni = ["Preferenze", "Ricordi", "Task", "Eventi"];
export function archivio(root = join(homedir(), "Jarvis-Memoria")) {
  function cartella(path) {
    try { mkdirSync(path, { mode: 0o700 }); } catch (e) { if (e.code !== "EEXIST") throw e; }
    if (!lstatSync(path).isDirectory()) throw Error("Cartella non valida");
    return path;
  }
  function dir(tipo) {
    if (!sezioni.includes(tipo)) throw Error("Scegli Preferenze o Ricordi");
    return cartella(join(cartella(root), tipo));
  }
  function crea(tipo, titolo, testo) {
    if (!/^[\p{L}\p{N}][\p{L}\p{N} _’-]{0,79}$/u.test(titolo) || !testo.trim()) throw Error("Titolo o testo non valido");
    const base = dir(tipo);
    const tmp = join(base, "." + randomUUID());
    writeFileSync(tmp, "---\ntipo: "+tipo+"\n---\n\n"+testo.trim()+"\n", { flag:"wx", mode:0o600 });
    try { linkSync(tmp, join(base, titolo+".md")); } finally { unlinkSync(tmp); }
  }
  function cerca(q) {
    const parole = normalizzaTesto(q).split(/\s+/).filter(Boolean);
    if (!parole.length) return [];
    const risultati = [];
    for (const tipo of sezioni) {
      const base = dir(tipo);
      for (const f of readdirSync(base,{withFileTypes:true})) {
        if (!f.isFile() || !f.name.endsWith(".md") || f.name.startsWith(".") || eNomeFileSensibile(f.name)) continue;
        const fd = openSync(join(base,f.name),constants.O_RDONLY | constants.O_NOFOLLOW);
        try {
          const s = fstatSync(fd);
          if (!s.isFile() || s.nlink !== 1 || s.size > 65536) continue;
          const testo = pulisciTestoDocumento(readFileSync(fd,"utf8").replace(/^---\r?\n[\s\S]*?\n---\r?\n/,""),65536);
          const indice = normalizzaTesto(f.name+" "+testo);
          if (parole.every(p=>indice.includes(p))) risultati.push({fonte:tipo+"/"+f.name,testo});
        } finally { closeSync(fd); }
      }
    }
    return risultati;
  }
  return { crea, cerca, prepara:()=>sezioni.forEach(dir) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const m = archivio();
  const [azione,...args] = process.argv.slice(2);
  if (azione === "prepara") m.prepara();
  else if (azione === "cerca") console.log(JSON.stringify(m.cerca(args.join(" ")),null,2));
  else if (azione === "salva") m.crea(args[0],args[1],readFileSync(0,"utf8"));
  else throw Error("Usa prepara, cerca oppure salva con sezione, titolo e testo da ingresso standard");
}
