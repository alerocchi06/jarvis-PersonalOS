// Lettore opt-in delle Note di Apple sul Mac (sola lettura, solo cartelle sicure scelte, default: "Jarvis" e "Università").
// Non apre mai l'app Note se non è già in esecuzione e non tocca mai le altre cartelle personali.
// Ogni nota passa comunque dal filtro privacy (lib/macDocsSicuri.js + lib/scudoTesto.js).
import { execFile } from "node:child_process";
import { eNomeFileSensibile, pulisciTestoDocumento } from "../lib/macDocsSicuri.js";

const DEFAULT_FOLDERS = ["Jarvis", "Università", "Universita"];
const CACHE_TTL_MS = 2 * 60 * 1000;
let cache = { at: 0, key: "", notes: [] };

const JXA_NOTES = `
function run(argv) {
  try {
    var wanted = {};
    for (var i = 0; i < argv.length; i++) wanted[String(argv[i] || "").toLowerCase()] = true;
    var sys = Application("System Events");
    var procs = sys.applicationProcesses.whose({ name: "Notes" });
    if (!procs || procs.length === 0) return "[]";
    var Notes = Application("Notes");
    var out = [];
    var folders = Notes.folders();
    for (var f = 0; f < folders.length; f++) {
      var fname = "";
      try { fname = String(folders[f].name() || ""); } catch (e) { continue; }
      if (!wanted[fname.toLowerCase()]) continue;
      var list = [];
      try { list = folders[f].notes(); } catch (e) { continue; }
      for (var j = 0; j < Math.min(list.length, 30); j++) {
        try {
          var n = list[j];
          if (n.passwordProtected && n.passwordProtected()) continue;
          var title = String(n.name() || "").trim();
          var body = String(n.plaintext() || "").trim();
          var mod = 0;
          try { mod = n.modificationDate().getTime(); } catch (e) {}
          if (title && body) out.push({ nome: title, cartella: "Note Apple/" + fname, testo: body.slice(0, 8000), mtime: mod });
        } catch (e) {}
      }
    }
    return JSON.stringify(out);
  } catch (e) {
    return "[]";
  }
}
`;

export function elencaNoteApple(cartelle = null) {
  const dirs = Array.isArray(cartelle) && cartelle.length ? cartelle.map((x) => String(x || "").trim()).filter(Boolean) : DEFAULT_FOLDERS;
  const key = dirs.join("|").toLowerCase();
  if (Date.now() - cache.at < CACHE_TTL_MS && cache.key === key) {
    return Promise.resolve(cache.notes);
  }
  return new Promise((resolve) => {
    execFile("/usr/bin/osascript", ["-l", "JavaScript", "-e", JXA_NOTES, "--", ...dirs], { timeout: 6000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err) {
        cache = { at: Date.now(), key, notes: [] };
        return resolve([]);
      }
      try {
        const raw = JSON.parse(String(stdout || "[]").trim() || "[]");
        const pulite = (Array.isArray(raw) ? raw : [])
          .filter((n) => n?.nome && !eNomeFileSensibile(`${n.cartella} ${n.nome}`))
          .map((n) => ({
            nome: String(n.nome).slice(0, 90),
            cartella: String(n.cartella || "Note Apple").slice(0, 50),
            rel: `${n.cartella}/${n.nome}`,
            source: "apple-notes",
            testo: pulisciTestoDocumento(n.testo, 8000),
            mtime: Number(n.mtime) || 0,
          }))
          .filter((n) => n.testo);
        cache = { at: Date.now(), key, notes: pulite };
        resolve(pulite);
      } catch {
        cache = { at: Date.now(), key, notes: [] };
        resolve([]);
      }
    });
  });
}
