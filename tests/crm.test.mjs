import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fmtClock, groupByPerson, lastActivityByPerson, fmtSilence, checklistItems,
  dependsOnFrom, noteWithDependsOn, timeInfoFrom, noteWithTimeInfo,
  birthdayDateInYear, daysUntilBirthday, groupByProject, cardClassName,
} from "../lib/crmHelpers.js";

test("il timer del focus si scrive mm:ss", () => {
  assert.equal(fmtClock(0), "00:00");
  assert.equal(fmtClock(65), "01:05");
  assert.equal(fmtClock(25 * 60), "25:00");
});

test("i task si raggruppano per persona, senza persona sotto il trattino", () => {
  const g = groupByPerson([{ persona: "Marco", id: 1 }, { id: 2 }, { persona: "Marco", id: 3 }]);
  assert.deepEqual(g.map(([k, v]) => [k, v.length]), [["Marco", 2], ["—", 1]]);
});

test("l'ultima attività di una persona è la data più recente fra creato e completato", () => {
  const m = lastActivityByPerson([
    { persona: "Anna", createdAt: "2026-01-01" },
    { persona: "Anna", createdAt: "2026-01-02", completedAt: "2026-03-05" },
    { createdAt: "2026-09-09" },
  ]);
  assert.equal(m.get("Anna"), "2026-03-05");
  assert.equal(m.size, 1);
});

test("da quanto non senti una persona, in parole", () => {
  const ago = (d) => new Date(Date.now() - d * 86400000 - 3600000).toISOString();
  assert.equal(fmtSilence(null), null);
  assert.equal(fmtSilence(new Date().toISOString()), "oggi");
  assert.equal(fmtSilence(ago(1)), "ieri");
  assert.equal(fmtSilence(ago(12)), "12 giorni fa");
  assert.equal(fmtSilence(ago(60)), "2 mesi fa");
});

test("la lista nelle note: voci, spunte e righe vuote", () => {
  const items = checklistItems("intro\n- [ ] uno\n- [x] due\n* tre\n- \n- [X] quattro");
  assert.deepEqual(items.map((i) => [i.text, i.done]), [["uno", false], ["due", true], ["tre", false], ["quattro", true]]);
  assert.deepEqual(checklistItems(null), []);
});

test("'dopo' si legge e si riscrive nella nota senza duplicarsi", () => {
  assert.equal(dependsOnFrom("⛓ dopo: pagare la bolletta\naltro"), "pagare la bolletta");
  assert.equal(dependsOnFrom("niente"), "");
  const n1 = noteWithDependsOn("testo", "A");
  assert.equal(n1, "⛓ dopo: A\ntesto");
  assert.equal(noteWithDependsOn(n1, "B"), "⛓ dopo: B\ntesto");
  assert.equal(noteWithDependsOn(n1, "  "), "testo");
});

test("stima e tempo reale si leggono e si riscrivono nella nota", () => {
  assert.deepEqual(timeInfoFrom("⏱ stima: 30min · reale: 45min\nx"), { estimate: 30, actual: 45 });
  assert.deepEqual(timeInfoFrom("⏱ stima: 20min"), { estimate: 20, actual: 0 });
  assert.equal(timeInfoFrom("niente"), null);
  assert.equal(noteWithTimeInfo("x", { estimate: 15, actual: 0 }), "⏱ stima: 15min\nx");
  assert.equal(noteWithTimeInfo("⏱ stima: 15min\nx", { estimate: 0, actual: 0 }), "x");
});

test("un compleanno il 29 febbraio, in un anno non bisestile, cade il 28", () => {
  assert.equal(birthdayDateInYear(2027, 2, 29).getDate(), 28);
  assert.equal(birthdayDateInYear(2027, 2, 29).getMonth(), 1);
  assert.equal(birthdayDateInYear(2028, 2, 29).getDate(), 29);
});

test("i giorni al prossimo compleanno: oggi è 0, ieri quasi un anno", () => {
  const t = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const oggi = `1990-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
  assert.equal(daysUntilBirthday(oggi), 0);
  const ieri = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1);
  const d = daysUntilBirthday(`1990-${pad(ieri.getMonth() + 1)}-${pad(ieri.getDate())}`);
  assert.ok(d >= 363 && d <= 365, String(d));
  assert.equal(daysUntilBirthday(null), null);
});

test("i progetti contano fatti e totali, con i task aperti sotto", () => {
  const all = [
    { progetto: "Casa", completedAt: "2026-01-01" },
    { progetto: "Casa" },
    { progetto: "Alfa" },
    { nome: "senza progetto" },
  ];
  const g = groupByProject(all, all.filter((t) => !t.completedAt));
  assert.deepEqual(g.map(([k]) => k), ["Alfa", "Casa"]);
  const casa = g.find(([k]) => k === "Casa")[1];
  assert.equal(casa.total, 2);
  assert.equal(casa.done, 1);
  assert.equal(casa.open.length, 1);
});

test("la temperatura di un task sceglie la classe della card", () => {
  assert.equal(cardClassName({ temperatura: "caldo" }), "crm-card temp-hot");
  assert.equal(cardClassName({ temperatura: "boh" }), "crm-card temp-cold");
  assert.equal(cardClassName({}), "crm-card temp-cold");
});
