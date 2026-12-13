import { test } from "node:test";
import assert from "node:assert/strict";
import {
  unisciVoliNeiViaggi,
  elencaVoliDaViaggi,
  aggiornaVoloNeiViaggi,
  azioneRicercaVolo,
  deveAvvisareCheckin,
  promptRicercaVoloPubblico,
  estraiIdVoloDaPrompt,
  leggiEsitoRicercaVolo,
  applicaEsitoRicercaVolo,
  messaggioCheckinVolo,
  calcolaCheckin,
} from "../lib/voli.js";

test("flusso completo A: Wizz Air senza posto → Mac resta spento → paracadute cloud prima delle 24h → avviso check-in una volta sola", () => {
  // 1) Arriva mail Wizz Air 5 giorni prima (senza terminal, senza posto scelto)
  const { trips: t1, salvati } = unisciVoliNeiViaggi([], [{
    compagnia: "Wizz Air",
    numeroVolo: "W4 6123",
    origine: "Milano",
    destinazione: "Catania",
    aeroportoPartenza: "TRN",
    aeroportoArrivo: "CTA",
    data: "2026-12-20",
    ora: "15:00", // 14:00Z (CET)
    codice: "ZX9K2P",
    postoSelezionato: false,
  }], { nuovoId: () => "volo-wizz-1" });

  const id = salvati[0].prenotazioneId;
  let trips = t1;

  // 2) 5 giorni prima: chiede a Ivy sul Mac (e il prompt NON contiene il PNR!)
  const t5gg = Date.parse("2026-12-15T10:00:00Z");
  assert.equal(azioneRicercaVolo(elencaVoliDaViaggi(trips)[0].volo, t5gg, { macAcceso: false }), "mac");
  const prompt = promptRicercaVoloPubblico(id, elencaVoliDaViaggi(trips)[0].volo);
  assert.equal(estraiIdVoloDaPrompt(prompt), id);
  assert.ok(!prompt.includes("ZX9K2P"));
  trips = aggiornaVoloNeiViaggi(trips, id, (v) => ({ ...v, ricercaStato: "in-coda-mac", ricercaRichiestaAt: new Date(t5gg).toISOString() })).trips;

  // 3) 3 giorni prima: Mac ancora spento → aspetta, check-in chiuso
  const t3gg = Date.parse("2026-12-17T10:00:00Z");
  assert.equal(azioneRicercaVolo(elencaVoliDaViaggi(trips)[0].volo, t3gg, { macAcceso: false }), null);
  assert.equal(deveAvvisareCheckin(elencaVoliDaViaggi(trips)[0].volo, t3gg), false);

  // 4) 25 ore prima della partenza (1 ora prima che apra il check-in): Mac mai acceso → PARACADUTE CLOUD!
  const t25h = Date.parse("2026-12-19T13:00:00Z");
  assert.equal(azioneRicercaVolo(elencaVoliDaViaggi(trips)[0].volo, t25h, { macAcceso: false }), "cloud");
  const esitoCloud = leggiEsitoRicercaVolo('{"terminal": "Terminal 1", "note": "Check-in chiude 3h prima"}');
  trips = aggiornaVoloNeiViaggi(trips, id, (v) => applicaEsitoRicercaVolo(v, esitoCloud, { fonte: "cloud", adesso: new Date(t25h).toISOString() })).trips;
  assert.equal(elencaVoliDaViaggi(trips)[0].volo.terminal, "Terminal 1");
  assert.equal(elencaVoliDaViaggi(trips)[0].volo.ricercaStato, "completata");
  assert.equal(deveAvvisareCheckin(elencaVoliDaViaggi(trips)[0].volo, t25h), false); // manca ancora 1 ora!

  // 5) 24 ore prima della partenza (14:00Z = 15:00 Roma): check-in APERTO → messaggio completo!
  const t24h = Date.parse("2026-12-19T14:00:00Z");
  assert.equal(deveAvvisareCheckin(elencaVoliDaViaggi(trips)[0].volo, t24h), true);
  const msg = messaggioCheckinVolo(elencaVoliDaViaggi(trips)[0].volo, t24h);
  assert.ok(msg.testo.includes("Terminal 1"));
  assert.ok(msg.testo.includes("ZX9K2P"));
  assert.ok(msg.testo.includes("wizzair.com"));

  // 6) Segnato avvisato → al giro dopo (15 minuti dopo) NON rimanda niente
  trips = aggiornaVoloNeiViaggi(trips, id, (v) => ({ ...v, checkinAvvisatoAt: new Date(t24h).toISOString() })).trips;
  assert.equal(deveAvvisareCheckin(elencaVoliDaViaggi(trips)[0].volo, t24h + 15 * 60 * 1000), false);
});

test("flusso completo B: Mac si accende 3 giorni prima → Ivy aggiorna il volo → cloud non serve", () => {
  const { trips: t1, salvati } = unisciVoliNeiViaggi([], [{
    compagnia: "Ryanair",
    numeroVolo: "FR 4521",
    aeroportoPartenza: "MXP",
    aeroportoArrivo: "STN",
    data: "2026-12-22",
    ora: "10:00", // 09:00Z
    postoSelezionato: false,
  }], { nuovoId: () => "volo-fr-1" });
  const id = salvati[0].prenotazioneId;
  let trips = aggiornaVoloNeiViaggi(t1, id, (v) => ({ ...v, ricercaStato: "in-coda-mac", ricercaRichiestaAt: "2026-12-17T10:00:00Z" })).trips;

  // Ivy risponde 3 giorni prima con il terminal
  const esitoIvy = leggiEsitoRicercaVolo('{"terminal":"Terminal 1","note":"Bagaglio piccolo 40x20x25"}');
  trips = aggiornaVoloNeiViaggi(trips, id, (v) => applicaEsitoRicercaVolo(v, esitoIvy, { fonte: "mac-ivy", adesso: "2026-12-19T08:00:00Z" })).trips;

  // A 24h dalla partenza il paracadute cloud NON parte perché Ivy ha già completato!
  const t24h = Date.parse("2026-12-21T09:00:00Z");
  assert.equal(azioneRicercaVolo(elencaVoliDaViaggi(trips)[0].volo, t24h, { macAcceso: false }), null);
  assert.equal(deveAvvisareCheckin(elencaVoliDaViaggi(trips)[0].volo, t24h), true);
  assert.ok(messaggioCheckinVolo(elencaVoliDaViaggi(trips)[0].volo, t24h).testo.includes("Terminal 1"));
});

test("cambio manuale 'Posto scelto' ricalcola subito l'apertura del check-in", () => {
  const base = { compagnia: "Wizz Air", numeroVolo: "W4 6123", data: "2026-12-20", ora: "15:00", postoSelezionato: false };
  const t10gg = Date.parse("2026-12-10T12:00:00Z");
  assert.equal(calcolaCheckin(base, t10gg).stato, "in-attesa");
  assert.equal(calcolaCheckin({ ...base, postoSelezionato: true }, t10gg).stato, "aperto");
});

test("regressione: aggiornamento ora ricalcola partenzaAt; riaccensione Mac dopo >24h ri-accoda Ivy", () => {
  let seq = 1;
  // Volo salvato prima senza ora (stimato 09:00), poi arriva l'ora vera 15:00 dalla mail
  const r1 = unisciVoliNeiViaggi([], [{ compagnia: "Wizz Air", numeroVolo: "W4 6123", data: "2026-12-20" }], { nuovoId: () => `id-${seq++}` });
  const r2 = unisciVoliNeiViaggi(r1.trips, [{ compagnia: "Wizz Air", numeroVolo: "W4 6123", data: "2026-12-20", ora: "15:00" }], { nuovoId: () => `id-${seq++}` });
  assert.equal(r2.salvati[0].volo.ora, "15:00");
  assert.equal(r2.salvati[0].volo.oraStimata, false);
  assert.equal(r2.salvati[0].volo.partenzaAt, "2026-12-20T14:00:00.000Z");

  // Job Mac scaduto dopo 48h con Mac spento → appena il Mac si accende (4 giorni prima), ri-accoda Ivy!
  const voloInCodaVecchio = { ...r2.salvati[0].volo, ricercaStato: "in-coda-mac", ricercaRichiestaAt: "2026-12-12T10:00:00.000Z" };
  const t4gg = Date.parse("2026-12-16T10:00:00Z");
  assert.equal(azioneRicercaVolo(voloInCodaVecchio, t4gg, { macAcceso: false }), null);
  assert.equal(azioneRicercaVolo(voloInCodaVecchio, t4gg, { macAcceso: true }), "mac");
});
