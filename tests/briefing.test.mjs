import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDayBriefing, buildPodcastBriefing } from "../lib/briefing.js";

test("buildDayBriefing e buildPodcastBriefing compongono un riepilogo pulito con prossimo esame vicino", () => {
  const now = new Date("2026-12-12T08:00:00+01:00");
  const base = buildDayBriefing({
    now,
    name: "Mario",
    events: [{ title: "Lezione Analisi", start: "2026-12-12T10:00:00+01:00", end: "2026-12-12T12:00:00+01:00" }],
    tasks: [{ title: "Ripassare limiti", fascia: "oggi" }],
    weather: { temp: 10, label: "sereno" },
  });
  assert.match(base, /Buongiorno Mario/);
  assert.match(base, /Lezione Analisi alle 10:00/);
  assert.match(base, /Ripassare limiti/);

  const pod = buildPodcastBriefing({
    now,
    name: "Mario",
    events: [],
    tasks: [],
    exams: [{ subject: "Fisica 1", date: "2026-12-17" }],
  });
  assert.match(pod, /Prossimo esame: Fisica 1 tra 5 giorni\./);

  const lontano = buildPodcastBriefing({
    now,
    events: [],
    tasks: [],
    exams: [{ subject: "Informatica", date: "2027-02-10" }],
  });
  assert.equal(lontano.includes("Informatica"), false);

  const conVolo = buildPodcastBriefing({
    now: new Date("2026-12-14T08:00:00+01:00"),
    name: "Mario",
    events: [],
    tasks: [],
    flights: [
      { compagnia: "Wizz Air", numeroVolo: "W4 6803", destinazione: "Roma Fiumicino", data: "2026-12-14", ora: "18:00", terminal: "Terminal 1" },
      { compagnia: "Wizz Air", numeroVolo: "W4 6802", destinazione: "Milano", data: "2027-01-10", ora: "08:15", terminal: "Terminal 1" },
    ],
  });
  assert.match(conVolo, /Volo oggi alle 18:00: Wizz Air W4 6803 per Roma Fiumicino, Terminal 1\./);
  assert.equal(conVolo.includes("W4 6802"), false); // volo lontano non appesantisce il podcast del mattino
});
