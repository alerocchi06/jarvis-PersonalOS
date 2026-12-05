// La scatola nera (5 dic 2026, brainstorming: idea scelta da Groq). Come quella di un aereo: quando qualcosa è andato storto ("perché ho
// sforato il budget?", "cos'è successo questa settimana?") mette in fila, giorno per giorno, i fatti di quel periodo — spese, sonno, task
// chiusi e rimasti indietro, impegni — e segna i giorni fuori dal solito. Il racconto lo fa l'agente (strumento scatola_nera,
// lib/agentTools.js), con questi fatti davanti: nessuna supposizione. Pura: provata in tests/scatolaNera.test.mjs.

const giornoRoma = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(iso));
const piuGiorni = (key, n) => new Date(Date.parse(`${key}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const tondo = (x) => Math.round(x * 100) / 100;

/**
 * { da, a: "AAAA-MM-GG" (compresi), spese: [{ description, amount, createdAt, kind }], logs: [{ date, health: { sleepHours }, meals }],
 *   tasks: [{ title, createdAt, completedAt, fascia }], eventi: [{ title, start, allDay }] }
 * → { giorni: [{ giorno, spesa, voci: [testo], sonno, fatti, nuovi }], segnali: [testo], totali: { spesa, fatti, nuovi, mediaSonno } }
 */
export function lineaDelTempo({ da, a, spese = [], logs = [], tasks = [], eventi = [] }) {
  const giorni = [];
  for (let g = da; g <= a; g = piuGiorni(g, 1)) giorni.push({ giorno: g, spesa: 0, voci: [], sonno: null, pasti: 0, fatti: 0, nuovi: 0, impegni: [] });
  const per = new Map(giorni.map((x) => [x.giorno, x]));

  for (const e of spese) {
    if (e?.kind === "entrata" || !e?.createdAt) continue;
    const d = per.get(giornoRoma(e.createdAt));
    if (!d) continue;
    d.spesa = tondo(d.spesa + (Number(e.amount) || 0));
    d.voci.push(`${e.description || "spesa"} ${tondo(Number(e.amount) || 0)} €`);
  }
  for (const l of logs) {
    const d = per.get(l?.date);
    if (!d) continue;
    const h = Number(l?.health?.sleepHours);
    if (Number.isFinite(h) && h > 0) d.sonno = tondo(h);
    d.pasti = (l?.meals || []).length;
  }
  for (const t of tasks) {
    const chiuso = t?.completedAt && per.get(giornoRoma(t.completedAt));
    if (chiuso) chiuso.fatti += 1;
    const nato = t?.createdAt && per.get(giornoRoma(t.createdAt));
    if (nato) nato.nuovi += 1;
  }
  for (const e of eventi) {
    if (!e?.start || e.allDay) continue;
    const d = per.get(giornoRoma(e.start));
    if (d && d.impegni.length < 6) d.impegni.push(e.title);
  }

  // i segnali: giorni fuori dal solito rispetto al periodo stesso
  const spese_ = giorni.map((x) => x.spesa);
  const mediaSpesa = spese_.reduce((t, x) => t + x, 0) / (giorni.length || 1);
  const sonni = giorni.map((x) => x.sonno).filter((x) => x != null);
  const mediaSonno = sonni.length ? tondo(sonni.reduce((t, x) => t + x, 0) / sonni.length) : null;
  const segnali = [];
  for (const x of giorni) {
    if (x.spesa > 0 && x.spesa >= Math.max(30, mediaSpesa * 2.5)) segnali.push(`${x.giorno}: spesi ${x.spesa} € (la media del periodo è ${tondo(mediaSpesa)} €)`);
    if (x.sonno != null && x.sonno < 6) segnali.push(`${x.giorno}: dormito solo ${x.sonno} ore`);
    if (x.impegni.length >= 4) segnali.push(`${x.giorno}: giornata piena (${x.impegni.length} impegni)`);
  }
  const ritardo = tasks.filter((t) => !t?.completedAt && t?.fascia === "in-ritardo").length;
  if (ritardo) segnali.push(`${ritardo} task sono ancora in ritardo`);
  const fatti = giorni.reduce((t, x) => t + x.fatti, 0);
  const nuovi = giorni.reduce((t, x) => t + x.nuovi, 0);
  if (nuovi > fatti + 3) segnali.push(`sono arrivati più task (${nuovi}) di quanti ne hai chiusi (${fatti})`);

  return {
    giorni: giorni.map(({ giorno, spesa, voci, sonno, pasti, fatti: f, nuovi: n, impegni }) => ({ giorno, spesa, voci: voci.slice(0, 6), sonno, pasti, fatti: f, nuovi: n, impegni })),
    segnali,
    totali: { spesa: tondo(spese_.reduce((t, x) => t + x, 0)), fatti, nuovi, mediaSonno },
  };
}
