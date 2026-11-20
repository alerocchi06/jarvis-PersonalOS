import { NextResponse } from "next/server";
import { readProfile, updateState } from "@/lib/store";
import { getNextRace, getLastRaceResult, getConstructorStandings, getTeamDrivers } from "@/lib/f1";

export async function GET() {
  const profile = await readProfile({ light: true });
  const team = profile.favoriteF1Team;

  // Come /api/sport: ogni chiamata isolata, un intoppo su una fonte
  // esterna non deve far cadere l'intera scheda quando le altre hanno
  // risposto bene.
  const [nextResult, lastResult, constructorStandingsResult, teamDriversResult] = await Promise.allSettled([
    getNextRace(),
    getLastRaceResult(),
    getConstructorStandings(),
    team ? getTeamDrivers(team.id) : Promise.resolve([]),
  ]);

  const next = nextResult.status === "fulfilled" ? nextResult.value : null;
  if (nextResult.status === "rejected") console.error("f1: prossima gara non raggiungibile:", nextResult.reason);
  const last = lastResult.status === "fulfilled" ? lastResult.value : null;
  if (lastResult.status === "rejected") console.error("f1: ultima gara non raggiungibile:", lastResult.reason);
  const constructorStandings = constructorStandingsResult.status === "fulfilled" ? constructorStandingsResult.value : [];
  if (constructorStandingsResult.status === "rejected") console.error("f1: classifica costruttori non raggiungibile:", constructorStandingsResult.reason);
  const teamDrivers = teamDriversResult.status === "fulfilled" ? teamDriversResult.value : [];
  if (teamDriversResult.status === "rejected") console.error("f1: piloti della scuderia non raggiungibili:", teamDriversResult.reason);

  const teamStanding = team ? constructorStandings.find((c) => c.constructorId === team.id) || null : null;

  return NextResponse.json({ team, next, last, teamStanding, teamDrivers, constructorStandings });
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  if (!body?.id || !body?.name) return NextResponse.json({ error: "serve una scuderia" }, { status: 400 });

  const team = { id: body.id, name: body.name };
  const updated = await updateState((state) => ({
    ...state,
    profile: { ...state.profile, favoriteF1Team: team },
  }));

  return NextResponse.json({ team: updated.profile.favoriteF1Team });
}

export async function DELETE() {
  const updated = await updateState((state) => ({
    ...state,
    profile: { ...state.profile, favoriteF1Team: null },
  }));
  return NextResponse.json({ team: updated.profile.favoriteF1Team });
}
