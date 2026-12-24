#!/usr/bin/env node
// Micro-ponte leggerissimo sul Mac fra Jarvis e i bot di OpenMausBot (0% batteria a riposo).
//  • Resta in ascolto silenzioso (15s tra un giro e l'altro): nessuna app pesante aperta.
//  • Quando arriva una richiesta per un bot (Archimede, Clover, Ivy, Kiwi, Einstein, MausBot) da Jarvis o WhatsApp:
//      1. legge le istruzioni permanenti (SOUL.md) e la cartella del bot da ~/.openmausbot;
//      2. esegue il motore ufficiale OpenCode (NVIDIA Nemotron 3 Ultra gratis + MCP sicuro di Jarvis) solo per quel turno;
//      3. rimanda la risposta su Jarvis (che la consegna anche su WhatsApp) e libera subito memoria e batteria.
//  • Esegue anche i comandi Mac classici (lib/macCommands.js).
import { pianoEsamiLocale, richiestaPianoLocale } from "./pianoEsamiLocale.mjs";
import { memoriaEsami } from "./memoriaEsami.mjs";
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { execFor, validateMacCommand } from "../lib/macCommands.js";
import { stanzaPerBot, erroreBotMac } from "../lib/mausbotPonte.js";
import { decidiDestinazione } from "../lib/politicaDestinazione.js";
import { elencaTuttoSecondoCervello, preparaContestoDocumenti } from "./jarvis-docs.mjs";

const POLL_QUIET_MS = 15000;
const POLL_FAST_MS = 4000;
const HEARTBEAT_MS = 60000;
const BOT_REPLY_TIMEOUT_MS = 4 * 60 * 1000;
const EXEC_TIMEOUT_MS = 15000;
const OMB_DIR = join(homedir(), ".openmausbot");
const OMB_LISTEN = join(OMB_DIR, "listen-url.json");
const OMB_BOTS = join(OMB_DIR, "bots.json");
const DEFAULT_MODEL = "nvidia/nvidia/nemotron-3-ultra-550b-a55b";
const OPENCODE_BIN = existsSync("/opt/homebrew/bin/opencode")
  ? "/opt/homebrew/bin/opencode"
  : existsSync("/usr/local/bin/opencode")
    ? "/usr/local/bin/opencode"
    : "opencode";

const log = (...a) => console.log(new Date().toLocaleTimeString("it-IT"), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function loadConfig() {
  let file = {};
  try { file = JSON.parse(readFileSync(join(homedir(), ".jarvis-mac.json"), "utf8")); } catch {}
  return {
    url: (process.env.JARVIS_URL || file.url || "").replace(/\/+$/, ""),
    secret: process.env.MAC_SECRET || file.secret || "",
    musicApp: process.env.MUSIC_APP || file.musicApp || "Music",
    autoSleepMin: Number(file.autoSleepMin) > 0 ? Number(file.autoSleepMin) : 10,
    docsDirs: Array.isArray(file.docsDirs) ? file.docsDirs : null,
    appleNotesFolders: Array.isArray(file.appleNotesFolders) ? file.appleNotesFolders : null,
  };
}

function run(file, args, opts = {}) {
  const timeout = typeof opts === "number" ? opts : (opts.timeout || EXEC_TIMEOUT_MS);
  const cwd = typeof opts === "object" && opts.cwd ? opts.cwd : undefined;
  const env = {
    ...process.env,
    HOME: homedir(),
    PATH: `/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${process.env.PATH || ""}`,
  };
  return new Promise((resolve) => {
    execFile(file, args, { timeout, cwd, env, maxBuffer: 12 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) resolve({ ok: false, stdout: String(stdout || ""), esito: String(stderr || error.message).trim().slice(0, 300) || "errore" });
      else resolve({ ok: true, stdout: String(stdout || ""), esito: String(stdout || "fatto").trim().slice(0, 300) || "fatto" });
    });
  });
}

function ombUrl() {
  try {
    const u = JSON.parse(readFileSync(OMB_LISTEN, "utf8"))?.url;
    if (u && /^http:\/\/127\.0\.0\.1:\d+$/.test(u)) return u;
  } catch {}
  return "http://127.0.0.1:8799";
}

async function isOmbAlive() {
  try {
    const r = await fetch(`${ombUrl()}/api/health`, { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

function readLocalBotsSummary() {
  try {
    const list = JSON.parse(readFileSync(OMB_BOTS, "utf8"));
    if (!Array.isArray(list)) return null;
    return list
      .filter((b) => b?.name && !b.hidden)
      .slice(0, 12)
      .map((b) => ({
        nome: String(b.name),
        ruolo: String(b.title || b.description || "").slice(0, 80),
        stanza: stanzaPerBot(b.name),
        icona: b.name === "Archimede" ? "🎓" : b.name === "Clover" ? "🗓️" : b.name === "Ivy" ? "🧭" : b.name === "Kiwi" ? "⚖️" : b.name === "Einstein" ? "⚡" : "🤖",
      }));
  } catch {
    return null;
  }
}

function loadLocalBot(wantedName) {
  try {
    const list = JSON.parse(readFileSync(OMB_BOTS, "utf8"));
    if (!Array.isArray(list)) return null;
    const target = list.find((b) => String(b?.name || "").toLowerCase() === String(wantedName || "").toLowerCase());
    if (!target) return null;
    const soulPath = join(OMB_DIR, "bots", target.id, "SOUL.md");
    let soul = "";
    try { soul = readFileSync(soulPath, "utf8").trim(); } catch {}
    if (!soul && typeof target.soul === "string") soul = target.soul.trim();
    const workspace = join(OMB_DIR, "workspaces", target.id);
    return {
      id: target.id,
      name: String(target.name),
      title: String(target.title || target.description || "").trim(),
      soul,
      cwd: existsSync(workspace) ? workspace : OMB_DIR,
    };
  } catch {
    return null;
  }
}

function parseOpencodeJson(stdout) {
  const byMsg = new Map();
  let lastMsgId = null;
  const fallback = [];
  for (const rawLine of String(stdout || "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("{")) continue;
    try {
      const ev = JSON.parse(line);
      if (ev?.type === "text" && typeof ev?.part?.text === "string") {
        const chunk = ev.part.text.trim();
        if (!chunk) continue;
        fallback.push(chunk);
        const mid = ev.part.messageID || "default";
        lastMsgId = mid;
        if (!byMsg.has(mid)) byMsg.set(mid, []);
        byMsg.get(mid).push(chunk);
      }
    } catch {}
  }
  if (lastMsgId && byMsg.has(lastMsgId)) return byMsg.get(lastMsgId).join("\n\n").trim();
  return fallback.join("\n\n").trim();
}

async function runMausbotJob({ bot: wantedName, testo, fonte }, cfg) {
  let correzioni;
  if (fonte === "jarvis" && /^archimede$/i.test(wantedName)) {
    const memoria = memoriaEsami(join(homedir(), "Library", "Application Support", "Jarvis", "Studio"));
    try {
      const esito = memoria.rispondi(testo);
      if (esito) return { ok: true, esito };
      correzioni = memoria.leggi();
    } catch {
      return { ok: false, esito: "Non riesco ad accedere alle correzioni degli esami sul Mac." };
    }
  }
  if (/^archimede$/i.test(wantedName) && richiestaPianoLocale(testo)) {
    try {
      return { ok: true, esito: await pianoEsamiLocale(testo, cfg?.docsDirs, correzioni, { proponi: fonte === "jarvis" }) };
    } catch {
      return { ok: false, esito: "Non riesco a leggere il piano esami sul Mac. Verifica che il file Excel sia disponibile." };
    }
  }
  const decisioneBot = decidiDestinazione({ destinazione: "bot_mac", testo });
  if (!decisioneBot.consentito) {
    return { ok: false, esito: "Per privacy soldi, salute e dati sensibili restano dentro Jarvis e non vanno ai bot del Mac." };
  }
  const target = loadLocalBot(wantedName);
  const botName = target?.name || wantedName;
  const eRicercaVolo = /\[VOLO:[a-zA-Z0-9_-]{4,80}\]/.test(String(testo || ""));
  const { testo: contestoDoc, nomi: nomiDoc } = eRicercaVolo
    ? { testo: "", nomi: [] }
    : await preparaContestoDocumenti(testo, cfg?.docsDirs, { appleNotesFolders: cfg?.appleNotesFolders, correzioni }).catch(() => ({ testo: "", nomi: [] }));
  if (nomiDoc.length) log(`Secondo Cervello: allego ${nomiDoc.join(", ")} per ${botName}.`);
  const promptParts = [
    `Sei ${botName}${target?.title ? ` (${target.title})` : ""}, uno dei bot personali di Mario.`,
    target?.soul ? `Segui esattamente queste istruzioni permanenti:\n${target.soul}` : "",
    "Contesto: Mario ti sta scrivendo da Jarvis/WhatsApp. Rispondi direttamente in italiano, chiaro e conciso. Puoi usare gli strumenti MCP di jarvis: task_aperti, calendario, piano_studio, universita, aggiungi_ripasso (per salvare flashcard/carte di ripasso dentro Jarvis con domanda e risposta!) e registra.",
    /\b(?:appell[oi]|esam[ei])\b/i.test(testo) && /\banticip/i.test(testo)
      ? "Per un appello anticipato usa anticipo_appello con la materia e i giorni indicati. Se mancano o le fonti sono discordanti chiedi chiarimenti. Cita la data originale in Università e la nuova data ipotizzata. Riporta solo gli spostamenti restituiti, le sessioni invariate e gli eventuali minuti mancanti. Se manca tempo chiedi quale limite cambiare. Se lo strumento non è disponibile dichiaralo. È una simulazione: non usare registra né proporre nuove sessioni con la riga di comando."
      : fonte === "jarvis" && /\bsession[ie]\b/i.test(testo)
      ? "Se ti chiedono due sessioni questa settimana e la materia è certa, scrivi su una riga separata «Sessioni di studio per: Analisi» sostituendo Analisi con la materia. Jarvis mostrerà gli orari, non indicarli tu. Se mancano voti o ci sono dubbi chiedi chiarimenti senza quella riga. Non usare registra."
      : "Se ti chiedono sessioni di studio questa settimana, chiarisci prima gli eventuali dubbi sugli esami. Poi usa anteprima_studio. Se manca o fallisce, spiega che non puoi verificare gli orari. Usa solo le fasce restituite e mostra materia, data, ora di inizio e fine e calendario di destinazione. Specifica che nulla è salvato. Per queste proposte non usare registra.",
    contestoDoc.startsWith("Piano esami") ? "Per ogni esame cita file, foglio e riga. Se il quadro è parziale dichiaralo. Usa le correzioni utente sul Mac come esito corrente, citando anche il valore originale. Per voti mancanti o discordanti senza correzione chiedi conferma prima di pianificare. Un voto vuoto non indica un esame da sostenere. Mostra solo una proposta, senza registrare nulla." : "",
    contestoDoc ? `Estratti dai documenti del Secondo Cervello sul Mac di Mario (usali direttamente per rispondere!):\n${contestoDoc}` : "",
    `Richiesta di Mario:\n${testo}`,
  ].filter(Boolean);

  const safeCwd = target?.cwd && existsSync(target.cwd)
    ? target.cwd
    : existsSync(OMB_DIR) ? OMB_DIR : homedir();
  const r = await run(
    OPENCODE_BIN,
    ["run", "--standalone", "--archived", "--format", "json", "-m", DEFAULT_MODEL, promptParts.join("\n\n")],
    { timeout: BOT_REPLY_TIMEOUT_MS, cwd: safeCwd }
  );
  const reply = parseOpencodeJson(r.stdout);
  if (reply && r.ok) {
    const notaDoc = nomiDoc.length ? `\n\n📚 Fonti sul Mac: ${nomiDoc.join(", ")}` : "";
    return { ok: true, esito: `${reply}${notaDoc}`.slice(0, 3500) };
  }
  return { ok: false, esito: erroreBotMac(botName, r) };
}

async function callJarvis(cfg, endpoint, body) {
  const res = await fetch(`${cfg.url}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-mac-secret": cfg.secret },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(12000),
  });
  if (res.status === 401) throw new Error("segreto MAC_SECRET non accettato da Jarvis");
  if (!res.ok) throw new Error(`Jarvis ha risposto ${res.status}`);
  return res.json();
}

async function sendStatus(cfg, { occupato = null } = {}) {
  const openmausbotAperto = await isOmbAlive();
  const bots = readLocalBotsSummary();
  const docs = (await elencaTuttoSecondoCervello(cfg.docsDirs, cfg.appleNotesFolders).catch(() => []))
    .slice(0, 60)
    .map(({ nome, cartella, mtime }) => ({ nome, cartella, mtime }));
  await callJarvis(cfg, "/api/mac/mausbot-stato", { openmausbotAperto, occupato, docs, ...(bots ? { bots } : {}) }).catch(() => {});
}

async function main() {
  const cfg = loadConfig();
  if (!cfg.url || !cfg.secret) {
    console.error('Manca ~/.jarvis-mac.json con { "url": "https://...", "secret": "..." }.');
    process.exit(1);
  }
  if (!/^https:\/\//.test(cfg.url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(cfg.url)) {
    console.error("L'indirizzo di Jarvis deve essere https.");
    process.exit(1);
  }

  log(`Micro-ponte Jarvis ↔ Bot Mac attivo su ${cfg.url} (motore headless, 0% batteria a riposo).`);
  let stop = false;
  let lastError = "";
  let lastHeartbeat = 0;
  let fastUntil = 0;

  process.on("SIGINT", () => { stop = true; log("Fermato."); process.exit(0); });
  process.on("SIGTERM", () => { stop = true; log("Fermato."); process.exit(0); });

  while (!stop) {
    if (Date.now() - lastHeartbeat >= HEARTBEAT_MS) {
      await sendStatus(cfg, { occupato: null });
      lastHeartbeat = Date.now();
    }

    try {
      const { comando } = await callJarvis(cfg, "/api/mac/poll");
      lastError = "";
      if (comando) {
        fastUntil = Date.now() + 2 * 60 * 1000;
        if (comando.comando === "mausbot") {
          log(`Incarico per ${comando.bot || "bot"}`);
          await sendStatus(cfg, { occupato: comando.bot || "bot" });
          try {
            const r = await runMausbotJob(comando, cfg);
            log(r.ok ? `${comando.bot} ha risposto (${r.esito.length} caratteri).` : `Errore ${comando.bot}: ${r.esito}`);
            await callJarvis(cfg, "/api/mac/esito", { id: comando.id, ok: r.ok, esito: r.esito });
          } catch {
            const msg = "Errore interno del bot sul Mac. Riprova tra poco.";
            log(`Errore imprevisto su ${comando.bot || "bot"}: ${msg}`);
            await callJarvis(cfg, "/api/mac/esito", { id: comando.id, ok: false, esito: msg }).catch(() => {});
          } finally {
            await sendStatus(cfg, { occupato: null });
            lastHeartbeat = Date.now();
          }
        } else {
          const valid = validateMacCommand(comando);
          const exec = valid ? execFor(valid, { musicApp: cfg.musicApp }) : null;
          if (!exec) {
            await callJarvis(cfg, "/api/mac/esito", { id: comando.id, ok: false, esito: "comando non consentito" });
          } else {
            log(`Comando Mac: ${valid.comando} ${valid.argomento}`);
            const r = await run(exec.file, exec.args);
            await callJarvis(cfg, "/api/mac/esito", { id: comando.id, ok: r.ok, esito: r.esito });
          }
        }
      }
    } catch (error) {
      if (error.message !== lastError) log(`Connessione Jarvis: ${error.message}`);
      lastError = error.message;
    }

    await sleep(Date.now() < fastUntil ? POLL_FAST_MS : POLL_QUIET_MS);
  }
}

main();
