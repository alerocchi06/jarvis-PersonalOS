import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pulisciVoceRegistro, pulisciErroreLog, metricaSicura } from "../lib/registriSicuri.js";
import { SESSION_COOKIE_OPTIONS } from "../lib/auth.js";

test("A05 · pulisciVoceRegistro omette domande sensibili e rimuove percorsi privati e intestazioni auth", () => {
  // Domande sensibili (soldi/salute) -> mai salvate in chiaro
  assert.equal(pulisciVoceRegistro("Quanto ho speso a dicembre con carta?"), "[domanda privata omessa]");
  assert.equal(pulisciVoceRegistro("Ho dormito 5 ore e peso 71 kg"), "[domanda privata omessa]");
  assert.equal(pulisciVoceRegistro("Domanda generica", { sensibile: true }), "[domanda privata omessa]");

  // Percorsi privati Mac/Unix/Windows e intestazioni di autenticazione vengono oscurati
  const conPercorso = pulisciVoceRegistro("Leggi /Users/mario/Jarvis-Documenti/esami.xlsx");
  assert.equal(conPercorso.includes("/Users/mario"), false);
  assert.match(conPercorso, /\[percorso omesso\]/);

  const conHeader = pulisciVoceRegistro("Errore Authorization: Bearer secret_token_123456789 e x-mac-secret: abcdef12345");
  assert.equal(conHeader.includes("secret_token_123456789"), false);
  assert.equal(conHeader.includes("abcdef12345"), false);
  assert.match(conHeader, /\[segreto omesso\]/);

  // Domanda pubblica breve resta leggibile e troncata al massimo a 120 caratteri
  const ok = pulisciVoceRegistro("Chi gioca stasera in Serie A?");
  assert.equal(ok, "Chi gioca stasera in Serie A?");
  assert.ok(pulisciVoceRegistro("a".repeat(300)).length <= 120);
});

test("A05 · pulisciErroreLog rimuove percorsi, token, IBAN e CF da errori prima della stampa", () => {
  const msg = pulisciErroreLog(new Error("ENOENT open '/Users/mario/segreti/file.json' Authorization: Bearer tok_987654321 IT60X0542811101000000123456 RSSMRA85M01H501Z"));
  assert.equal(msg.includes("/Users/mario"), false);
  assert.equal(msg.includes("tok_987654321"), false);
  assert.equal(msg.includes("IT60X0542811101000000123456"), false);
  assert.equal(msg.includes("RSSMRA85M01H501Z"), false);
  assert.match(msg, /\[percorso omesso\]/);
  assert.match(msg, /\[segreto omesso\]/);
  assert.match(msg, /\[IBAN omesso\]/);
  assert.match(msg, /\[CF omesso\]/);
});

test("A05 · metricaSicura conserva solo durata, categoria, esito e motore", () => {
  const m = metricaSicura({
    categoria: "universita",
    durataMs: 342.7,
    esito: true,
    motore: "locale",
    question: "NON DEVE RESTARE",
    path: "/Users/privato",
  });
  assert.deepEqual(m, {
    categoria: "universita",
    durataMs: 343,
    esito: "ok",
    motore: "locale",
  });
  assert.equal(Object.keys(m).length, 4);
});

test("A05 · configurazione cookie e intestazioni HTTPS/sicurezza attive", () => {
  assert.equal(SESSION_COOKIE_OPTIONS.httpOnly, true);
  assert.equal(SESSION_COOKIE_OPTIONS.secure, true);
  assert.equal(SESSION_COOKIE_OPTIONS.sameSite, "lax");

  const nextCfg = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8");
  assert.match(nextCfg, /Strict-Transport-Security/);
  assert.match(nextCfg, /X-Content-Type-Options.*nosniff/);
  assert.match(nextCfg, /X-Frame-Options.*DENY/);
  assert.match(nextCfg, /poweredByHeader:\s*false/);
});
