// La sincronizzazione dell'orario di l'università (la parte che tocca la rete e il database; la parte pura sta in lib/orarioUniversita.js, provata con i test).
// Legge le lezioni dei prossimi 14 giorni, ne ricava l'orario settimanale e lo scrive in profile.university.schedule: cambia SOLO quel campo
// (le voci scritte a mano restano, quelle di l'università si sostituiscono). Se non ci sono lezioni (pausa dei corsi) lascia l'orario com'è.
import { updateState } from "@/lib/store";
import { getTodayKey } from "@/lib/date";
import { accediUniversita, leggiLezioni, esciUniversita, orarioDaLezioni, unisciOrario } from "@/lib/orarioUniversita";

export const orarioConfigurato = () => Boolean(process.env.UNIVERSITA_USERNAME && process.env.UNIVERSITA_PASSWORD);

function giornoPiu(dateKey, n) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n, 12)).toISOString().slice(0, 10);
}

export async function sincronizzaOrario() {
  if (!orarioConfigurato()) return { ok: false, collegata: false, error: "UNIVERSITA_USERNAME e UNIVERSITA_PASSWORD non configurate" };
  const oggi = getTodayKey();
  const token = await accediUniversita({ username: process.env.UNIVERSITA_USERNAME, password: process.env.UNIVERSITA_PASSWORD });
  try {
    const lezioni = await leggiLezioni(token, oggi, giornoPiu(oggi, 13));
    if (lezioni.length === 0) return { ok: true, collegata: true, lezioni: 0, nota: "nessuna lezione nei prossimi 14 giorni: orario lasciato com'è" };
    const nuove = orarioDaLezioni(lezioni);
    await updateState((state) => ({
      ...state,
      profile: { ...state.profile, university: { ...state.profile.university, schedule: unisciOrario(state.profile.university?.schedule, nuove) } },
    }));
    return { ok: true, collegata: true, lezioni: lezioni.length, voci: nuove.length };
  } finally {
    await esciUniversita(token);
  }
}
