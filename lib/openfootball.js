// Calendario completo di un turno, dai file di openfootball/football.json
// su GitHub — statici, senza chiave, mantenuti a mano ma completi (intera
// stagione, tutte le giornate) per i cinque campionati principali. Colma
// il buco di TheSportsDB, che per una stagione appena iniziata può avere
// solo una manciata di partite caricate su tutto il campionato
// (verificato dal vivo, settembre 2026: 15 partite totali su 380 attese
// per la Serie A 2026-2027).
import { getTodayKey } from "./date";
import { fetchT } from "@/lib/fetchTimeout";

const LEAGUE_CODES = {
  "Italian Serie A": "it.1",
  "English Premier League": "en.1",
  "Spanish La Liga": "es.1",
  "German Bundesliga": "de.1",
  "French Ligue 1": "fr.1",
};

// "2026-2027" (formato TheSportsDB) → "2026-27" (formato openfootball).
function toOpenFootballSeason(season) {
  const m = /^(\d{4})-(\d{4})$/.exec(season || "");
  return m ? `${m[1]}-${m[2].slice(2)}` : null;
}

// I nomi squadra non coincidono fra le due fonti ("Inter" contro "SS
// Inter", "Inter Milan" contro "FC Internazionale Milano") — si
// confrontano ripulendo sigle societarie e punteggiatura, non con
// un'uguaglianza esatta.
function normalizeTeamName(name) {
  return (name || "")
    .toLowerCase()
    .replace(/\b(fc|cf|ac|as|ss|us|ssc|acf|calcio|club|1907|1913|1909)\b/g, "")
    .replace(/[^a-z]/g, "");
}

export function isSameTeam(a, b) {
  const na = normalizeTeamName(a);
  const nb = normalizeTeamName(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

// openfootball usa le ragioni sociali complete ("AS Roma", "US Sassuolo
// Calcio", "Bologna FC 1909") — troppo lunghe per una riga della lista
// partite. Si toglie la sigla societaria e l'anno di fondazione,
// ripetendo finché non cambia più niente (serve per i casi con più di
// un pezzo da togliere, come "Parma Calcio 1913"). Un paio di nomi non
// si riducono bene con questa regola (l'Inter) e hanno un alias diretto.
const CLUB_PREFIX = /^(fc|cf|ac|as|ss|us|ssc|acf|cfc|ud|rc|sv|vfl|vfb|tsg|sc)\s+/i;
const CLUB_SUFFIX = /\s+(fc|cf|ac|cfc|bc|calcio|club|\d{4})$/i;
const TEAM_ALIASES = {
  "internazionale milano": "Inter",
  "internazionale": "Inter",
};

export function shortenTeamName(name) {
  if (!name) return name;
  let n = name.trim();
  let prev;
  do {
    prev = n;
    n = n.replace(CLUB_PREFIX, "").replace(CLUB_SUFFIX, "").trim();
  } while (n !== prev && n.length > 0);
  return TEAM_ALIASES[n.toLowerCase()] || n || name;
}

async function fetchSeasonMatches({ leagueName, season }) {
  const code = LEAGUE_CODES[leagueName];
  const ofSeason = toOpenFootballSeason(season);
  if (!code || !ofSeason) return null;

  const url = `https://raw.githubusercontent.com/openfootball/football.json/master/${ofSeason}/${code}.json`;
  const res = await fetchT(url, { cache: "no-store" });
  if (!res.ok) return null;
  const data = await res.json();
  return data.matches || [];
}

function mapMatch(m, leagueName, season) {
  return {
    id: `${m.date}-${m.team1}-${m.team2}`,
    date: m.date,
    time: m.time || null,
    home: shortenTeamName(m.team1),
    away: shortenTeamName(m.team2),
    homeScore: m.score?.ft?.[0] ?? null,
    awayScore: m.score?.ft?.[1] ?? null,
    league: leagueName,
    round: /Matchday (\d+)/.exec(m.round || "")?.[1] || null,
    season,
  };
}

// Ritorna null (non un array vuoto) quando il campionato non è fra i
// cinque coperti o la richiesta fallisce — il chiamante deve poter
// distinguere "nessuna partita" da "questa fonte non è disponibile qui".
export async function getOpenFootballRound({ leagueName, season, round }) {
  if (!round) return null;
  const matches = await fetchSeasonMatches({ leagueName, season });
  if (!matches) return null;

  const wanted = `Matchday ${round}`;
  return matches.filter((m) => m.round === wanted).map((m) => mapMatch(m, leagueName, season));
}

// "2026-08-22" (formato AAAA-MM-GG di getTodayKey) → stagione in stile
// TheSportsDB "2026-2027" — il calcio europeo segue agosto-maggio, non
// l'anno solare: da luglio in poi si è già nella stagione che porta il
// nome dell'anno successivo. Una stima, non sempre esatta esattamente a
// cavallo dell'inizio/fine stagione, ma basta a trovare il file giusto.
function guessSeason(todayKey) {
  const [y, m] = todayKey.split("-").map(Number);
  const startYear = m >= 7 ? y : y - 1;
  return `${startYear}-${startYear + 1}`;
}

// Quando TheSportsDB non risponde nemmeno per "prossima partita" (non
// solo per il turno, vedi getOpenFootballRound) — capita, stessa chiave
// gratuita condivisa (segnalato dall'utente: la scheda Sport ogni tanto
// non trova nessuna partita). Cerca direttamente nel calendario completo
// la prima partita non ancora giocata della squadra seguita, senza
// bisogno di sapere in anticipo né il turno né la stagione esatta da
// TheSportsDB.
export async function getOpenFootballNextMatch({ leagueName, teamName, season }) {
  const guessedSeason = season || guessSeason(getTodayKey());
  const matches = await fetchSeasonMatches({ leagueName, season: guessedSeason });
  if (!matches) return null;

  const today = getTodayKey();
  const upcoming = matches
    .filter((m) => (isSameTeam(m.team1, teamName) || isSameTeam(m.team2, teamName)) && !m.score?.ft && m.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  return upcoming[0] ? mapMatch(upcoming[0], leagueName, guessedSeason) : null;
}
