// Calendario, risultati e classifiche di Formula 1 per la scheda F1 —
// jolpica-f1 (erede comunitario di Ergast, chiuso nel 2024): gratuita,
// senza chiave, e a differenza di TheSportsDB (già in uso per il calcio,
// vedi lib/sportsdb.js) ha il calendario stagionale completo, non solo
// qualche prova libera — verificato dal vivo: 23 gare per il 2026, non 5.
import { costruisciSessioni } from "@/lib/f1Weekend";
const BASE = "https://api.jolpi.ca/ergast/f1";

// Calendario e classifiche cambiano una volta a gara: dieci minuti di memoria
// sul server evitano di richiamare il servizio a ogni apertura.
const F1_TTL_MS = 10 * 60 * 1000;
const f1Cache = new Map();

async function getJson(path) {
  const hit = f1Cache.get(path);
  if (hit && Date.now() - hit.at < F1_TTL_MS) return hit.data;
  const res = await fetch(`${BASE}${path}`, { cache: "no-store", signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(`F1: richiesta fallita (${res.status})`);
  const data = await res.json();
  f1Cache.set(path, { at: Date.now(), data });
  return data;
}

function mapRace(r) {
  return {
    sessioni: costruisciSessioni(r),
    round: Number(r.round),
    name: r.raceName,
    circuit: r.Circuit?.circuitName || null,
    country: r.Circuit?.Location?.country || null,
    date: r.date,
    time: r.time || null,
  };
}

// Le scuderie della stagione corrente — stessa risposta della classifica
// costruttori, nessuna chiamata in più: la lista da cercare è comunque
// solo una decina di nomi, non serve un endpoint di ricerca a parte.
export async function searchConstructors(query) {
  const list = await getConstructorStandings();
  const q = (query || "").trim().toLowerCase();
  return list.filter((c) => !q || c.name.toLowerCase().includes(q));
}

// I piloti attuali di una scuderia — per mostrarli nella scheda insieme
// alla classifica, non solo il nome della scuderia da sola.
export async function getTeamDrivers(constructorId) {
  const list = await getDriverStandings();
  return list.filter((d) => d.constructorId === constructorId);
}

export async function getSeasonRaces() {
  const data = await getJson("/current.json");
  return (data?.MRData?.RaceTable?.Races || []).map(mapRace);
}

export async function getNextRace() {
  const races = await getSeasonRaces();
  const now = Date.now();
  return races.find((r) => new Date(`${r.date}T${r.time || "23:59:59Z"}`).getTime() >= now) || null;
}

export async function getLastRaceResult() {
  const data = await getJson("/current/last/results.json");
  const race = data?.MRData?.RaceTable?.Races?.[0];
  if (!race) return null;
  return {
    name: race.raceName,
    date: race.date,
    podium: (race.Results || []).slice(0, 3).map((r) => ({
      position: Number(r.position),
      driverId: r.Driver.driverId,
      driver: `${r.Driver.givenName} ${r.Driver.familyName}`,
      constructor: r.Constructor.name,
      constructorId: r.Constructor.constructorId,
    })),
  };
}

export async function getDriverStandings() {
  const data = await getJson("/current/driverStandings.json");
  const list = data?.MRData?.StandingsTable?.StandingsLists?.[0]?.DriverStandings || [];
  return list.map((d) => ({
    position: Number(d.position),
    points: Number(d.points),
    driverId: d.Driver.driverId,
    name: `${d.Driver.givenName} ${d.Driver.familyName}`,
    constructor: d.Constructors[0]?.name || null,
    constructorId: d.Constructors[0]?.constructorId || null,
  }));
}

export async function getConstructorStandings() {
  const data = await getJson("/current/constructorStandings.json");
  const list = data?.MRData?.StandingsTable?.StandingsLists?.[0]?.ConstructorStandings || [];
  return list.map((c) => ({
    position: Number(c.position),
    points: Number(c.points),
    constructorId: c.Constructor.constructorId,
    name: c.Constructor.name,
  }));
}
