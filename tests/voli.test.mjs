import { test } from "node:test";
import assert from "node:assert/strict";
import {
  estraiNumeroVolo,
  riconosciCompagnia,
  normalizzaVolo,
  normalizzaTerminal,
  calcolaCheckin,
  infoMancantiVolo,
  eRicercabileVolo,
  azioneRicercaVolo,
  deveAvvisareCheckin,
  promptRicercaVoloPubblico,
  estraiIdVoloDaPrompt,
  leggiEsitoRicercaVolo,
  applicaEsitoRicercaVolo,
  messaggioCheckinVolo,
  unisciVoliNeiViaggi,
  elencaVoliDaViaggi,
  aggiornaVoloNeiViaggi,
  estraiVoloDaCattura,
  voliDaEventiCalendario,
} from "../lib/voli.js";

test("riconoscimento compagnia da nome, codice volo e testo; niente falsi positivi", () => {
  assert.equal(riconosciCompagnia({ numeroVolo: "W4 6123" })?.id, "wizzair");
  assert.equal(riconosciCompagnia({ numeroVolo: "FR4521" })?.id, "ryanair");
  assert.equal(riconosciCompagnia({ testo: "Volo AZ 1412 Milano Roma" })?.id, "ita");
  assert.equal(riconosciCompagnia({ compagnia: "easyJet Europe" })?.id, "easyjet");
  assert.equal(riconosciCompagnia({ testo: "Partenza dal T1 alle 14:30" }), null);

  assert.equal(estraiNumeroVolo("W46123 da Milano"), "W4 6123");
  assert.equal(estraiNumeroVolo("U23912 Milano Londra"), "U2 3912");
  assert.equal(estraiNumeroVolo("EJU3912"), "EJU 3912");
  assert.equal(estraiNumeroVolo("5W1234 Abu Dhabi"), "5W 1234");
  assert.equal(estraiNumeroVolo("Terminal T1, T12, il 15 dicembre, da 20 euro, UP TO 20 kg"), null);
  assert.equal(estraiNumeroVolo("volo w4 6123 milano catania"), "W4 6123");
  assert.equal(estraiNumeroVolo("Volo XY 908 speciale"), "XY 908");
  assert.equal(normalizzaTerminal("t2"), "Terminal 2");
  assert.equal(normalizzaTerminal("Non specificato"), null);
});

test("regole check-in intelligenti: Wizz Air e Ryanair distinguono posto scelto vs gratuito; USA e override del biglietto", () => {
  // Partenza 2026-12-20 alle 15:00 ora di Roma (CET = UTC+1 → 14:00Z)
  const wizzBase = { compagnia: "Wizz Air", numeroVolo: "W4 6123", data: "2026-12-20", ora: "15:00", postoSelezionato: false };
  const cSenza = calcolaCheckin(wizzBase, Date.parse("2026-12-19T13:00:00Z"));
  assert.equal(cSenza.orePrima, 24);
  assert.equal(cSenza.checkinApreAt, "2026-12-19T14:00:00.000Z");
  assert.equal(cSenza.stato, "in-attesa");

  // Un'ora dopo (14:00Z = 15:00 Roma, esattamente 24h prima) il check-in è aperto!
  const cAperto = calcolaCheckin(wizzBase, Date.parse("2026-12-19T14:00:00Z"));
  assert.equal(cAperto.stato, "aperto");

  // Con posto selezionato (o numero di posto già presente) Wizz Air apre 30 giorni prima
  const cConPosto = calcolaCheckin({ ...wizzBase, posto: "14A", postoSelezionato: undefined }, Date.parse("2026-12-01T10:00:00Z"));
  assert.equal(cConPosto.volo.postoSelezionato, true);
  assert.equal(cConPosto.orePrima, 30 * 24);
  assert.equal(cConPosto.stato, "aperto");

  // Se il biglietto dice esplicitamente 48 ore (es. tariffa speciale), vince il biglietto
  const cOverride = calcolaCheckin({ ...wizzBase, checkinOrePrima: 48 }, Date.parse("2026-12-18T14:00:00Z"));
  assert.equal(cOverride.orePrima, 48);
  assert.equal(cOverride.stato, "aperto");

  // ITA Airways: 48h in Europa, 24h verso USA (JFK)
  const itaEu = calcolaCheckin({ numeroVolo: "AZ 1412", aeroportoPartenza: "TRN", aeroportoArrivo: "FCO", data: "2026-07-10", ora: "10:00" }, Date.parse("2026-07-08T08:00:00Z"));
  assert.equal(itaEu.orePrima, 48);
  assert.equal(itaEu.stato, "aperto"); // Luglio è ora legale CEST (UTC+2), 10:00 Roma = 08:00Z!
  const itaUsa = calcolaCheckin({ numeroVolo: "AZ 608", aeroportoPartenza: "FCO", aeroportoArrivo: "JFK", data: "2026-07-10", ora: "10:00" }, Date.parse("2026-07-08T10:00:00Z"));
  assert.equal(itaUsa.orePrima, 24);
  assert.equal(itaUsa.stato, "in-attesa");
});

test("decisione ricerca: prima Ivy sul Mac, poi paracadute cloud entro 24h dalla partenza o 2h dal check-in", () => {
  const voloSenzaTerminal = normalizzaVolo({
    compagnia: "Wizz Air",
    numeroVolo: "W4 6123",
    aeroportoPartenza: "TRN",
    aeroportoArrivo: "CTA",
    data: "2026-12-20",
    ora: "15:00", // 14:00Z
    postoSelezionato: false,
  });
  assert.deepEqual(infoMancantiVolo(voloSenzaTerminal, Date.parse("2026-12-15T10:00:00Z")), ["terminal"]);
  assert.equal(eRicercabileVolo(voloSenzaTerminal), true);

  // 5 giorni prima → mette in coda Ivy sul Mac
  assert.equal(azioneRicercaVolo(voloSenzaTerminal, Date.parse("2026-12-15T10:00:00Z")), "mac");

  // Già in coda sul Mac, ancora 4 giorni prima → aspetta il Mac (null)
  const inCoda = { ...voloSenzaTerminal, ricercaStato: "in-coda-mac", ricercaRichiestaAt: "2026-12-15T10:00:00.000Z" };
  assert.equal(azioneRicercaVolo(inCoda, Date.parse("2026-12-16T10:00:00Z")), null);

  // 25 ore prima della partenza (1 ora prima che apra il check-in delle 24h) con Mac spento → paracadute cloud!
  assert.equal(azioneRicercaVolo(inCoda, Date.parse("2026-12-19T13:00:00Z"), { macAcceso: false }), "cloud");

  // 23 ore prima della partenza (entro le 24h) anche se Mac appena svegliato → paracadute cloud immediato!
  assert.equal(azioneRicercaVolo(inCoda, Date.parse("2026-12-19T15:00:00Z"), { macAcceso: true }), "cloud");

  // Dopo tentativo cloud recente → cooldown (non ripete ogni 15 minuti)
  const dopoCloud = { ...inCoda, ricercaCloudTentataAt: "2026-12-19T13:00:00.000Z" };
  assert.equal(azioneRicercaVolo(dopoCloud, Date.parse("2026-12-19T14:00:00Z")), null);

  // Un volo vago senza compagnia né codice volo non avvia ricerche inutili
  assert.equal(eRicercabileVolo({ titolo: "Volo venerdì", data: "2026-12-20" }), false);
  assert.equal(azioneRicercaVolo({ titolo: "Volo venerdì", data: "2026-12-20", ora: "15:00" }, Date.parse("2026-12-19T15:00:00Z")), null);
});

test("scudo privacy: il prompt per Ivy/cloud NON contiene mai PNR, nome o email", () => {
  const volo = {
    compagnia: "Wizz Air",
    numeroVolo: "W4 6123",
    aeroportoPartenza: "TRN",
    aeroportoArrivo: "CTA",
    origine: "Milano",
    destinazione: "Catania",
    data: "2026-12-20",
    ora: "15:00",
    codice: "ZX9K2P",
    note: "Prenotato da mario@example.com",
  };
  const prompt = promptRicercaVoloPubblico("volo-123", volo);
  assert.equal(estraiIdVoloDaPrompt(prompt), "volo-123");
  assert.ok(prompt.includes("Wizz Air"));
  assert.ok(prompt.includes("W4 6123"));
  assert.ok(!prompt.includes("ZX9K2P"), "il codice prenotazione PNR non deve uscire");
  assert.ok(!prompt.includes("mario@example.com"), "le note/email private non devono uscire");
});

test("lettura esito ricerca e applicazione senza perdere dati esistenti", () => {
  const esito = leggiEsitoRicercaVolo('Ecco: ```json\n{"compagnia":"Wizz Air","terminal":"t1","checkinOrePrima":24,"note":"Chiude 3 ore prima"}\n```');
  assert.deepEqual(esito, { compagnia: "Wizz Air", terminal: "Terminal 1", checkinOrePrima: 24, note: "Chiude 3 ore prima" });
  assert.equal(leggiEsitoRicercaVolo("nessun json"), null);

  const base = normalizzaVolo({ numeroVolo: "W4 6123", aeroportoPartenza: "TRN", codice: "ABC123", data: "2026-12-20", ora: "15:00" });
  const unito = applicaEsitoRicercaVolo(base, esito, { fonte: "mac-ivy", adesso: "2026-12-16T10:00:00.000Z" });
  assert.equal(unito.terminal, "Terminal 1");
  assert.equal(unito.codice, "ABC123");
  assert.equal(unito.ricercaStato, "completata");
  assert.equal(unito.ricercaFonte, "mac-ivy");

  // Se Ivy non riesce a trovare il terminal, resta "mac-incompleto": non richiama il Mac ma fa scattare il paracadute cloud entro 24h!
  const parziale = applicaEsitoRicercaVolo(base, { note: "Verifica aeroporto" }, { fonte: "mac-ivy", adesso: "2026-12-16T10:00:00.000Z" });
  assert.equal(parziale.ricercaStato, "mac-incompleto");
  assert.equal(azioneRicercaVolo(parziale, Date.parse("2026-12-16T12:00:00Z")), null);
  assert.equal(azioneRicercaVolo(parziale, Date.parse("2026-12-19T15:00:00Z")), "cloud");
});

test("avviso check-in: scatta una sola volta quando aperto, non dopo chiusura e contiene tutti i dettagli", () => {
  const volo = normalizzaVolo({
    compagnia: "Wizz Air",
    numeroVolo: "W4 6123",
    origine: "Milano",
    aeroportoPartenza: "TRN",
    destinazione: "Catania",
    aeroportoArrivo: "CTA",
    data: "2026-12-20",
    ora: "15:00", // 14:00Z
    terminal: "Terminal 1",
    codice: "ZX9K2P",
    postoSelezionato: false,
  });

  // 25h prima: chiuso
  assert.equal(deveAvvisareCheckin(volo, Date.parse("2026-12-19T13:00:00Z")), false);
  // 24h prima: aperto!
  assert.equal(deveAvvisareCheckin(volo, Date.parse("2026-12-19T14:00:00Z")), true);
  // Già avvisato: non ripete
  assert.equal(deveAvvisareCheckin({ ...volo, checkinAvvisatoAt: "2026-12-19T14:05:00Z" }, Date.parse("2026-12-19T15:00:00Z")), false);
  // 15 minuti prima della partenza: troppo tardi
  assert.equal(deveAvvisareCheckin(volo, Date.parse("2026-12-20T13:45:00Z")), false);

  const msg = messaggioCheckinVolo(volo, Date.parse("2026-12-19T14:00:00Z"));
  assert.ok(msg.titolo.includes("Wizz Air W4 6123"));
  assert.ok(msg.testo.includes("Terminal 1"));
  assert.ok(msg.testo.includes("ZX9K2P"));
  assert.ok(msg.testo.includes("wizzair.com"));
});

test("gestione voli in profile.trips: A/R sullo stesso viaggio, deduplicazione e aggiornamento singolo volo", () => {
  let seq = 1;
  const nuovoId = () => `id-${seq++}`;
  const andata = { compagnia: "Wizz Air", numeroVolo: "W4 6123", origine: "Milano", destinazione: "Catania", data: "2026-12-20", ora: "15:00", codice: "PNR1" };
  const ritorno = { compagnia: "Wizz Air", numeroVolo: "W4 6124", origine: "Catania", destinazione: "Milano", data: "2026-12-27", ora: "19:00", codice: "PNR1" };

  const r1 = unisciVoliNeiViaggi([], [andata, ritorno], { nuovoId });
  assert.equal(r1.trips.length, 1); // stesso PNR → un solo viaggio con andata e ritorno!
  assert.equal(r1.trips[0].dateFrom, "2026-12-20");
  assert.equal(r1.trips[0].dateTo, "2026-12-27");
  assert.equal(r1.trips[0].prenotazioni.length, 2);

  // Re-importare la stessa andata con il terminal scoperto non crea doppioni ma aggiorna
  const r2 = unisciVoliNeiViaggi(r1.trips, [{ ...andata, terminal: "Terminal 1" }], { nuovoId });
  assert.equal(r2.trips[0].prenotazioni.length, 2);
  assert.equal(r2.salvati[0].nuovo, false);
  assert.equal(r2.salvati[0].volo.terminal, "Terminal 1");

  const lista = elencaVoliDaViaggi(r2.trips);
  assert.equal(lista.length, 2);
  const { trips: dopoPatch, aggiornato } = aggiornaVoloNeiViaggi(r2.trips, lista[0].prenotazioneId, (v) => ({ ...v, checkinAvvisatoAt: "2026-12-19T14:00:00Z" }));
  assert.equal(aggiornato.checkinAvvisatoAt, "2026-12-19T14:00:00Z");
  assert.equal(elencaVoliDaViaggi(dopoPatch)[0].volo.checkinAvvisatoAt, "2026-12-19T14:00:00Z");
});

test("estrazione volo da cattura testuale/WhatsApp/screenshot: compagnie, posto, terminal, PNR e fuso italiano", () => {
  const v = estraiVoloDaCattura({
    testo: "Volo Wizz Air W4 6123 da Milano TRN a Catania CTA il 20 dicembre alle 15:00 terminal 1 codice ZX9K2P senza posto",
    titolo: "Volo Milano–Catania",
    dataOra: "2026-12-20T14:00:00.000Z", // 15:00 ora di Roma (CET)
    origineVolo: "Milano",
    destinazioneVolo: "Catania",
  });
  assert.equal(v.compagnia, "Wizz Air");
  assert.equal(v.numeroVolo, "W4 6123");
  assert.equal(v.aeroportoPartenza, "TRN");
  assert.equal(v.aeroportoArrivo, "CTA");
  assert.equal(v.data, "2026-12-20");
  assert.equal(v.ora, "15:00");
  assert.equal(v.terminal, "Terminal 1");
  assert.equal(v.codice, "ZX9K2P");
  assert.equal(v.postoSelezionato, false);

  const vPosto = estraiVoloDaCattura({
    testo: "Volo Ryanair FR4521 posto 14A check-in apre 48 ore prima",
    titolo: "Volo Ryanair",
    dataOra: "2026-07-10T08:30:00.000Z", // 10:30 ora di Roma (CEST)
  });
  assert.equal(vPosto.compagnia, "Ryanair");
  assert.equal(vPosto.ora, "10:30");
  assert.equal(vPosto.posto, "14A");
  assert.equal(vPosto.postoSelezionato, true);
  assert.equal(vPosto.checkinOrePrima, 48);

  // Una cena non è un volo → null
  assert.equal(estraiVoloDaCattura({ testo: "Cena da Mario alle 20", titolo: "Cena da Mario", dataOra: "2026-12-20T19:00:00Z" }), null);
});

test("voliDaEventiCalendario: riconosce un volo reale dal calendario Apple/Google iCal e ignora lezioni/eventi passati", () => {
  const eventi = [
    { title: "Analisi1", start: "2026-12-14T13:30:00.000Z", location: "aula 4" },
    { title: "Volo W4 6803, TRN - FCO", start: "2026-12-14T17:00:00.000Z", location: "Milano Airport\nStrada San Maurizio 12, 10072 Caselle Torinese TO, Italia" },
    { title: "Volo FR 1234", start: "2026-12-10T10:00:00.000Z" }, // passato: ignorato
  ];
  const trovati = voliDaEventiCalendario(eventi, Date.parse("2026-12-13T18:20:00Z"));
  assert.equal(trovati.length, 1);
  assert.equal(trovati[0].compagnia, "Wizz Air");
  assert.equal(trovati[0].numeroVolo, "W4 6803");
  assert.equal(trovati[0].aeroportoPartenza, "TRN");
  assert.equal(trovati[0].aeroportoArrivo, "FCO");
  assert.equal(trovati[0].origine, "Milano");
  assert.equal(trovati[0].destinazione, "Roma Fiumicino");
  assert.equal(trovati[0].data, "2026-12-14");
  assert.equal(trovati[0].ora, "18:00");
  assert.equal(deveAvvisareCheckin(trovati[0], Date.parse("2026-12-13T18:20:00Z")), true);
});

test("regressione produzione: Ivy che risponde checkinOrePrima=2 (banco aeroporto) non sovrascrive la regola 24h di Wizz Air; note non troncate a metà parola; falsi positivi calendario ignorati", () => {
  // Caso reale visto sul volo W4 6802: Ivy ha restituito checkinOrePrima: 2 (banco aeroporto)
  assert.equal(leggiEsitoRicercaVolo('{"terminal":"Terminal 1","checkinOrePrima":2}').checkinOrePrima, undefined);
  const wizz = normalizzaVolo({ compagnia: "Wizz Air", numeroVolo: "W4 6802", aeroportoPartenza: "FCO", aeroportoArrivo: "TRN", data: "2027-01-10", ora: "08:15", checkinOrePrima: 2 });
  assert.equal(wizz.checkinOrePrima, null); // auto-guarito!
  assert.equal(calcolaCheckin(wizz, Date.parse("2027-01-09T07:15:00Z")).orePrima, 24);

  // Anche un valore valido (es. 72h) da una ricerca web NON sovrascrive una compagnia già nota (Wizz Air senza posto = 24h)
  const unito = applicaEsitoRicercaVolo(wizz, { terminal: "Terminal 1", checkinOrePrima: 72 }, { fonte: "mac-ivy", adesso: "2026-12-13T18:30:00Z" });
  assert.equal(unito.checkinOrePrima, null);
  assert.equal(calcolaCheckin(unito, Date.parse("2027-01-09T07:15:00Z")).orePrima, 24);

  // Ma per una compagnia SCONOSCIUTA la ricerca web aggiorna davvero checkinOrePrima (>= 12)
  const sconosciuta = normalizzaVolo({ compagnia: "SkyAlps", numeroVolo: "BQ 1951", aeroportoPartenza: "BZO", data: "2027-01-10", ora: "08:15" });
  const unitoScon = applicaEsitoRicercaVolo(sconosciuta, { terminal: "Terminal 1", checkinOrePrima: 48 }, { fonte: "cloud", adesso: "2026-12-13T18:30:00Z" });
  assert.equal(unitoScon.checkinOrePrima, 48);

  // Troncamento pulito su parola intera (mai "assegnat")
  const notaLunga = "Volo operato da Wizz Air Malta. Check-in online gratuito da 24 ore a 3 ore prima della partenza; in aeroporto apre 2 ore prima e chiude 40 minuti prima. Senza posto a pagamento il posto viene assegnato casualmente.";
  const n = normalizzaVolo({ compagnia: "Wizz Air", data: "2027-01-10", note: notaLunga });
  assert.ok(n.note.endsWith("…") && !n.note.endsWith("assegnat…"), `troncamento non pulito: ${n.note}`);

  // Falsi positivi calendario ("Pallavolo", "Volo in parapendio") vengono ignorati
  const falsi = voliDaEventiCalendario([
    { title: "Partita di pallavolo", start: "2026-12-20T18:00:00Z" },
    { title: "Volo in parapendio", start: "2026-12-21T10:00:00Z" },
  ], Date.parse("2026-12-13T18:00:00Z"));
  assert.equal(falsi.length, 0);

  // Orari a una cifra ("9:15", "9.15") vengono normalizzati invece di cadere su 09:00 stimato
  const ora1 = normalizzaVolo({ compagnia: "Wizz Air", data: "2026-12-20", ora: "9:15" });
  assert.equal(ora1.ora, "09:15");
  assert.equal(ora1.oraStimata, false);
  const ora2 = normalizzaVolo({ compagnia: "Wizz Air", data: "2026-12-20", ora: "9.45" });
  assert.equal(ora2.ora, "09:45");
  const oraBad = normalizzaVolo({ compagnia: "Wizz Air", data: "2026-12-20", ora: "25:00" });
  assert.equal(oraBad.ora, null);
  assert.equal(oraBad.oraStimata, true);
});
