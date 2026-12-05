import { NextResponse } from "next/server";
import { readNoteDi, addNotaDi, deleteNotaDi, readTasks, readAppointmentsLight, readUniversitaCalendario } from "@/lib/store";
import { getCalendarEvents } from "@/lib/calendar";
import { getTodayKey } from "@/lib/date";
import { haFunzione } from "@/lib/app";
import { eventiUniversita, senzaLezioniDoppie } from "@/lib/calendarioUni";
import { oreVere, leggiObiettivi, scriviObiettivi, righeBilancio } from "@/lib/bilancioOre";

// Il bilancio delle ore della settimana (5 dic 2026, lib/bilancioOre.js). Dietro il login come ogni rotta /api. Nessuna AI.
//   GET → { da, a, righe: [{ categoria, nome, volute, vere, perc }], obiettivi }      POST { obiettivi: { studio: 20, … } }
const piuGiorni = (key, n) => new Date(Date.parse(`${key}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
function settimana(oggi) {
  const dow = new Date(`${oggi}T12:00:00Z`).getUTCDay();   // 0 = domenica
  const da = piuGiorni(oggi, -((dow + 6) % 7));
  return { da, a: piuGiorni(da, 6) };
}

async function obiettiviSalvati() {
  const note = await readNoteDi("bilancio", 5).catch(() => []);
  return { note, obiettivi: note[0] ? leggiObiettivi(note[0].text) : {} };
}

export async function GET() {
  try {
    const oggi = getTodayKey();
    const { da, a } = settimana(oggi);
    const [cal, propri, uni, tasks, { obiettivi }] = await Promise.all([
      getCalendarEvents().catch(() => ({ events: [] })),
      readAppointmentsLight().catch(() => []),
      haFunzione("universita") ? readUniversitaCalendario().catch(() => null) : null,
      readTasks().catch(() => []),
      obiettiviSalvati(),
    ]);
    const altri = [...(cal.events || []), ...propri];
    const eventi = [...altri, ...(uni ? senzaLezioniDoppie(eventiUniversita(uni, { da, a, oggi }), altri) : [])];
    const vere = oreVere({ eventi, tasks, da, a, adessoMs: Date.now() });
    return NextResponse.json({ da, a, righe: righeBilancio(obiettivi, vere), obiettivi });
  } catch (error) {
    console.error("GET /api/bilancio-ore fallita:", error);
    return NextResponse.json({ error: "calcolo non riuscito" }, { status: 500 });
  }
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const testo = scriviObiettivi(leggiObiettivi(scriviObiettivi(body?.obiettivi || {})));
  try {
    const { note } = await obiettiviSalvati();
    await Promise.all(note.map((n) => deleteNotaDi("bilancio", n.id)));   // uno solo: si sostituisce
    if (testo) await addNotaDi("bilancio", testo);
    return NextResponse.json({ obiettivi: leggiObiettivi(testo) });
  } catch (error) {
    console.error("POST /api/bilancio-ore fallita:", error);
    return NextResponse.json({ error: "salvataggio non riuscito" }, { status: 500 });
  }
}
