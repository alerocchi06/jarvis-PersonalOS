"use client";

import { useEffect, useState } from "react";
import { cachedFetch } from "@/lib/fetchCache";
import { readHiddenCards } from "@/lib/hiddenCards";

// Le prossime partite della squadra seguita e la prossima gara di F1 come impegni
// del calendario e della giornata — solo da vedere (niente id: non si
// possono eliminare né allegare), così "Si sovrappone a un altro impegno"
// avvisa se la partita cade su una lezione. Stessi dati e stessa cache
// delle schede Sport e F1: nessuna lettura in più. Rispetta la scheda nascosta.
const HAS_F1 = true;
const MATCH_MINUTES = 120;

function asEvent(title, calendar, startDate) {
  if (Number.isNaN(startDate.getTime())) return null;
  return {
    title,
    calendar,
    allDay: false,
    start: startDate.toISOString(),
    end: new Date(startDate.getTime() + MATCH_MINUTES * 60000).toISOString(),
  };
}

export function useSportEvents() {
  const [events, setEvents] = useState([]);
  useEffect(() => {
    let cancelled = false;
    const hidden = readHiddenCards();
    const wantSport = !hidden.includes("sport");
    const wantF1 = HAS_F1 && !hidden.includes("f1");
    Promise.allSettled([
      wantSport ? cachedFetch("/api/sport", { ttlMs: 1800000 }) : Promise.resolve(null),
      wantF1 ? cachedFetch("/api/f1", { ttlMs: 1800000 }) : Promise.resolve(null),
    ]).then(([sport, f1]) => {
      if (cancelled) return;
      const out = [];
      const matches = sport.status === "fulfilled" && sport.value ? [sport.value.next, ...(sport.value.upcoming || [])] : [];
      const seen = new Set();
      for (const m of matches) {
        if (!m || !m.date || !m.time || seen.has(m.id || `${m.date}${m.home}`)) continue;
        seen.add(m.id || `${m.date}${m.home}`);
        // data e ora arrivano già locali (vedi lib/espn.js, localParts)
        const e = asEvent(`${m.home} – ${m.away}`, "Sport", new Date(`${m.date}T${String(m.time).slice(0, 8)}`));
        if (e) out.push(e);
      }
      const race = f1 && f1.status === "fulfilled" ? f1.value?.next : null;
      if (race?.date) {
        const e = asEvent(`F1 · ${race.name}`, "F1", new Date(`${race.date}T${race.time || "12:00:00Z"}`));
        if (e) out.push(e);
      }
      setEvents(out);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return events;
}
