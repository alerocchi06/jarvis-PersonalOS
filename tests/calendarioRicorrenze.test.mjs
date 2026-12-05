import { test } from "node:test";
import assert from "node:assert/strict";
import ICAL from "ical.js";
import { perOgniRipetizione } from "../lib/calendarioRicorrenze.js";

const ics = (dtstart, rrule) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:x\r\nDTSTART:${dtstart}\r\nDTEND:${dtstart.replace(/T(\d\d)/, (m, h) => `T${String(Number(h) + 1).padStart(2, "0")}`)}\r\nRRULE:${rrule}\r\nSUMMARY:Palestra\r\nEND:VEVENT\r\nEND:VCALENDAR`;
const conta = (testo, da, a) => {
  const ev = new ICAL.Event(new ICAL.Component(ICAL.parse(testo)).getFirstSubcomponent("vevent"));
  const date = [];
  perOgniRipetizione(ev, ICAL.Time.fromJSDate(new Date(da), true), ICAL.Time.fromJSDate(new Date(a), true), (n) => date.push(n.toJSDate().toISOString().slice(0, 10)));
  return date;
};

test("un evento giornaliero iniziato due anni fa compare ancora oggi (prima il tetto di 500 si esauriva nel passato)", () => {
  const d = conta(ics("20241201T070000Z", "FREQ=DAILY"), "2026-12-01T00:00:00Z", "2026-12-07T23:59:59Z");
  assert.equal(d.length, 7);
  assert.equal(d[0], "2026-12-01");
});

test("una regola senza fine si ferma alla finestra", () => {
  assert.equal(conta(ics("20261201T070000Z", "FREQ=HOURLY"), "2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z").length, 18);   // dalle 7 alle 23 più la mezzanotte, che è il confine (incluso)
});
