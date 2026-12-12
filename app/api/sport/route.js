import { NextResponse } from "next/server";
import { readProfile, updateState } from "@/lib/store";
import { getTeamFixtures, getRoundFixtures, getLeaguePastEvents, getLeagueNextEvents, getLeagueTable, searchTeams } from "@/lib/sportsdb";
import { getEspnTeamSnapshot } from "@/lib/espn";
import { getOpenFootballRound, getOpenFootballNextMatch, isSameTeam } from "@/lib/openfootball";

function isFinished(ev) {
  return ev && ev.homeScore != null && ev.awayScore != null;
}

export async function GET() {
  const profile = await readProfile({ light: true });
  const team = profile.favoriteTeam;
  if (!team) return NextResponse.json({ team: null, next: null, last: null, round: [] });

  // ESPN per primo: risponde sempre e in fretta, a differenza della chiave
  // gratuita condivisa di TheSportsDB (spesso "servizio non disponibile").
  // Se la squadra non è in uno dei cinque campionati coperti, o ESPN non
  // risponde, si prosegue con la fonte di prima.
  try {
    const espn = await getEspnTeamSnapshot({ teamName: team.name, leagueName: team.league });
    if (espn && (espn.next || espn.last)) {
      const { teamBadge, teamBadgeDark, ...rest } = espn;
      const freshTeam = {
        ...team,
        ...(teamBadge ? { badge: teamBadge } : {}),
        ...(teamBadgeDark ? { badgeDark: teamBadgeDark } : {}),
      };
      return NextResponse.json({ team: freshTeam, ...rest });
    }
  } catch (error) {
    console.error("sport: ESPN non raggiungibile, provo TheSportsDB:", error);
  }

  // TheSportsDB (chiave di prova gratuita e condivisa) può rispondere con
  // una pagina di errore invece che JSON — un limite di frequenza, un
  // timeout, una manutenzione. Prima non c'era nessun controllo: un solo
  // intoppo esterno faceva cadere l'intera scheda con un 500 invece di
  // mostrare quello che si aveva già. Ogni chiamata esterna qui sotto è
  // isolata: se fallisce, si continua con quello che si è riusciti a
  // ottenere invece di perdere tutto.
  let fixtures = { next: null, last: null };
  let round = [];
  try {
    fixtures = await getTeamFixtures(team.id);

    // Non solo il turno (vedi sotto): a volte TheSportsDB non risponde
    // nemmeno per la partita della squadra seguita — stessa chiave
    // gratuita condivisa, stesso limite di frequenza (segnalato
    // dall'utente: "ogni tanto" nessuna partita trovata). Si cerca anche
    // lì nel calendario completo di openfootball prima di arrendersi.
    if (!fixtures.next) {
      try {
        const ofNext = await getOpenFootballNextMatch({ leagueName: team.league, teamName: team.name });
        if (ofNext) {
          // openfootball non ha mai gli scudetti (mapMatch in
          // lib/openfootball.js non li conosce) — segnalato dall'utente
          // come partite senza stemma. Quello della squadra seguita si sa
          // già dal profilo, quello avversario si cerca per nome su
          // TheSportsDB (stessa fonte usata per gli altri scudetti); se
          // anche questo fallisce lo stemma resta assente ma il resto
          // della partita si vede comunque (CardSport.js già mostra
          // l'immagine solo quando c'è).
          const isHome = isSameTeam(ofNext.home, team.name);
          let opponentBadge = null;
          try {
            const results = await searchTeams(isHome ? ofNext.away : ofNext.home);
            opponentBadge = results[0]?.badge || null;
          } catch (error) {
            console.error("sport: scudetto avversario non trovato:", error);
          }
          fixtures = {
            ...fixtures,
            next: { ...ofNext, homeBadge: isHome ? team.badge : opponentBadge, awayBadge: isHome ? opponentBadge : team.badge },
          };
        }
      } catch (error) {
        console.error("sport: openfootball (prossima partita) non raggiungibile:", error);
      }
    }

    if (fixtures.next) {
      // TheSportsDB (chiave gratuita condivisa) può avere un calendario
      // stagionale quasi vuoto per un campionato appena iniziato —
      // verificato dal vivo (settembre 2026): 15 partite caricate su 380
      // per la Serie A 2026-2027, interi turni mancanti, non solo
      // qualche partita (segnalato dall'utente). openfootball ha il
      // calendario completo dei cinque campionati principali, statico ma
      // senza questo buco — si usa quello quando il campionato è fra i
      // cinque coperti, altrimenti si torna alla fonte di prima.
      let ofRound = null;
      try {
        ofRound = await getOpenFootballRound({ leagueName: team.league, season: fixtures.next.season, round: fixtures.next.round });
      } catch (error) {
        console.error("sport: openfootball non raggiungibile:", error);
      }

      if (ofRound) {
        round = ofRound
          .filter((ev) => !isSameTeam(ev.home, team.name) && !isSameTeam(ev.away, team.name))
          .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));

        // openfootball è statico, mantenuto a mano su GitHub — un risultato
        // vero può restare "in campo" nella sua copia per giorni dopo che
        // la partita è finita (segnalato dall'utente: partite di sabato
        // ancora senza punteggio la domenica). Per le partite di questo
        // turno senza punteggio, si cerca lo stesso incontro (per squadre,
        // non per id: le due fonti hanno id diversi) nei dati live di
        // TheSportsDB e si copia il risultato se lo trova — il calendario
        // resta quello completo di openfootball, i punteggi diventano
        // freschi dove TheSportsDB li ha già.
        const missingScore = round.some((ev) => ev.homeScore == null || ev.awayScore == null);
        if (missingScore) {
          try {
            const [roundResult, leagueNextResult] = await Promise.allSettled([
              getRoundFixtures(team.leagueId, fixtures.next.round, fixtures.next.season),
              getLeagueNextEvents(team.leagueId),
            ]);
            const live = [
              ...(roundResult.status === "fulfilled" ? roundResult.value : []),
              ...(leagueNextResult.status === "fulfilled" ? leagueNextResult.value : []),
            ];
            round = round.map((ev) => {
              if (ev.homeScore != null && ev.awayScore != null) return ev;
              const match = live.find((l) => isFinished(l) && isSameTeam(l.home, ev.home) && isSameTeam(l.away, ev.away));
              return match ? { ...ev, homeScore: match.homeScore, awayScore: match.awayScore } : ev;
            });
          } catch (error) {
            console.error("sport: aggiornamento punteggi dal turno openfootball fallito:", error);
          }
        }
      } else {
        // eventsround.php da solo può arrivare con partite mancanti —
        // eventsnextleague.php copre lo stesso turno da un'altra
        // direzione, stessa idea già in uso sotto per "ultima partita"
        // con tre fonti indipendenti. Isolate con allSettled: se una
        // delle due fonti non risponde, si tiene quello che dà l'altra
        // invece di perdere tutto.
        const [roundResult, leagueNextResult] = await Promise.allSettled([
          getRoundFixtures(team.leagueId, fixtures.next.round, fixtures.next.season),
          getLeagueNextEvents(team.leagueId),
        ]);
        const fromRound = roundResult.status === "fulfilled" ? roundResult.value : [];
        if (roundResult.status === "rejected") {
          console.error("sport: turno della giornata non raggiungibile:", roundResult.reason);
        }
        const fromLeagueNext = leagueNextResult.status === "fulfilled" ? leagueNextResult.value : [];
        if (leagueNextResult.status === "rejected") {
          console.error("sport: prossime partite del campionato non raggiungibili:", leagueNextResult.reason);
        }

        // eventsnextleague.php copre più giornate insieme — si tiene
        // solo quella del prossimo impegno seguito, altrimenti "altre
        // partite della giornata" mischierebbe turni diversi.
        const sameRound = fromLeagueNext.filter((ev) => String(ev.round) === String(fixtures.next.round));
        const seen = new Set(fromRound.map((ev) => ev.id));
        const merged = [...fromRound, ...sameRound.filter((ev) => !seen.has(ev.id))];

        // La partita della squadra seguita è già mostrata sopra come
        // "prossima partita" — ripeterla anche qui è ridondante.
        round = merged
          .filter((ev) => ev.home !== team.name && ev.away !== team.name)
          .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
      }
    }
  } catch (error) {
    console.error("sport: TheSportsDB non raggiungibile, rispondo con dati parziali:", error);
  }

  // "Ultima partita" da tre fonti indipendenti, non solo eventslast.php —
  // verificato dal vivo (settembre 2026) che ognuna delle tre può restare
  // indietro di qualche giorno anche quando la partita è già segnata come
  // finita, risultato incluso, in una delle altre due: eventslast.php per
  // squadra, eventsround.php per il turno precedente al prossimo impegno,
  // eventspastleague.php per l'intero campionato. Si tiene semplicemente
  // la più recente delle tre che risulta davvero giocata (con un
  // punteggio), qualunque fonte l'abbia trovata.
  const candidates = [fixtures.last].filter(isFinished);

  // Le due chiamate sotto sono indipendenti (nessuna usa il risultato
  // dell'altra) ma finivano una dopo l'altra invece che insieme — ogni
  // caricamento della scheda Sport pagava due andata/ritorno verso
  // TheSportsDB in sequenza invece di uno solo. Promise.allSettled invece
  // di Promise.all: un errore su una delle due non deve far perdere anche
  // il risultato buono dell'altra (stesso isolamento del try/catch di prima).
  const nextRound = Number(fixtures.next?.round);
  const wantsPreviousRound = Boolean(fixtures.next) && Number.isFinite(nextRound) && nextRound > 1;

  const [previousRoundResult, leaguePastResult] = await Promise.allSettled([
    wantsPreviousRound ? getRoundFixtures(team.leagueId, String(nextRound - 1), fixtures.next.season) : Promise.resolve(null),
    team.leagueId ? getLeaguePastEvents(team.leagueId) : Promise.resolve(null),
  ]);

  if (previousRoundResult.status === "fulfilled" && previousRoundResult.value) {
    const ownMatch = previousRoundResult.value.find((ev) => ev.home === team.name || ev.away === team.name);
    if (isFinished(ownMatch)) candidates.push(ownMatch);
  } else if (previousRoundResult.status === "rejected") {
    console.error("sport: turno precedente non raggiungibile:", previousRoundResult.reason);
  }

  if (leaguePastResult.status === "fulfilled" && leaguePastResult.value) {
    const ownMatch = leaguePastResult.value.find((ev) => ev.home === team.name || ev.away === team.name);
    if (isFinished(ownMatch)) candidates.push(ownMatch);
  } else if (leaguePastResult.status === "rejected") {
    console.error("sport: risultati recenti del campionato non raggiungibili:", leaguePastResult.reason);
  }

  const last = candidates.length > 0
    ? candidates.reduce((best, ev) => (`${ev.date}${ev.time}` > `${best.date}${best.time}` ? ev : best))
    : fixtures.last;

  // Classifica (prime posizioni): stessa stagione del prossimo impegno.
  let table = [];
  try {
    const season = fixtures.next?.season || fixtures.last?.season;
    table = await getLeagueTable(team.leagueId, season);
  } catch (error) {
    console.error("sport: classifica non raggiungibile:", error);
  }

  return NextResponse.json({ team, next: fixtures.next, last, round, table, recent: fixtures.recent || [], upcoming: fixtures.upcoming || [] });
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  if (!body?.id || !body?.name) return NextResponse.json({ error: "serve una squadra" }, { status: 400 });

  const team = {
    id: body.id,
    name: body.name,
    league: body.league || null,
    leagueId: body.leagueId || null,
    badge: body.badge || null,
  };
  const updated = await updateState((state) => ({
    ...state,
    profile: { ...state.profile, favoriteTeam: team },
  }));

  return NextResponse.json({ team: updated.profile.favoriteTeam });
}

export async function DELETE() {
  const updated = await updateState((state) => ({
    ...state,
    profile: { ...state.profile, favoriteTeam: null },
  }));
  return NextResponse.json({ team: updated.profile.favoriteTeam });
}
