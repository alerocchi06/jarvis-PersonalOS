// Lettore locale del "Secondo Cervello" sul Mac: scansiona le cartelle sicure scelte (default ~/Jarvis-Documenti),
// blocca automaticamente documenti sensibili (banca/salute/identità) ed estrae testo pulito da PDF (Apple PDFKit),
// Word/RTF/ODT (textutil), PowerPoint (.pptx) e testo/Markdown. Nessun pacchetto esterno.
import { execFile } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, relative } from "node:path";
import { cercaFilePertinenti, eFileGuida, eNomeFileSensibile, estensioneSupportata, pulisciTestoDocumento } from "../lib/macDocsSicuri.js";

const MAX_FILES = 120;
const MAX_DEPTH = 4;
const MAX_SIZE_BYTES = 25 * 1024 * 1024;
const textCache = new Map(); // path -> { mtime, text }

const JXA_PDF = `
ObjC.import("Foundation");
ObjC.import("PDFKit");
function run(argv) {
  if (!argv || !argv.length) return "";
  var url = $.NSURL.fileURLWithPath(argv[0]);
  var doc = $.PDFDocument.alloc.initWithURL(url);
  if (!doc || doc.isNil()) return "";
  var n = Math.min(doc.pageCount, 80);
  var out = "";
  for (var i = 0; i < n; i++) {
    var page = doc.pageAtIndex(i);
    if (!page || page.isNil()) continue;
    var s = page.string;
    if (!s || s.isNil()) continue;
    out += "--- Pagina " + (i + 1) + " ---\\n" + ObjC.unwrap(s) + "\\n";
    if (out.length > 16000) break;
  }
  return out;
}
`;

const PY_PPTX = `
import sys, zipfile, xml.etree.ElementTree as ET, re
path = sys.argv[1]
out = []
with zipfile.ZipFile(path) as z:
  slides = sorted([n for n in z.namelist() if re.match(r'^ppt/slides/slide\\d+\\.xml$', n)], key=lambda s: int(re.findall(r'\\d+', s)[-1]))
  for idx, s in enumerate(slides[:80], 1):
    root = ET.fromstring(z.read(s))
    texts = [el.text.strip() for el in root.iter() if el.tag.endswith('}t') and el.text and el.text.strip()]
    if texts:
      out.append(f"--- Slide {idx} ---\\n" + " ".join(texts))
    if sum(len(x) for x in out) > 16000:
      break
print("\\n\\n".join(out))
`;

function runTool(file, args, timeout = 20000) {
  return new Promise((resolve) => {
    execFile(file, args, { timeout, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
      if (err) resolve("");
      else resolve(String(stdout || ""));
    });
  });
}

export function cartelleDocumenti(cfgDirs = null) {
  const raw = Array.isArray(cfgDirs) && cfgDirs.length ? cfgDirs : [join(homedir(), "Jarvis-Documenti")];
  return raw
    .map((d) => String(d || "").trim().replace(/^~(?=\/|$)/, homedir()))
    .filter((d) => d && existsSync(d));
}

export function elencaDocumenti(cfgDirs = null) {
  const roots = cartelleDocumenti(cfgDirs);
  const out = [];
  function walk(root, dir, depth) {
    if (depth > MAX_DEPTH || out.length >= MAX_FILES) return;
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const ent of entries) {
      if (out.length >= MAX_FILES) break;
      if (ent.name.startsWith(".")) continue;
      const full = join(dir, ent.name);
      const rel = relative(root, full);
      if (eNomeFileSensibile(rel)) continue;
      if (ent.isDirectory()) {
        walk(root, full, depth + 1);
      } else if (ent.isFile() && estensioneSupportata(ent.name) && !eFileGuida(ent.name)) {
        try {
          const st = statSync(full);
          if (st.size <= 0 || st.size > MAX_SIZE_BYTES) continue;
          const parts = rel.split("/");
          const cartella = parts.length > 1 ? parts.slice(0, -1).join("/") : "Generale";
          out.push({ nome: ent.name, cartella, rel, path: full, size: st.size, mtime: Math.floor(st.mtimeMs) });
        } catch {}
      }
    }
  }
  for (const r of roots) walk(r, r, 0);
  out.sort((a, b) => b.mtime - a.mtime);
  return out;
}

export async function leggiTestoFile(doc) {
  if (!doc?.path || !existsSync(doc.path)) return "";
  const hit = textCache.get(doc.path);
  if (hit && hit.mtime === doc.mtime) return hit.text;
  const ext = extname(doc.path).toLowerCase();
  let raw = "";
  if (ext === ".txt" || ext === ".md" || ext === ".csv") {
    try { raw = readFileSync(doc.path, "utf8"); } catch {}
  } else if (ext === ".pdf") {
    raw = await runTool("/usr/bin/osascript", ["-l", "JavaScript", "-e", JXA_PDF, doc.path], 15000);
  } else if (ext === ".docx" || ext === ".doc" || ext === ".rtf" || ext === ".odt") {
    raw = await runTool("/usr/bin/textutil", ["-convert", "txt", "-stdout", doc.path], 15000);
  } else if (ext === ".pptx") {
    raw = await runTool("/opt/homebrew/bin/python3", ["-c", PY_PPTX, doc.path], 15000);
    if (!raw) raw = await runTool("/usr/bin/python3", ["-c", PY_PPTX, doc.path], 15000);
  }
  const pulito = pulisciTestoDocumento(raw, 10000);
  textCache.set(doc.path, { mtime: doc.mtime, text: pulito });
  return pulito;
}

export async function preparaContestoDocumenti(richiesta, cfgDirs = null) {
  const docs = elencaDocumenti(cfgDirs);
  if (!docs.length) return { testo: "", nomi: [] };
  const trovati = cercaFilePertinenti(richiesta, docs, 2);
  if (!trovati.length) return { testo: "", nomi: [] };
  const blocchi = [];
  const nomi = [];
  for (const d of trovati) {
    const contenuto = await leggiTestoFile(d);
    if (!contenuto) continue;
    nomi.push(`${d.cartella}/${d.nome}`);
    blocchi.push(`=== Documento dal Mac: ${d.cartella}/${d.nome} ===\n${contenuto}`);
  }
  return { testo: blocchi.join("\n\n"), nomi };
}
