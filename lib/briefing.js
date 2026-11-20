// Il riepilogo della giornata, scritto da codice (NESSUNA chiamata al modello):
// pronto a essere letto a voce o mostrato. Pura. Con la modalità silenziosa
// accesa, soldi e salute non si dicono.
const DAYS = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
// Le emoji nei titoli (🏎, 📅) a voce diventerebbero parole strane: si tolgono.
const plain = (t) => String(t || "").replace(/\p{Extended_Pictographic}/gu, "").replace(/\s+/g, " ").trim();
const hhmm = (iso, tz) => new Intl.DateTimeFormat("it-IT", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

export function buildDayBriefing({ now = new Date(), tz = "Europe/Rome", name = "", events = [], tasks = [], summary = null, weather = null, hidePrivate = false } = {}) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(now));
  const greet = hour < 6 ? "Buonanotte" : hour < 13 ? "Buongiorno" : hour < 18 ? "Buon pomeriggio" : "Buonasera";
  const dateLabel = new Intl.DateTimeFormat("it-IT", { timeZone: tz, weekday: "long", day: "numeric", month: "long" }).format(now);
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now);
  const parts = [`${greet}${name ? ` ${name}` : ""}. Oggi è ${dateLabel}.`];

  // il meteo (già in cache dal browser, nessuna richiesta): "Fuori ci sono 12 gradi, coperto, pioverà verso le 18."
  if (weather && Number.isFinite(weather.temp)) {
    const rain = weather.rainHour ? `, pioverà verso le ${weather.rainHour.replace(/^0/, "").replace(":00", "")}` : "";
    parts.push(`Fuori ci sono ${weather.temp} gradi${weather.label ? `, ${weather.label}` : ""}${rain}.`);
  }

  const todays = events
    .filter((e) => e && e.start && new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(e.start)) === todayKey && new Date(e.end || e.start).getTime() >= now.getTime() - 3600000)
    .sort((a, b) => a.start.localeCompare(b.start));
  if (todays.length === 0) parts.push("Non hai impegni in calendario per oggi.");
  else {
    const list = todays.slice(0, 4).map((e) => (e.allDay ? `${plain(e.title)} (tutto il giorno)` : `${plain(e.title)} alle ${hhmm(e.start, tz)}`));
    parts.push(`Hai ${todays.length === 1 ? "un impegno" : `${todays.length} impegni`}: ${list.join("; ")}${todays.length > 4 ? "; e altri" : ""}.`);
  }

  const due = tasks.filter((t) => t && !t.completedAt && (t.fascia === "oggi" || t.fascia === "in-ritardo"));
  const late = due.filter((t) => t.fascia === "in-ritardo").length;
  if (due.length === 0) parts.push("Nessun task per oggi.");
  else parts.push(`Hai ${due.length === 1 ? "un task" : `${due.length} task`} da fare${late ? `, ${late === 1 ? "uno è in ritardo" : `${late} sono in ritardo`}` : ""}: ${due.slice(0, 3).map((t) => plain(t.title)).join("; ")}${due.length > 3 ? "; e altri" : ""}.`);

  if (summary && !hidePrivate) {
    const bits = [];
    if (summary.habitsTotal) bits.push(`${summary.habitsDone} abitudini su ${summary.habitsTotal}`);
    if (summary.kcal) bits.push(`${summary.kcal} calorie`);
    if (summary.spent) bits.push(`${Number(summary.spent).toLocaleString("it-IT", { maximumFractionDigits: 2 })} euro spesi`);
    if (bits.length) parts.push(`Finora oggi: ${bits.join(", ")}.`);
  }
  return parts.join(" ");
}
