// Ateneo → Jarvis (14 nov 2026): l'orario delle lezioni dall'API degli studenti del Università (la stessa dell'app ufficiale "Ateneo Students"),
// specifica in https://github.com/universita/api-spec (licenza CC BY-NC: uso personale e non commerciale). Parte PURA (dalle lezioni con data all'orario
// settimanale di Jarvis) e un piccolo client di rete. Le credenziali sono UNIVERSITA_USERNAME e UNIVERSITA_PASSWORD, solo sul server (Vercel): mai nel codice,
// mai nei log. NON è un programma pubblico per sviluppatori: potrebbe cambiare o chiudersi senza avviso.
const BASE = "https://app.didattica.universita.it/api";
const GIORNI = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

// Un istante ISO (UTC) → giorno della settimana (0 = lunedì), data e ora nel fuso italiano.
export function parteLocale(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
      .formatToParts(d).map((x) => [x.type, x.value])
  );
  const ora = p.hour === "24" ? "00" : p.hour;
  return { day: GIORNI[p.weekday], data: `${p.year}-${p.month}-${p.day}`, hhmm: `${ora}:${p.minute}` };
}

function impronta(testo) {
  let h = 5381;
  for (let i = 0; i < testo.length; i++) h = ((h * 33) ^ testo.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// Le lezioni (GET /lectures) → l'orario fisso della settimana: una voce per materia, giorno, orario e aula (senza doppioni). Le lezioni che
// attraversano la mezzanotte o senza materia si scartano. Ogni voce ha un id stabile (la stessa lezione → lo stesso id) e src "orario".
export function orarioDaLezioni(lezioni) {
  const voci = new Map();
  for (const l of Array.isArray(lezioni) ? lezioni : []) {
    const subject = String(l?.courseName || "").trim();
    const s = parteLocale(l?.startsAt);
    const e = parteLocale(l?.endsAt);
    if (!subject || !s || !e || s.data !== e.data || s.day == null) continue;
    const room = String(l?.place?.name || "").trim() || undefined;
    const chiave = `${subject}|${s.day}|${s.hhmm}|${e.hhmm}|${room || ""}`;
    if (!voci.has(chiave)) voci.set(chiave, { id: `orario-${impronta(chiave)}`, subject, day: s.day, start: s.hhmm, end: e.hhmm, ...(room ? { room } : {}), src: "orario" });
  }
  return [...voci.values()].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start) || a.subject.localeCompare(b.subject));
}

// L'orario di prima con le voci di Ateneo sostituite da quelle nuove; le voci scritte a mano restano.
export function unisciOrario(esistente, daOrario) {
  return [...(Array.isArray(esistente) ? esistente : []).filter((c) => c?.src !== "orario"), ...daOrario];
}

// ---- rete ----
export async function accediOrario({ username, password }) {
  const res = await fetch(`${BASE}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ loginType: "basic", username, password }), cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`accesso a Ateneo non riuscito (${res.status})`);
  const j = await res.json().catch(() => null);
  const token = j?.data?.token;
  if (!token) throw new Error("Ateneo non ha dato il token");
  return token;
}

export async function leggiLezioni(token, da, a) {
  const res = await fetch(`${BASE}/lectures?${new URLSearchParams({ fromDate: da, toDate: a })}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`lettura delle lezioni non riuscita (${res.status})`);
  const j = await res.json().catch(() => null);
  return Array.isArray(j?.data) ? j.data : [];
}

export async function esciOrario(token) {
  await fetch(`${BASE}/auth/logout`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(5000) }).catch(() => {});
}
