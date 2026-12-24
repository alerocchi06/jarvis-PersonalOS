import { test } from "node:test";
import assert from "node:assert/strict";
import {
  erroreBotMac,
  BOT_MAC_PREDEFINITI,
  stanzaPerBot,
  estraiRichiestaBot,
  codificaRichiestaBot,
  decodificaRichiestaBot,
  statoMacLive,
} from "../lib/mausbotPonte.js";

test("estraiRichiestaBot riconosce i bot per nome (con o senza @, :, ,) e blocca dati sensibili", () => {
  assert.deepEqual(estraiRichiestaBot("Ivy cercami un volo per Roma venerdì"), {
    bot: "Ivy",
    testo: "cercami un volo per Roma venerdì",
    sensibile: false,
  });
  assert.deepEqual(estraiRichiestaBot("@Archimede: riassumi il capitolo 3 di Fisica"), {
    bot: "Archimede",
    testo: "riassumi il capitolo 3 di Fisica",
    sensibile: false,
  });
  assert.deepEqual(estraiRichiestaBot("clover, organizzami la giornata di domani"), {
    bot: "Clover",
    testo: "organizzami la giornata di domani",
    sensibile: false,
  });
  // Una frase normale di Jarvis non attiva nessun bot del Mac
  assert.equal(estraiRichiestaBot("ho speso 12 euro di pizza"), null);
  assert.equal(estraiRichiestaBot("che lezioni ho domani?"), null);
  // Solo il nome senza richiesta non parte
  assert.equal(estraiRichiestaBot("Ivy"), null);
  // Un budget di volo o clausola contrattuale in euro NON è un dato bancario privato
  assert.equal(estraiRichiestaBot("Ivy cercami un volo per Roma sotto 150 euro").sensibile, false);
  // Soldi personali o salute vengono marcati sensibili così restano su Jarvis (Claude)
  assert.equal(estraiRichiestaBot("Ivy controlla il mio patrimonio e quanto ho speso").sensibile, true);
  assert.equal(estraiRichiestaBot("Archimede quante kcal ho mangiato oggi").sensibile, true);
});

test("codificaRichiestaBot e decodificaRichiestaBot fanno round-trip pulito e rifiutano input rotti", () => {
  const raw = codificaRichiestaBot({ bot: "Ivy", testo: "cerca treni Milano Milano", fonte: "whatsapp" });
  assert.deepEqual(decodificaRichiestaBot(raw), {
    bot: "Ivy",
    testo: "cerca treni Milano Milano",
    fonte: "whatsapp",
  });
  assert.equal(decodificaRichiestaBot("non-json"), null);
  assert.equal(decodificaRichiestaBot(JSON.stringify({ bot: "", testo: "ciao" })), null);
  assert.equal(decodificaRichiestaBot(JSON.stringify({ bot: "Ivy", testo: "   " })), null);
});

test("stanzaPerBot associa ogni bot alla sua stanza nella Casa Pixel", () => {
  assert.equal(stanzaPerBot("Archimede"), "universita");
  assert.equal(stanzaPerBot("Clover"), "pianificatore");
  assert.equal(stanzaPerBot("Ivy"), "ricerca");
  assert.equal(stanzaPerBot("Kiwi"), "interessi");
  assert.equal(stanzaPerBot("Einstein"), "generale");
  assert.equal(stanzaPerBot("UnAltroBot"), "generale");
  assert.ok(BOT_MAC_PREDEFINITI.length >= 5);
});

test("statoMacLive riconosce Mac acceso o spento in base all'ultimo battito", () => {
  const now = Date.parse("2026-12-11T20:00:00Z");
  const vivo = statoMacLive({ aggiornatoAt: "2026-12-11T19:59:20Z", openmausbotAperto: false, occupato: "Ivy" }, now);
  assert.equal(vivo.macAcceso, true);
  assert.equal(vivo.occupato, "Ivy");

  const spento = statoMacLive({ aggiornatoAt: "2026-12-11T19:50:00Z", openmausbotAperto: true, occupato: "Ivy" }, now);
  assert.equal(spento.macAcceso, false);
  assert.equal(spento.occupato, null);
  assert.equal(spento.openmausbotAperto, false);

  assert.equal(statoMacLive(null, now).macAcceso, false);
});

test("Bot Mac: distingue modello indisponibile senza riportare comando, richiesta o documenti", () => {
  const err = JSON.stringify({ type:"error", error:{ data:{ message:"Function id 'privato': DEGRADED function cannot be invoked" } } });
  const r = { ok:false, stdout:"{incompleto\n" + err, esito:"Command failed: opencode testo privato" };
  assert.match(erroreBotMac("Archimede", r), /temporaneamente indisponibile/);
  for (const stdout of [r.stdout, "privato", ""]) {
    assert.doesNotMatch(erroreBotMac("Archimede", { ...r, stdout }), /privato|opencode|Command/);
  }
  assert.match(erroreBotMac("Archimede", { ok:true, stdout:"" }), /senza testo/);
});
