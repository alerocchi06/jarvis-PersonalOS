// Risultati e calendario per la scheda Sport — TheSportsDB, chiave di
// prova pubblica ("3"): nessuna registrazione, pensata apposta per
// progetti piccoli come questo.
const BASE = "https://www.thesportsdb.com/api/v1/json/3";

export async function searchTeams(query) {
  const res = await fetch(`${BASE}/searchteams.php?t=${encodeURIComponent(query)}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  const data = await res.json();
  return (data.teams || []).map((t) => ({
    id: t.idTeam,
    name: t.strTeam,
    league: t.strLeague,
    leagueId: t.idLeague,
    sport: t.strSport,
    badge: t.strBadge,
  }));
}

function mapEvent(e) {
  return {
    id: e.idEvent,
    date: e.dateEvent,
    time: e.strTime,
    home: e.strHomeTeam,
    away: e.strAwayTeam,
    homeBadge: e.strHomeTeamBadge,
    awayBadge: e.strAwayTeamBadge,
    homeScore: e.intHomeScore,
    awayScore: e.intAwayScore,
    league: e.strLeague,
    round: e.intRound,
    season: e.strSeason,
  };
}

// Promise.allSettled, non Promise.all: verificato dal vivo (settembre
// 2026, log di produzione) che la chiave di prova condivisa può
// rispondere con una pagina di errore HTML invece che JSON su una sola
// delle due chiamate (rate limit) — con Promise.all quell'unico
// intoppo faceva perdere sia "prossima partita" sia "ultima partita"
// insieme, anche quando l'altra chiamata era andata a buon fine.
export async function getTeamFixtures(teamId) {
  const [nextResult, lastResult] = await Promise.allSettled([
    fetch(`${BASE}/eventsnext.php?id=${teamId}`, { cache: "no-store", signal: AbortSignal.timeout(6000) }).then((r) => r.json()),
    fetch(`${BASE}/eventslast.php?id=${teamId}`, { cache: "no-store", signal: AbortSignal.timeout(6000) }).then((r) => r.json()),
  ]);
  const nextEvents = nextResult.status === "fulfilled" ? (nextResult.value.events || []) : [];
  const next = nextEvents[0] || null;
  const last = lastResult.status === "fulfilled" ? (lastResult.value.results || [])[0] : null;
  if (nextResult.status === "rejected") console.error("sport: prossima partita non raggiungibile:", nextResult.reason);
  if (lastResult.status === "rejected") console.error("sport: ultima partita non raggiungibile:", lastResult.reason);
  // Le ultime cinque giocate (dalla più recente): servono alla strisciata
  // V/N/P nella scheda — stessa risposta di eventslast.php, nessuna
  // chiamata in più.
  const recent = (lastResult.status === "fulfilled" ? (lastResult.value.results || []) : [])
    .slice(0, 5)
    .map(mapEvent);
  // Il calendario delle prossime partite (item 45), non solo la prossima
  // singola — stessa risposta di eventsnext.php di "next", nessuna
  // chiamata in più: la fonte gratuita ne dà già fino a 5-15 insieme.
  const upcoming = nextEvents.slice(0, 5).map(mapEvent);
  return {
    next: next ? mapEvent(next) : null,
    last: last ? mapEvent(last) : null,
    recent,
    upcoming,
  };
}

// Tutte le partite della stessa giornata di campionato (stesso girone,
// stesso turno) — non solo quelle della squadra che segui. La copertura
// dipende dalla fonte gratuita: a volte mancano partite di un turno,
// niente da correggere lato nostro.
export async function getRoundFixtures(leagueId, round, season) {
  if (!leagueId || !round || !season) return [];
  const url = `${BASE}/eventsround.php?id=${leagueId}&r=${round}&s=${encodeURIComponent(season)}`;
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  const data = await res.json();
  return (data.events || []).map(mapEvent).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
}

// Le prossime partite in programma nel campionato, qualunque squadra —
// stessa idea di getLeaguePastEvents ma in avanti: copre lo stesso buco
// di eventsround.php da un'altra direzione quando un turno risulta
// incompleto (partite mancanti, segnalato dall'utente).
export async function getLeagueNextEvents(leagueId) {
  if (!leagueId) return [];
  const res = await fetch(`${BASE}/eventsnextleague.php?id=${leagueId}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  const data = await res.json();
  return (data.events || []).map(mapEvent);
}

// Le partite più recenti giocate nel campionato, qualunque squadra —
// verificato dal vivo (settembre 2026) che questa via si aggiorna prima di
// eventslast.php (per singola squadra) e persino di eventsround.php (per
// turno): a volte una partita di ieri sera compare solo qui. Copre lo
// stesso buco da un'altra direzione, non lo sostituisce — le tre fonti
// insieme (eventslast, eventsround, questa) si compensano a vicenda.
export async function getLeaguePastEvents(leagueId) {
  if (!leagueId) return [];
  const res = await fetch(`${BASE}/eventspastleague.php?id=${leagueId}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  const data = await res.json();
  return (data.events || []).map(mapEvent);
}

// Classifica del campionato per la stagione data — la chiave gratuita ne
// restituisce solo le prime posizioni (in pratica cinque). Vuota se il
// servizio non risponde o la stagione non è quella giusta.
export async function getLeagueTable(leagueId, season) {
  if (!leagueId || !season) return [];
  const res = await fetch(`${BASE}/lookuptable.php?l=${leagueId}&s=${encodeURIComponent(season)}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  const data = await res.json();
  return (data.table || []).map((row) => ({
    rank: Number(row.intRank),
    team: row.strTeam,
    played: Number(row.intPlayed),
    points: Number(row.intPoints),
    goalDiff: Number(row.intGoalDifference),
  }));
}
