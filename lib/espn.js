// Solo server. Dati delle partite da ESPN (indirizzi pubblici, senza chiave):
// più affidabili della chiave gratuita condivisa di TheSportsDB, che spesso
// risponde "servizio non disponibile" o non risponde affatto. Restituisce le
// stesse forme usate dalla scheda Sport (vedi mapEvent in lib/sportsdb.js).
// Copre i cinque campionati principali; per altre squadre torna null e la
// scheda ricade sulla fonte di prima.
import { getTimezone } from "@/lib/date";

const BASE = "https://site.api.espn.com/apis";
const LEAGUES = [
  { code: "ita.1", label: "Italian Serie A", match: /ital|serie a/i },
  { code: "eng.1", label: "English Premier League", match: /english|premier/i },
  { code: "esp.1", label: "Spanish La Liga", match: /spanish|la liga/i },
  { code: "ger.1", label: "German Bundesliga", match: /german|bundesliga/i },
  { code: "fra.1", label: "French Ligue 1", match: /french|ligue 1/i },
];

function teamLogos(t) {
  const list = Array.isArray(t?.logos) ? t.logos : [];
  const light = list.find((l) => Array.isArray(l?.rel) && l.rel.includes("default"))?.href || list[0]?.href || t?.logo || null;
  const dark = list.find((l) => Array.isArray(l?.rel) && l.rel.includes("dark"))?.href || light;
  return { badge: light, badgeDark: dark };
}

async function getJson(url) {
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(`ESPN ${res.status} su ${url}`);
  return res.json();
}

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
const teamCache = new Map();
let leagueTeamsCache = { at: 0, list: [] };

export async function searchEspnTeams(query) {
  const q = norm(query);
  if (!q) return [];
  if (!leagueTeamsCache.list.length || Date.now() - leagueTeamsCache.at > 6 * 3600 * 1000) {
    const settled = await Promise.allSettled(
      LEAGUES.map(async (l) => {
        const data = await getJson(`${BASE}/site/v2/sports/soccer/${l.code}/teams`);
        return (data?.sports?.[0]?.leagues?.[0]?.teams || []).map((entry) => {
          const t = entry.team;
          const { badge, badgeDark } = teamLogos(t);
          return {
            id: `espn-${l.code}-${t.id}`,
            name: t.displayName,
            altNames: [t.displayName, t.shortDisplayName, t.location, t.name].map(norm).filter(Boolean),
            league: l.label,
            leagueId: l.code,
            sport: "Soccer",
            badge,
            badgeDark,
          };
        });
      })
    );
    const all = settled.filter((r) => r.status === "fulfilled").flatMap((r) => r.value);
    if (all.length) leagueTeamsCache = { at: Date.now(), list: all };
  }
  return leagueTeamsCache.list
    .filter((t) => t.altNames.some((n) => n === q || n.includes(q) || q.includes(n)))
    .slice(0, 12)
    .map(({ altNames, ...rest }) => rest);
}

async function findTeam(name, leagueName) {
  const key = `${norm(name)}|${norm(leagueName)}`;
  if (teamCache.has(key)) return teamCache.get(key);
  const ordered = [...LEAGUES].sort((a, b) => Number(Boolean(leagueName && b.match.test(leagueName))) - Number(Boolean(leagueName && a.match.test(leagueName))));
  const wanted = norm(name);
  for (const league of ordered) {
    try {
      const data = await getJson(`${BASE}/site/v2/sports/soccer/${league.code}/teams`);
      const teams = data?.sports?.[0]?.leagues?.[0]?.teams || [];
      const hit = teams.map((t) => t.team).find((t) => {
        const names = [t.displayName, t.shortDisplayName, t.location, t.name].map(norm);
        return names.some((n) => n && (n === wanted || wanted.includes(n) || n.includes(wanted)));
      });
      if (hit) {
        const { badge, badgeDark } = teamLogos(hit);
        const found = { league: league.code, teamId: hit.id, name: hit.displayName, badge, badgeDark };
        teamCache.set(key, found);
        return found;
      }
    } catch {
      // un campionato che non risponde non ferma la ricerca negli altri
    }
  }
  return null;
}

// Data e ora come le mostra la scheda (ora locale, non UTC): la scheda le
// legge come "locali" senza altre conversioni.
function localParts(iso) {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: getTimezone(),
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).format(d);
  const [date, time] = parts.split(" ");
  return { date, time };
}

function mapEspnEvent(e, leagueLabel) {
  const comp = e.competitions?.[0];
  if (!comp) return null;
  const home = comp.competitors.find((c) => c.homeAway === "home");
  const away = comp.competitors.find((c) => c.homeAway === "away");
  if (!home || !away) return null;
  const done = comp.status?.type?.completed === true;
  const score = (c) => (done && c.score != null ? String(c.score.displayValue ?? c.score.value ?? c.score) : null);
  const homeLogos = teamLogos(home.team);
  const awayLogos = teamLogos(away.team);
  const { date, time } = localParts(e.date);
  return {
    id: e.id,
    date,
    time,
    home: home.team.displayName,
    away: away.team.displayName,
    homeBadge: homeLogos.badge,
    homeBadgeDark: homeLogos.badgeDark,
    awayBadge: awayLogos.badge,
    awayBadgeDark: awayLogos.badgeDark,
    homeScore: score(home),
    awayScore: score(away),
    league: leagueLabel,
    round: null,
    season: e.season?.displayName || null,
    _done: done,
    _ts: new Date(e.date).getTime(),
  };
}

const strip = ({ _done, _ts, ...rest }) => rest;

// Le partite cambiano ogni tanto, non a ogni apertura: cinque minuti di
// memoria sul server (condivisa tra le richieste della stessa istanza) tolgono
// mezzo secondo di attesa da quasi ogni apertura della Home.
const SNAPSHOT_TTL_MS = 5 * 60 * 1000;
const snapshotCache = new Map();

export async function getEspnTeamSnapshot(args) {
  const key = `${norm(args.teamName)}|${norm(args.leagueName)}`;
  const hit = snapshotCache.get(key);
  if (hit && Date.now() - hit.at < SNAPSHOT_TTL_MS) return hit.data;
  const data = await fetchEspnTeamSnapshot(args);
  if (data) snapshotCache.set(key, { at: Date.now(), data });
  return data;
}

async function fetchEspnTeamSnapshot({ teamName, leagueName }) {
  const found = await findTeam(teamName, leagueName);
  if (!found) return null;
  const { league, teamId } = found;

  // Due letture: senza "fixture" ESPN dà solo le partite già giocate, con
  // "fixture=true" solo quelle ancora da giocare.
  const [playedRes, fixturesRes, standingsRes] = await Promise.allSettled([
    getJson(`${BASE}/site/v2/sports/soccer/${league}/teams/${teamId}/schedule`),
    getJson(`${BASE}/site/v2/sports/soccer/${league}/teams/${teamId}/schedule?fixture=true`),
    getJson(`${BASE}/v2/sports/soccer/${league}/standings`),
  ]);
  if (playedRes.status !== "fulfilled" && fixturesRes.status !== "fulfilled") throw playedRes.reason;
  const rawEvents = [
    ...(playedRes.status === "fulfilled" ? playedRes.value.events || [] : []),
    ...(fixturesRes.status === "fulfilled" ? fixturesRes.value.events || [] : []),
  ];
  const seenIds = new Set();
  const uniqueEvents = rawEvents.filter((e) => (seenIds.has(e.id) ? false : (seenIds.add(e.id), true)));

  const leagueLabel = standingsRes.status === "fulfilled" ? (standingsRes.value?.children?.[0]?.name || "").replace(/^\d{4}-\d{4}\s*/, "") : leagueName;
  const events = uniqueEvents.map((e) => mapEspnEvent(e, leagueLabel || leagueName)).filter(Boolean).sort((a, b) => a._ts - b._ts);
  const played = events.filter((e) => e._done);
  const future = events.filter((e) => !e._done && e._ts > Date.now() - 3 * 3600 * 1000);
  const next = future[0] || null;
  const last = played[played.length - 1] || null;

  let table = [];
  if (standingsRes.status === "fulfilled") {
    const entries = standingsRes.value?.children?.[0]?.standings?.entries || [];
    const stat = (e, n) => Number((e.stats || []).find((s) => s.name === n)?.value);
    table = entries
      .map((e) => ({ rank: stat(e, "rank"), team: e.team.displayName, played: stat(e, "gamesPlayed"), points: stat(e, "points"), goalDiff: stat(e, "pointDifferential") }))
      .sort((a, b) => a.rank - b.rank);
  }

  // Le altre partite della stessa giornata: quelle del campionato nei giorni
  // attorno alla prossima, senza quella della squadra seguita.
  let round = [];
  if (next) {
    try {
      // L'intervallo di date a volte dà errore: una richiesta per giorno,
      // dal giorno prima a due dopo, tutte insieme.
      const day = (offset) => new Date(next._ts + offset * 86400000).toISOString().slice(0, 10).replace(/-/g, "");
      const days = await Promise.allSettled([-1, 0, 1, 2].map((o) => getJson(`${BASE}/site/v2/sports/soccer/${league}/scoreboard?dates=${day(o)}`)));
      const seenRound = new Set();
      const roundEvents = days
        .filter((r) => r.status === "fulfilled")
        .flatMap((r) => r.value.events || [])
        .filter((e) => (seenRound.has(e.id) ? false : (seenRound.add(e.id), true)));
      round = roundEvents
        .map((e) => mapEspnEvent(e, leagueLabel || leagueName))
        .filter(Boolean)
        .filter((e) => e.id !== next.id && norm(e.home) !== norm(found.name) && norm(e.away) !== norm(found.name))
        .sort((a, b) => a._ts - b._ts)
        .map(strip);
    } catch (error) {
      console.error("sport (ESPN): altre partite del turno non raggiungibili:", error);
    }
  }

  return {
    teamBadge: found.badge,
    teamBadgeDark: found.badgeDark,
    next: next ? strip(next) : null,
    last: last ? strip(last) : null,
    round,
    table,
    recent: played.slice(-5).reverse().map(strip),
    upcoming: future.slice(0, 5).map(strip),
  };
}
