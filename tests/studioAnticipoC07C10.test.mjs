// Mark XIV · C07–C10: validazione immediata date/orari, disambiguazione doppio giovedì,
// avanzamento reale studio e simulazione anticipo appello (5x90 min, calendario esterno, ripristino).
import { test } from "node:test";
import assert from "node:assert/strict";
import { sceltaStudio } from "../lib/dialogoStudio.js";
import { validaDataItaliana, validaOrarioItaliano, passoAvanzamentoStudio } from "../lib/validaDataOra.js";
import { pianoAppello, spostamentoValido } from "../lib/anticipoAppello.js";
import { signAction, verifyAction } from "../lib/actionToken.js";

test("C07/C10: validaDataItaliana e validaOrarioItaliano bloccano date e orari impossibili con messaggio utile", () => {
  assert.deepEqual(validaDataItaliana("29/02/2028"), { ok: true, iso: "2028-02-29" });
  assert.deepEqual(validaDataItaliana("2027-01-19"), { ok: true, iso: "2027-01-19" });

  const feb31 = validaDataItaliana("31/02/2026");
  assert.equal(feb31.ok, false);
  assert.match(feb31.errore, /Febbraio 2026 ha 28 giorni/);

  const nonBisestile = validaDataItaliana("2025-02-29");
  assert.equal(nonBisestile.ok, false);
  assert.match(nonBisestile.errore, /28 giorni/);

  assert.deepEqual(validaOrarioItaliano("9:30"), { ok: true, orario: "09:30" });
  assert.equal(validaOrarioItaliano("25:00").ok, false);
  assert.equal(validaOrarioItaliano("12:65").ok, false);
  assert.equal(passoAvanzamentoStudio("calendario"), "Controllo il calendario…");
  assert.equal(passoAvanzamentoStudio("anticipo"), "Simulo l’anticipo sul calendario…");
});

test("C08: se due proposte cadono entrambe di giovedì, 'solo giovedì' chiede l'orario e 'solo giovedì alle 15' sceglie la seconda", () => {
  const azioni = [
    { giornoStudio: "giovedì", testo: "Studio · Fisica · gio 28/01 09:00–10:00", state: "pending" },
    { giornoStudio: "giovedì", testo: "Studio · Fisica · gio 28/01 15:00–16:00", state: "pending" },
  ];

  const ambiguo = sceltaStudio("solo giovedì", azioni);
  assert.ok(ambiguo.avviso, "deve chiedere quale orario");
  assert.match(ambiguo.avviso, /quale orario/i);

  const perOra = sceltaStudio("solo giovedì alle 15", azioni);
  assert.deepEqual(perOra, { conferma: 1 });

  const soloOra = sceltaStudio("alle 9", azioni);
  assert.deepEqual(soloOra, { conferma: 0 });

  const perPos = sceltaStudio("solo la seconda", azioni);
  assert.deepEqual(perPos, { conferma: 1 });
});

test("C08: un gettone di conferma scaduto viene sempre rifiutato", async () => {
  const secret = "segreto-c08";
  const now = Date.parse("2026-12-24T10:00:00Z");
  const tok = await signAction(secret, { kind: "studio_conferma" }, { now, ttlMs: 60_000, userId: "prova" });
  assert.ok(await verifyAction(secret, tok, { now: now + 30_000, userId: "prova" }));
  assert.equal(await verifyAction(secret, tok, { now: now + 61_000, userId: "prova" }), null);
});

test("C09: anticipo appello Fisica di 3 giorni con 5x90 min, domenica libera, calendario esterno e conflitto al ripristino", () => {
  const adesso = Date.parse("2027-01-04T08:00:00+01:00"); // lunedì
  const uni = { exams: [{ subject: "Fisica", date: "2027-01-13" }] }; // mercoledì → anticipato a domenica 2027-01-10
  const propri = [
    { id: "s1", title: "Studio · Fisica", source: "studio-jarvis", start: "2027-01-10T09:00:00+01:00", end: "2027-01-10T10:30:00+01:00", createdAt: "2027-01-01T08:00:00Z" },
    { id: "s2", title: "Studio · Fisica", source: "studio-jarvis", start: "2027-01-11T09:00:00+01:00", end: "2027-01-11T10:30:00+01:00", createdAt: "2027-01-01T08:00:00Z" },
    { id: "s3", title: "Studio · Fisica", source: "studio-jarvis", start: "2027-01-11T14:00:00+01:00", end: "2027-01-11T15:30:00+01:00", createdAt: "2027-01-01T08:00:00Z" },
    { id: "s4", title: "Studio · Fisica", source: "studio-jarvis", start: "2027-01-12T09:00:00+01:00", end: "2027-01-12T10:30:00+01:00", createdAt: "2027-01-01T08:00:00Z" },
    { id: "s5", title: "Studio · Fisica", source: "studio-jarvis", start: "2027-01-12T14:00:00+01:00", end: "2027-01-12T15:30:00+01:00", createdAt: "2027-01-01T08:00:00Z", appleEventUrl: "https://icloud.example/ev5" },
  ];
  const dati = { adesso, uni, propri, cal: { events: [] } };

  const { quadro, modifiche } = pianoAppello(dati, { materia: "Fisica", anticipoGiorni: 3, domenicaLibera: true });
  assert.equal(quadro.originale, "2027-01-13");
  assert.equal(quadro.nuova, "2027-01-10");
  assert.equal(quadro.spostamenti.length, 5);
  assert.equal(quadro.minutiMancanti, 0);
  // La sessione collegata ad Apple è marcata collegata:true e bloccata da spostamentoValido
  const modApple = modifiche.find((m) => m.prima.id === "s5");
  assert.equal(modApple.collegata, true);
  assert.equal(spostamentoValido(dati, { ...modApple, materia: "Fisica", originale: "2027-01-13", nuova: "2027-01-10" }, false), false);

  // Conflitto sopraggiunto al ripristino: la fascia originale è stata occupata → ripristino rifiutato
  const mod1 = modifiche[0];
  const datiDopoSpostamento = {
    ...dati,
    propri: [
      ...propri.filter((e) => e.id !== mod1.prima.id),
      { ...mod1.prima, start: mod1.dopo.start, end: mod1.dopo.end },
      { id: "conflitto", title: "Visita", source: "app", start: mod1.prima.start, end: mod1.prima.end, createdAt: "2027-01-04T09:00:00Z" },
    ],
  };
  assert.equal(
    spostamentoValido(datiDopoSpostamento, { prima: { ...mod1.prima, start: mod1.dopo.start, end: mod1.dopo.end }, dopo: { start: mod1.prima.start, end: mod1.prima.end }, materia: "Fisica", originale: "2027-01-13", nuova: "2027-01-10" }, true),
    false,
    "il ripristino deve fermarsi se nel frattempo è comparso un conflitto"
  );
});
