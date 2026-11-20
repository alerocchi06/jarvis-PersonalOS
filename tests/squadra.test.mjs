import { test } from "node:test";
import assert from "node:assert/strict";
import { squadraPer, MAX_SQUADRA } from "../lib/squadra.js";

test("una domanda che attraversa più mondi diventa una squadra", () => {
  const t = squadraPer("Cosa ho in agenda domani e che tempo farà?");
  assert.ok(t.includes("pianificatore") && t.includes("ricerca"), String(t));
  const u = squadraPer("Ho esami questa settimana e mi ha scritto qualcuno dalla segreteria?");
  assert.ok(u.includes("universita") && u.includes("posta"), String(u));
});

test("'organizzami il weekend' chiama agenda e ricerca anche senza nominarle", () => {
  const t = squadraPer("Organizzami il weekend");
  assert.deepEqual([...t].sort(), ["pianificatore", "ricerca"]);
});

test("una domanda di un solo mondo, con soldi, o vuota non è una squadra", () => {
  assert.equal(squadraPer("Quando gioca la mia squadra?"), null);
  assert.equal(squadraPer("Cosa ho in agenda domani?"), null);
  assert.equal(squadraPer("Quanto ho speso domani e che tempo farà?"), null);
  assert.equal(squadraPer("Organizza la serata e dimmi quanto costa, ho 50 euro"), null);
  assert.equal(squadraPer(""), null);
  assert.equal(squadraPer(undefined), null);
});

test("la squadra non supera il massimo e non include Generale, Esecutore o Finanze", () => {
  const t = squadraPer("Organizza la giornata: agenda, mail, esami, peso, libri, compleanni e partita della Inter");
  assert.ok(t.length <= MAX_SQUADRA);
  for (const x of ["generale", "operativo", "finanze"]) assert.equal(t.includes(x), false);
});
