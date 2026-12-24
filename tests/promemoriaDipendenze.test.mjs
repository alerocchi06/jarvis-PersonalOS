// Prove delle dipendenze automatiche tra eventi e promemoria (prima/dopo, sposta a cascata, cancella a cascata).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calcolaPromemoria,
  codificaSourcePromemoria,
  decodificaSourcePromemoria,
  calcolaAggiornamentiDipendenti,
  promemoriaDaInviare,
} from "../lib/promemoriaTemporale.js";

test("supporta promemoria sia 'prima' sia 'dopo' un evento e codifica la dipendenza in source", () => {
  const adessoMs = Date.parse("2026-12-24T10:00:00+01:00");
  const eventi = [{ id: "ev-patente", title: "Lezione di guida moto", start: "2026-12-28T15:00:00+01:00" }];

  const prima = calcolaPromemoria("ricordami 1 ora prima della lezione della patente di pagare le lezioni", { eventi, adessoMs });
  assert.equal(prima.ok, true);
  assert.equal(prima.source, "promemoria:ev-patente:-60");
  assert.deepEqual(decodificaSourcePromemoria(prima.source), { parentId: "ev-patente", offsetMinuti: -60 });

  const dopo = calcolaPromemoria("ricordami 30 minuti dopo la lezione della patente di scrivere all'istruttore", { eventi, adessoMs });
  assert.equal(dopo.ok, true);
  assert.equal(dopo.source, "promemoria:ev-patente:30");
  assert.equal(Date.parse(dopo.startIso), Date.parse("2026-12-28T15:30:00+01:00"));
});

test("spostare un evento sposta automaticamente i promemoria dipendenti; cancellarlo li rimuove senza toccare gli altri", () => {
  const appuntamenti = [
    { id: "p-prima", source: codificaSourcePromemoria("ev-patente", -60), start: "2026-12-28T14:00:00+01:00" },
    { id: "p-dopo", source: codificaSourcePromemoria("ev-patente", 30), start: "2026-12-28T15:30:00+01:00" },
    { id: "p-indip", source: "promemoria", start: "2026-12-28T12:00:00+01:00" },
    { id: "p-altro", source: codificaSourcePromemoria("ev-altro", -60), start: "2026-12-29T09:00:00+01:00" },
  ];

  // Sposto la lezione dalle 15:00 alle 17:00 → i due promemoria diventano 16:00 e 17:30
  const sposta = calcolaAggiornamentiDipendenti(appuntamenti, {
    parentId: "ev-patente",
    azione: "sposta",
    nuovoStartIso: "2026-12-28T17:00:00+01:00",
  });
  assert.equal(sposta.daSpostare.length, 2);
  assert.equal(Date.parse(sposta.daSpostare[0].start), Date.parse("2026-12-28T16:00:00+01:00"));
  assert.equal(Date.parse(sposta.daSpostare[1].start), Date.parse("2026-12-28T17:30:00+01:00"));

  // Cancello la lezione → rimossi solo i due promemoria dipendenti
  const canc = calcolaAggiornamentiDipendenti(appuntamenti, { parentId: "ev-patente", azione: "cancella" });
  assert.deepEqual(canc.daCancellare, ["p-prima", "p-dopo"]);

  // promemoriaDaInviare riconosce anche i promemoria dipendenti (source con prefisso promemoria:)
  const scaduti = promemoriaDaInviare(appuntamenti, new Set(), Date.parse("2026-12-28T14:05:00+01:00"));
  assert.equal(scaduti.length, 1);
  assert.equal(scaduti[0].id, "p-prima");
});
