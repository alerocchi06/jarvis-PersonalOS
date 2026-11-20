#!/usr/bin/env node
// Il programma di Jarvis sul tuo Mac. Ogni pochi secondi chiede a Jarvis
// "c'è qualcosa per me?"; se hai toccato Conferma su un comando, lo esegue e
// racconta com'è andata. Niente di più.
//
// SICUREZZA — leggi prima di avviarlo:
//  • Esegue SOLO la lista chiusa di lib/macCommands.js (apri un'app, musica,
//    volume, notifica, un tuo Comando rapido). Ogni comando viene
//    ricontrollato QUI, anche se arriva dal server: tutto il resto è rifiutato.
//  • Usa execFile (mai una shell): il testo non diventa mai un comando.
//  • Si presenta a Jarvis con un segreto suo (MAC_SECRET), diverso dalla tua
//    password. Un comando non ritirato entro 2 minuti scade.
//  • Si ferma con Ctrl+C. Se il Mac è spento o il programma chiuso, Jarvis
//    non può fare niente sul Mac.
//
// Uso:   node mac-companion/jarvis-mac.mjs            (resta in ascolto)
//        node mac-companion/jarvis-mac.mjs --prova    (mostra una notifica di prova, senza rete)
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { execFor, validateMacCommand } from "../lib/macCommands.js";
import { sqlMessaggi, statsPerContatto } from "../lib/messaggiMac.js";

const POLL_MS = 4000;
const EXEC_TIMEOUT_MS = 15000;
const MESSAGGI_OGNI_MS = 10 * 60 * 1000;
const CHAT_DB = join(homedir(), "Library", "Messages", "chat.db");

function loadConfig() {
  let file = {};
  try { file = JSON.parse(readFileSync(join(homedir(), ".jarvis-mac.json"), "utf8")); } catch {}
  return {
    url: (process.env.JARVIS_URL || file.url || "").replace(/\/+$/, ""),
    secret: process.env.MAC_SECRET || file.secret || "",
    musicApp: process.env.MUSIC_APP || file.musicApp || "Music",
    // Spento di default: si accende solo scrivendo "messaggi": true nel file di configurazione (vedi README).
    messaggi: file.messaggi === true,
  };
}

const log = (...a) => console.log(new Date().toLocaleTimeString("it-IT"), ...a);

function run({ file, args }) {
  return new Promise((resolve) => {
    execFile(file, args, { timeout: EXEC_TIMEOUT_MS }, (error, stdout, stderr) => {
      if (error) resolve({ ok: false, esito: String(stderr || error.message).trim().slice(0, 200) || "errore" });
      else resolve({ ok: true, esito: String(stdout || "fatto").trim().slice(0, 200) || "fatto" });
    });
  });
}

// I messaggi del telefono, SOLO i numeri: legge tre colonne (quando, chi, con quale numero) — mai il testo (lib/messaggiMac.js) —
// e ne ricava per ogni contatto l'ultimo scambio e i tempi di risposta. Il database è aperto in sola lettura.
function leggiStatsMessaggi() {
  return new Promise((resolve, reject) => {
    execFile("/usr/bin/sqlite3", ["-readonly", "-json", CHAT_DB, sqlMessaggi()], { timeout: 60000, maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        const msg = String(stderr || error.message);
        reject(new Error(/authorization|not permitted|unable to open/i.test(msg)
          ? "macOS non mi lascia leggere i Messaggi: Impostazioni di Sistema → Privacy e sicurezza → Accesso completo al disco → aggiungi il Terminale (o node), poi riavvia il programma"
          : msg.trim().slice(0, 200)));
        return;
      }
      try { resolve(statsPerContatto(stdout.trim() ? JSON.parse(stdout) : [])); } catch (e) { reject(e); }
    });
  });
}

async function call(cfg, path, body) {
  const res = await fetch(`${cfg.url}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-mac-secret": cfg.secret },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 401) throw new Error("segreto non accettato da Jarvis (MAC_SECRET diverso?)");
  if (!res.ok) throw new Error(`Jarvis ha risposto ${res.status}`);
  return res.json();
}

async function main() {
  if (process.argv.includes("--prova-messaggi")) {
    // Prova locale, senza rete: dice solo QUANTI contatti ha trovato, non mostra né numeri né testi.
    try { const stats = await leggiStatsMessaggi(); log(`Messaggi: letti ${stats.length} contatti degli ultimi 30 giorni. Niente è stato inviato.`); }
    catch (e) { log(`Non riesco a leggere i Messaggi: ${e.message}`); }
    return;
  }
  if (process.argv.includes("--prova")) {
    const r = await run(execFor({ comando: "notifica", argomento: "Il programma di Jarvis funziona" }));
    log(r.ok ? "Notifica mostrata: tutto a posto." : `Non è riuscito: ${r.esito}`);
    return;
  }
  const cfg = loadConfig();
  if (!cfg.url || !cfg.secret) {
    console.error("Manca la configurazione: crea ~/.jarvis-mac.json con { \"url\": \"https://...\", \"secret\": \"...\" } (vedi mac-companion/README.md).");
    process.exit(1);
  }
  if (!/^https:\/\//.test(cfg.url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(cfg.url)) {
    console.error("L'indirizzo di Jarvis deve essere https (il segreto non viaggia in chiaro).");
    process.exit(1);
  }
  log(`In ascolto su ${cfg.url} — Ctrl+C per fermarmi.`);
  let stop = false;
  process.on("SIGINT", () => { stop = true; log("Mi fermo."); process.exit(0); });
  let lastError = "";
  let ultimoInvioMessaggi = 0;
  let ultimoErroreMessaggi = "";
  if (cfg.messaggi) log("Messaggi del telefono: acceso (solo numeri e orari, mai il testo).");
  while (!stop) {
    if (cfg.messaggi && Date.now() - ultimoInvioMessaggi > MESSAGGI_OGNI_MS) {
      ultimoInvioMessaggi = Date.now();
      try {
        const contatti = await leggiStatsMessaggi();
        await call(cfg, "/api/mac/messaggi", { contatti });
        ultimoErroreMessaggi = "";
      } catch (error) {
        if (error.message !== ultimoErroreMessaggi) log(`Messaggi: ${error.message}`);
        ultimoErroreMessaggi = error.message;
      }
    }
    try {
      const { comando } = await call(cfg, "/api/mac/poll");
      lastError = "";
      if (comando) {
        const valid = validateMacCommand(comando);
        const exec = valid ? execFor(valid, { musicApp: cfg.musicApp }) : null;
        if (!exec) {
          log(`Rifiutato (fuori lista): ${JSON.stringify(comando.comando)}`);
          await call(cfg, "/api/mac/esito", { id: comando.id, ok: false, esito: "comando non consentito" });
        } else {
          log(`Eseguo: ${valid.comando} ${valid.argomento}`);
          const r = await run(exec);
          log(r.ok ? "Fatto." : `Errore: ${r.esito}`);
          await call(cfg, "/api/mac/esito", { id: comando.id, ok: r.ok, esito: r.esito });
        }
      }
    } catch (error) {
      if (error.message !== lastError) log(`Non riesco a parlare con Jarvis: ${error.message}`);
      lastError = error.message;
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

main();
