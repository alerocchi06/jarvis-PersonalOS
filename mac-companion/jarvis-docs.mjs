// Lettore locale del "Secondo Cervello" sul Mac:
// • scansiona le cartelle sicure scelte (default ~/Jarvis-Documenti) + cartelle opt-in delle Note di Apple (Jarvis/Università);
// • blocca automaticamente documenti sensibili (banca/salute/identità) e ripulisce segreti e prompt injection;
// • estrae testo da PDF (Apple PDFKit via JXA), Word/RTF/ODT (textutil), PowerPoint (.pptx), Excel (.xlsx) e testo/Markdown;
// • cerca SIA per nome del file SIA dentro il contenuto di tutti i documenti (paragrafi pertinenti!).
import { chiaveCorso } from "./memoriaEsami.mjs";
import { execFile } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, relative } from "node:path";
import {
  cercaFilePertinenti,
  cercaPassaggiPertinenti,
  eFileGuida,
  eNomeFileSensibile,
  estensioneSupportata,
  pulisciTestoDocumento,
  spezzaInParagrafi,
} from "../lib/macDocsSicuri.js";
import { elencaNoteApple } from "./jarvis-apple-notes.mjs";

const MAX_FILES = 120;
const MAX_DEPTH = 4;
const MAX_SIZE_BYTES = 25 * 1024 * 1024;
const MAX_CACHE_ENTRIES = 80;
const FULLTEXT_BUDGET_MS = 25_000;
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
    if (out.length > 24000) break;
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
    if sum(len(x) for x in out) > 24000:
      break
print("\\n\\n".join(out))
`;

const PY_XLSX = `
import sys, zipfile, xml.etree.ElementTree as ET, re
from datetime import datetime, timedelta

MAX_SHEETS = 12
MAX_ROWS = 120
MAX_CHARS = 24000

def col_to_idx(col_str):
  idx = 0
  for ch in col_str:
    idx = idx * 26 + (ord(ch.upper()) - ord('A') + 1)
  return idx - 1

def idx_to_col(idx):
  s = ''
  n = idx + 1
  while n > 0:
    n, rem = divmod(n - 1, 26)
    s = chr(ord('A') + rem) + s
  return s

def is_date_format(fmt_id, custom_fmts):
  if fmt_id in (14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47):
    return True
  code = custom_fmts.get(fmt_id, '')
  if not code:
    return False
  cleaned = re.sub(r'"[^"]*"|\\[[^\\]]*\\]', '', code).lower()
  return any(tok in cleaned for tok in ('yy', 'dd', 'mmm', 'hh'))

def excel_serial_to_date(val_str):
  try:
    num = float(val_str)
  except Exception:
    return val_str
  if num < 1 or num > 2958465:
    return val_str
  base = datetime(1899, 12, 30)
  dt = base + timedelta(days=num)
  if abs(num - int(num)) > 1e-6:
    return dt.strftime('%Y-%m-%d %H:%M')
  return dt.strftime('%Y-%m-%d')

path = sys.argv[1]
out = []
total = 0
truncated_chars = False

with zipfile.ZipFile(path) as z:
  names = set(z.namelist())
  shared = []
  if 'xl/sharedStrings.xml' in names:
    root = ET.fromstring(z.read('xl/sharedStrings.xml'))
    for si in root.iter():
      if si.tag.endswith('}si'):
        parts = [t.text for t in si.iter() if t.tag.endswith('}t') and t.text]
        shared.append("".join(parts).strip())

  date_style_idxs = set()
  if 'xl/styles.xml' in names:
    st_root = ET.fromstring(z.read('xl/styles.xml'))
    custom_fmts = {}
    for nf in st_root.iter():
      if nf.tag.endswith('}numFmt'):
        fid = nf.attrib.get('numFmtId')
        if fid and fid.isdigit():
          custom_fmts[int(fid)] = nf.attrib.get('formatCode', '')
    for xfs in st_root.iter():
      if xfs.tag.endswith('}cellXfs'):
        for xf_idx, xf in enumerate(xfs):
          if xf.tag.endswith('}xf'):
            fid = xf.attrib.get('numFmtId', '0')
            if fid.isdigit() and is_date_format(int(fid), custom_fmts):
              date_style_idxs.add(xf_idx)
        break

  rels = {}
  if 'xl/_rels/workbook.xml.rels' in names:
    rr = ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))
    for rel in rr.iter():
      if rel.tag.endswith('}Relationship'):
        rid = rel.attrib.get('Id', '')
        tgt = rel.attrib.get('Target', '').lstrip('/')
        if tgt and not tgt.startswith('xl/'):
          tgt = 'xl/' + tgt
        if rid and tgt:
          rels[rid] = tgt

  ordered_sheets = []
  if 'xl/workbook.xml' in names:
    wb = ET.fromstring(z.read('xl/workbook.xml'))
    idx = 1
    for sh in wb.iter():
      if sh.tag.endswith('}sheet'):
        title = sh.attrib.get('name', f'Foglio {idx}')
        rid = ''
        for k, v in sh.attrib.items():
          if k.endswith('}id') or k == 'r:id':
            rid = v
            break
        target = rels.get(rid, f'xl/worksheets/sheet{idx}.xml')
        if target in names:
          ordered_sheets.append((title, target))
        idx += 1
  if not ordered_sheets:
    sheets = sorted([n for n in names if re.match(r'^xl/worksheets/sheet\\d+\\.xml$', n)], key=lambda s: int(re.findall(r'\\d+', s)[-1]))
    ordered_sheets = [(f'Foglio {i}', s) for i, s in enumerate(sheets, 1)]

  total_sheets = len(ordered_sheets)
  for title, sh in ordered_sheets[:MAX_SHEETS]:
    root = ET.fromstring(z.read(sh))
    parsed_rows = []
    max_col = -1
    total_non_empty_rows = 0
    for row in root.iter():
      if not row.tag.endswith('}row'):
        continue
      r_attr = row.attrib.get('r', '')
      row_num = int(r_attr) if r_attr.isdigit() else (len(parsed_rows) + 1)
      cells = {}
      next_col = 0
      for c in row:
        if not c.tag.endswith('}c'):
          continue
        ref = c.attrib.get('r', '')
        m_ref = re.match(r'^([A-Za-z]+)(\\d+)$', ref)
        if m_ref:
          col_idx = col_to_idx(m_ref.group(1))
        else:
          col_idx = next_col
        next_col = col_idx + 1
        t = c.attrib.get('t', '')
        s_attr = c.attrib.get('s', '')
        val = ''
        if t == 'inlineStr':
          val = "".join([x.text for x in c.iter() if x.tag.endswith('}t') and x.text]).strip()
        else:
          v_el = next((x for x in c if x.tag.endswith('}v')), None)
          if v_el is not None and v_el.text is not None:
            raw_v = v_el.text.strip()
            if t == 's' and raw_v.isdigit() and int(raw_v) < len(shared):
              val = shared[int(raw_v)]
            elif t == 'b':
              val = 'VERO' if raw_v == '1' else 'FALSO'
            elif t in ('', 'n') and s_attr.isdigit() and int(s_attr) in date_style_idxs:
              val = excel_serial_to_date(raw_v)
            else:
              val = raw_v
        if val != '':
          cells[col_idx] = ' '.join(val.splitlines()).replace(' | ', ' / ')
          if col_idx > max_col:
            max_col = col_idx
      if cells:
        total_non_empty_rows += 1
        if len(parsed_rows) < MAX_ROWS:
          parsed_rows.append((row_num, cells))
    if parsed_rows:
      lines = []
      for row_num, cells in parsed_rows:
        parts = []
        for ci in range(0, max_col + 1):
          coord = f"{idx_to_col(ci)}{row_num}"
          v = cells.get(ci, '—')
          parts.append(f"{coord}: {v}")
        lines.append(f"[Riga {row_num}] " + " | ".join(parts))
      if total_non_empty_rows > MAX_ROWS:
        lines.append(f"[Nota: foglio '{title}' troncato — mostrate {MAX_ROWS} righe non vuote su {total_non_empty_rows}]")
      block = f"--- Foglio: {title} ---\\n" + "\\n".join(lines)
      if total + len(block) > MAX_CHARS:
        remaining = max(0, MAX_CHARS - total)
        if remaining > 120:
          out.append(block[:remaining] + f"\\n[Nota: testo troncato al limite di lettura ({MAX_CHARS} caratteri)]")
        truncated_chars = True
        break
      out.append(block)
      total += len(block)

  if total_sheets > MAX_SHEETS:
    out.append(f"[Nota: cartella Excel troncata — mostrati {MAX_SHEETS} fogli su {total_sheets}]")
  elif truncated_chars and not any('limite di lettura' in x for x in out):
    out.append(f"[Nota: testo troncato al limite di lettura ({MAX_CHARS} caratteri)]")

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

export async function elencaTuttoSecondoCervello(cfgDirs = null, appleNotesFolders = null) {
  const files = elencaDocumenti(cfgDirs);
  const notes = await elencaNoteApple(appleNotesFolders).catch(() => []);
  return [...files, ...notes].sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
}

export async function leggiTestoFile(doc) {
  if (doc?.source === "apple-notes") return doc.testo || "";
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
  } else if (ext === ".xlsx") {
    raw = await runTool("/opt/homebrew/bin/python3", ["-c", PY_XLSX, doc.path], 15000);
    if (!raw) raw = await runTool("/usr/bin/python3", ["-c", PY_XLSX, doc.path], 15000);
  }
  const pulito = pulisciTestoDocumento(raw, 18000);
  if (textCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = textCache.keys().next().value;
    if (oldestKey !== undefined) textCache.delete(oldestKey);
  }
  textCache.set(doc.path, { mtime: doc.mtime, text: pulito });
  return pulito;
}

export async function preparaContestoDocumenti(richiesta, cfgDirs = null, { appleNotesFolders = null, correzioni } = {}) {
  const docs = await elencaTuttoSecondoCervello(cfgDirs, appleNotesFolders);
  if (!docs.length) return { testo: "", nomi: [] };

  // 1) Prima proviamo il match sul nome del file / titolo nota
  const trovatiPerNome = cercaFilePertinenti(richiesta, docs, 2);
  if (trovatiPerNome.length) {
    const piani = [];
    const blocchi = [];
    const nomi = [];
    for (const d of trovatiPerNome) {
      const contenuto = await leggiTestoFile(d);
      if (!contenuto) continue;
      nomi.push(d.rel || d.nome);
      if (/\.xlsx$/i.test(d.nome) && /\b(esam[ei]|libretto|voti|piano di studi)\b/i.test(richiesta)) {
        piani.push({ nome: d.rel || d.nome, testo: contenuto });
      }
      // Se il documento è molto lungo, estraiamo i passaggi più pertinenti + l'inizio
      let estratto = contenuto;
      if (contenuto.length > 5000) {
        const pezzi = spezzaInParagrafi(contenuto, 1100, 120).map((testo) => ({ nome: d.nome, cartella: d.cartella, testo }));
        const migliori = cercaPassaggiPertinenti(richiesta, pezzi, 4);
        estratto = migliori.length
          ? `${contenuto.slice(0, 900)}\n\n[…passaggi più pertinenti…]\n${migliori.map((m) => m.testo).join("\n\n---\n\n")}`
          : contenuto.slice(0, 6500);
      }
      blocchi.push(`=== DOCUMENTO: ${d.rel || d.nome} ===\n${estratto}`);
    }
    const quadro = quadroEsami(piani, correzioni);
    if (quadro) blocchi.unshift(quadro);
    if (blocchi.length) return { testo: blocchi.join("\n\n"), nomi };
  }

  // 2) Ricerca full-text DENTRO il contenuto dei documenti (fino ai 20 più recenti),
  // letti in lotti paralleli da 4 così non si brucia il budget su un file alla volta.
  const candidati = [];
  const scadenza = Date.now() + FULLTEXT_BUDGET_MS;
  const lista = docs.slice(0, 20);
  for (let i = 0; i < lista.length; i += 4) {
    if (Date.now() > scadenza) break;
    const lotto = lista.slice(i, i + 4);
    const testi = await Promise.all(lotto.map((d) => leggiTestoFile(d).catch(() => "")));
    for (let j = 0; j < lotto.length; j++) {
      const contenuto = testi[j];
      if (!contenuto) continue;
      const d = lotto[j];
      for (const p of spezzaInParagrafi(contenuto, 1000, 120)) {
        candidati.push({ nome: d.rel || d.nome, cartella: d.cartella, testo: p });
      }
    }
  }
  const passaggi = cercaPassaggiPertinenti(richiesta, candidati, 4);
  if (!passaggi.length) return { testo: "", nomi: [] };
  const nomi = [...new Set(passaggi.map((p) => p.nome))];
  const testo = passaggi.map((p) => `=== ESTRATTO DA ${p.nome} ===\n${p.testo}`).join("\n\n");
  return { testo, nomi };
}

// Legge solo tabelle con intestazioni esplicite, prima di tagliare gli estratti.
export function quadroEsami(documenti, correzioni = new Map()) {
  return analizzaEsami(documenti, correzioni).testo;
}

function dataAppello(valore) {
  if (!valore || valore === "—") return null;
  const testo = valore.trim().replace(/ [0-2]\d:[0-5]\d$/, "");
  const it = testo.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  const iso = it ? [it[3], it[2].padStart(2, "0"), it[1].padStart(2, "0")].join("-") : testo;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(Date.parse(iso))) return false;
  return new Date(iso).toISOString().slice(0, 10) === iso ? iso : false;
}

export function analizzaEsami(documenti, correzioni = new Map()) {
  const corsi = new Map();
  let parziale = false;
  for (const { nome, testo } of documenti) {
    let foglio, materia, voto, appello;
    for (const linea of testo.split("\n")) {
      if (/^\[(?:Nota:|…).*(?:troncat)/i.test(linea)) parziale = true;
      const titolo = linea.match(/^--- Foglio: (.+) ---$/);
      if (titolo) {
        foglio = titolo[1];
        materia = voto = appello = undefined;
        continue;
      }
      const riga = linea.match(/^\[Riga (\d+)\] (.+)$/);
      if (!foglio || !riga) continue;
      const celle = new Map();
      for (const parte of riga[2].split(" | ")) {
        const c = parte.match(/^([A-Z]+)(\d+): (.*)$/);
        if (c && c[2] === riga[1]) celle.set(c[1], c[3].trim());
      }
      const col = re => [...celle].find(([, valore]) => re.test(valore))?.[0];
      const intestazione = col(/^(esame|insegnamento|materia)$/i);
      if (intestazione) {
        materia = intestazione;
        voto = col(/^(voto|votazione|esito)$/i);
        appello = col(/^(?:data (?:dell['’])?appello|data esame|appello)$/i);
        continue;
      }
      const corso = celle.get(materia);
      if (!voto || !corso || /^(—|totale|media)$/i.test(corso)) continue;
      const valore = celle.get(voto) || "—";
      const chiave = chiaveCorso(corso);
      if (!corsi.has(chiave)) corsi.set(chiave, { corso, fonti: [] });
      corsi.get(chiave).fonti.push({ valore, data: dataAppello(celle.get(appello)), fonte: nome + ", " + foglio + ", riga " + riga[1] });
    }
  }
  if (!corsi.size) return { testo: "", esami: [], parziale };
  const esami = [];
  const righe = [];
  for (const { corso, fonti } of corsi.values()) {
    const valori = new Set(fonti.map(f => f.valore.toLowerCase()));
    const corretto = correzioni.get(chiaveCorso(corso));
    const v = corretto || fonti[0].valore;
    let stato = "da chiarire";
    if (!corretto && valori.size > 1) stato = "fonti discordanti, da chiarire";
    else if (/^(?:1[89]|2\d|30(?:\s*(?:l|e lode))?|superato|idoneo)$/i.test(v)) stato = "superato";
    else if (/^(da sostenere|da fare|non superato)$/i.test(v)) stato = "da sostenere";
    const mostra = x => x === "—" ? "voto assente" : x.toLowerCase() === stato ? stato : x;
    const date = [...new Set(fonti.map(f => f.data).filter(Boolean))].sort();
    const dataErrata = fonti.some(f => f.data === false);
    const origine = fonti.map(f => {
      const quando = f.data === false ? ", data non valida" : f.data ? ", appello " + f.data.split("-").reverse().join("/") : "";
      return mostra(f.valore) + quando + " (" + f.fonte + ")";
    }).join(" / ");
    const linea = corso + " — " + (v.toLowerCase() === stato ? "" : stato + " — ") +
      (corretto ? mostra(corretto) + " (correzione utente sul Mac), originale: " : "") + origine;
    esami.push({ corso, stato, linea, date, dataErrata });
    if (linea.length > 1500 || righe.join("\n").length + linea.length > 6000) {
      parziale = true;
      continue;
    }
    righe.push(linea);
  }
  return { testo: ["Piano esami" + (parziale ? " parziale" : ""), ...righe].join("\n"), esami, parziale };
}
