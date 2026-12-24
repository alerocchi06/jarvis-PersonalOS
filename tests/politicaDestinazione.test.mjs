import test from "node:test";
import assert from "node:assert/strict";
import { decidiDestinazione, filtraCatenaDestinazioni, DESTINAZIONI_NOTE } from "../lib/politicaDestinazione.js";
import { AGENTS, AGENTI_SOLO_ANTHROPIC } from "../lib/agents.js";

test("A03 · destinazione sconosciuta o vuota viene sempre bloccata", () => {
  for (const dest of ["", null, undefined, "nuovo-fornitore", "openai-esterno", "http://evil.test"]) {
    const r = decidiDestinazione({ destinazione: dest, testo: "Che tempo fa oggi?" });
    assert.equal(r.consentito, false, `doveva bloccare ${String(dest)}`);
    assert.equal(r.azione, "blocca");
    assert.equal(r.motivo, "destinazione_sconosciuta");
    assert.equal(r.allegaDocumenti, false);
  }
  assert.ok(Object.hasOwn(DESTINAZIONI_NOTE, "locale"));
  assert.ok(Object.hasOwn(DESTINAZIONI_NOTE, "anthropic"));
});

test("A03 · un allegato privato prevale sempre su un testo apparentemente generico", () => {
  // Testo completamente innocuo + allegato sensibile (per nome file o flag privato)
  for (const dest of ["groq", "gemini", "nvidia", "openrouter", "tavily", "bot_mac"]) {
    const perNome = decidiDestinazione({
      destinazione: dest,
      testo: "Riassumi questo documento in 3 punti",
      allegati: ["Contratti/estratto_conto_dicembre.pdf"],
    });
    assert.equal(perNome.consentito, false, `${dest} doveva bloccare allegato sensibile per nome`);
    assert.equal(perNome.motivo, "allegato_privato");
    assert.equal(perNome.allegaDocumenti, false);

    const perFlag = decidiDestinazione({
      destinazione: dest,
      testo: "Riassumi questo documento",
      allegati: [{ nome: "appunti.pdf", privato: true }],
    });
    assert.equal(perFlag.consentito, false, `${dest} doveva bloccare allegato marcato privato`);
    assert.equal(perFlag.motivo, "allegato_privato");
    assert.equal(perFlag.allegaDocumenti, false);
  }

  // Su locale e anthropic (quando non soloLocale) l'allegato privato è consentito
  assert.equal(
    decidiDestinazione({ destinazione: "locale", testo: "Riassumi", allegatoPrivato: true }).consentito,
    true
  );
  assert.equal(
    decidiDestinazione({ destinazione: "anthropic", testo: "Riassumi", allegatoPrivato: true }).consentito,
    true
  );
});

test("A03 · modalità soloLocale consente esclusivamente 'locale' e blocca ogni altro destinatario", () => {
  assert.equal(decidiDestinazione({ destinazione: "locale", testo: "Ciao", soloLocale: true }).consentito, true);
  for (const dest of ["groq", "gemini", "nvidia", "openrouter", "tavily", "anthropic", "bot_mac", "jarvis_server"]) {
    const r = decidiDestinazione({ destinazione: dest, testo: "Ciao", soloLocale: true });
    assert.equal(r.consentito, false, `${dest} doveva essere bloccato in soloLocale`);
    assert.equal(r.motivo, "solo_locale");
    assert.equal(r.allegaDocumenti, false);
  }
});

test("A03 · conserva le regole restrittive esistenti su soldi, salute e agenti solo-Anthropic", () => {
  // Soldi/salute nel testo -> bloccati sui fornitori pubblici e bot_mac
  for (const testo of ["Quanto ho speso questo mese?", "Ho dormito 5 ore e peso 72 kg"]) {
    assert.equal(decidiDestinazione({ destinazione: "groq", testo }).consentito, false);
    assert.equal(decidiDestinazione({ destinazione: "bot_mac", testo }).consentito, false);
    assert.equal(decidiDestinazione({ destinazione: "anthropic", testo }).consentito, true);
    assert.equal(decidiDestinazione({ destinazione: "locale", testo }).consentito, true);
  }

  // Agenti riservati (finanze, salute, posta, operativo, generale) -> mai su fornitori pubblici
  for (const id of ["finanze", "salute", "posta", "operativo", "generale"]) {
    const r = decidiDestinazione({
      destinazione: "groq",
      testo: "Domanda generica",
      agente: AGENTS[id],
      agentiSoloAnthropic: AGENTI_SOLO_ANTHROPIC,
    });
    assert.equal(r.consentito, false, `agente ${id} non deve andare su groq`);
  }

  // Domanda pubblica senza allegati su agente gratuito -> consentita
  const pub = decidiDestinazione({
    destinazione: "groq",
    testo: "Chi gioca stasera in Serie A?",
    agente: AGENTS.sport,
    agentiSoloAnthropic: AGENTI_SOLO_ANTHROPIC,
  });
  assert.equal(pub.consentito, true);
  assert.equal(pub.allegaDocumenti, true);

  // IBAN o carta nel testo (anche senza parole chiave) -> bloccati sui fornitori pubblici
  assert.equal(decidiDestinazione({ destinazione: "groq", testo: "Verifica IT60X0542811101000000123456" }).consentito, false);
  assert.equal(decidiDestinazione({ destinazione: "bot_mac", testo: "Codice 4532 1234 5678 9012" }).consentito, false);
});

test("A03 · filtraCatenaDestinazioni rimuove fornitori non ammessi prima di ogni tentativo o ripiego", () => {
  const catena = [
    { provider: "locale", locale: true },
    { provider: "groq" },
    { provider: "gemini" },
    { provider: "fornitore_ignoto" },
  ];

  // Con allegato privato resta solo locale
  const soloLoc = filtraCatenaDestinazioni(catena, { testo: "Riassumi", allegatoPrivato: true });
  assert.deepEqual(soloLoc.map((c) => c.provider), ["locale"]);

  // Con domanda pubblica sparisce solo il fornitore ignoto
  const pub = filtraCatenaDestinazioni(catena, { testo: "Chi gioca stasera?" });
  assert.deepEqual(pub.map((c) => c.provider), ["locale", "groq", "gemini"]);
});
