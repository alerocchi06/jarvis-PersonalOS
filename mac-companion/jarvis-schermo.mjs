#!/usr/bin/env node
// Scorciatoia rapida macOS per Jarvis — 0% batteria a riposo (nessuna app Electron sempre aperta).
// Si lancia da Comandi Rapidi (es. scorciatoia globale ⌘+Shift+J) o dal Terminale:
//   node mac-companion/jarvis-schermo.mjs                 → seleziona un'area dello schermo e chiedi a Jarvis
//   node mac-companion/jarvis-schermo.mjs --tutto         → cattura tutto lo schermo e chiedi a Jarvis
//   node mac-companion/jarvis-schermo.mjs --cattura       → seleziona uno screenshot e salvalo in agenda/task
//   node mac-companion/jarvis-schermo.mjs --solo-testo    → chiedi o cattura una frase senza screenshot
//   node mac-companion/jarvis-schermo.mjs --voce          → legge anche la risposta ad alta voce sul Mac
// Richiede in ~/.jarvis-mac.json: { "url": "https://...", "siriToken": "IL_TUO_SIRI_TOKEN" } (oppure env SIRI_TOKEN).
import { execFile } from "node:child_process";
import { readFileSync, unlinkSync, existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
  console.log([
    "Jarvis — Scorciatoia rapida macOS (0% batteria a riposo)",
    "Uso:",
    "  node mac-companion/jarvis-schermo.mjs                 Seleziona un'area dello schermo e chiedi a Jarvis",
    "  node mac-companion/jarvis-schermo.mjs --tutto         Cattura tutto lo schermo e chiedi a Jarvis",
    "  node mac-companion/jarvis-schermo.mjs --cattura       Salva uno screenshot in calendario/task",
    "  node mac-companion/jarvis-schermo.mjs --solo-testo    Chiedi o segna una frase senza screenshot",
    "  node mac-companion/jarvis-schermo.mjs --voce          Legge anche la risposta ad alta voce",
  ].join("\n"));
  process.exit(0);
}
const flagTutto = args.includes("--tutto");
const flagCattura = args.includes("--cattura");
const flagSoloTesto = args.includes("--solo-testo");
const flagVoce = args.includes("--voce");
const testoCli = args.filter((a) => !a.startsWith("--")).join(" ").trim();

function loadConfig() {
  let file = {};
  try { file = JSON.parse(readFileSync(join(homedir(), ".jarvis-mac.json"), "utf8")); } catch {}
  return {
    url: (process.env.JARVIS_URL || file.url || "").replace(/\/+$/, ""),
    siriToken: process.env.SIRI_TOKEN || file.siriToken || "",
  };
}

function run(file, argv, { input = null, timeout = 60_000 } = {}) {
  return new Promise((resolve) => {
    const child = execFile(file, argv, { timeout, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ ok: !error, stdout: String(stdout || "").trim(), stderr: String(stderr || "").trim() });
    });
    if (input != null) {
      child.stdin.on("error", () => {});
      child.stdin.write(input);
      child.stdin.end();
    }
  });
}

async function chiediDialogo(messaggio, predefinito = "") {
  const script = `
    on run argv
      set msg to item 1 of argv
      set def to item 2 of argv
      try
        set r to display dialog msg default answer def with title "Jarvis" buttons {"Annulla", "Invia"} default button "Invia"
        return text returned of r
      on error
        return "__ANNULLA__"
      end try
    end run
  `;
  const r = await run("/usr/bin/osascript", ["-e", script, "--", messaggio, predefinito], { timeout: 120_000 });
  if (!r.ok || r.stdout === "__ANNULLA__") return null;
  return r.stdout;
}

async function mostraRisposta(testo) {
  await run("/usr/bin/pbcopy", [], { input: testo }).catch(() => {});
  const corto = testo.length > 900 ? `${testo.slice(0, 895)}…\n\n(Risposta completa copiata negli appunti)` : testo;
  const script = `
    on run argv
      set body to item 1 of argv
      display dialog body with title "Jarvis (copiato negli appunti)" buttons {"OK"} default button "OK"
    end run
  `;
  await run("/usr/bin/osascript", ["-e", script, "--", corto], { timeout: 120_000 });
}

async function main() {
  const cfg = loadConfig();
  if (!cfg.url || !cfg.siriToken) {
    const msg = 'Manca "url" o "siriToken" in ~/.jarvis-mac.json (usa lo stesso valore di SIRI_TOKEN su Vercel).';
    console.error(msg);
    await mostraRisposta(msg).catch(() => {});
    process.exit(1);
  }
  if (!/^https:\/\//.test(cfg.url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(cfg.url)) {
    const msg = "L'indirizzo di Jarvis in ~/.jarvis-mac.json deve usare https:// (o localhost per prove).";
    console.error(msg);
    await mostraRisposta(msg).catch(() => {});
    process.exit(1);
  }

  let imgPath = null;
  try {
    if (!flagSoloTesto) {
      imgPath = join(tmpdir(), `jarvis-schermo-${Date.now()}.jpg`);
      const capArgs = flagTutto ? ["-x", "-t", "jpg", imgPath] : ["-i", "-x", "-t", "jpg", imgPath];
      const cap = await run("/usr/sbin/screencapture", capArgs, { timeout: 120_000 });
      if (!cap.ok || !existsSync(imgPath)) return; // annullato con Esc (return così finally pulisce sempre)
      // Riduce lato lungo a max 1600px così resta ben sotto 5 MB e arriva in 1 secondo
      await run("/usr/bin/sips", ["-Z", "1600", "-s", "formatOptions", "80", imgPath], { timeout: 15_000 });
    }

    let testo = testoCli;
    if (!testo && !flagCattura) {
      const promptMsg = flagSoloTesto
        ? "Cosa vuoi chiedere o segnare su Jarvis?"
        : "Cosa vuoi chiedere a Jarvis su questo screenshot? (lascia vuoto per spiegazione breve)";
      const r = await chiediDialogo(promptMsg, "");
      if (r === null) return; // utente ha premuto Annulla (return così finally cancella lo screenshot temporaneo)
      testo = r.trim();
    }

    let res;
    if (imgPath) {
      const form = new FormData();
      form.append("immagine", new Blob([readFileSync(imgPath)], { type: "image/jpeg" }), "schermo.jpg");
      form.append("modo", flagCattura ? "cattura" : "domanda");
      if (testo) form.append("testo", testo);
      res = await fetch(`${cfg.url}/api/siri`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.siriToken}` },
        body: form,
        signal: AbortSignal.timeout(55_000),
      });
    } else {
      if (!testo) return;
      res = await fetch(`${cfg.url}/api/siri`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.siriToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ testo }),
        signal: AbortSignal.timeout(55_000),
      });
    }

    const rispostaRaw = (await res.text()).trim();
    const risposta = res.status === 401
      ? 'Chiave siriToken non accettata da Jarvis: controlla "siriToken" in ~/.jarvis-mac.json rispetto a SIRI_TOKEN su Vercel.'
      : !res.ok
        ? `Jarvis ha risposto con errore HTTP ${res.status}. Riprova tra un attimo.`
        : (rispostaRaw || "Nessuna risposta da Jarvis.");
    console.log(risposta);
    if (flagVoce) run("/usr/bin/say", ["-v", "Alice", "--", risposta.slice(0, 500)]).catch(() => {});
    await mostraRisposta(risposta);
  } finally {
    if (imgPath && existsSync(imgPath)) {
      try { unlinkSync(imgPath); } catch {}
    }
  }
}

main().catch(async (err) => {
  console.error(err?.message || err);
  await mostraRisposta(`Errore: ${err?.message || "richiesta non riuscita"}`).catch(() => {});
  process.exit(1);
});
