// I legami tra i tuoi dati: dalle abitudini che Jarvis già conosce (sonno, umore, passi, calorie, spese, allenamenti)
// ricava frasi come "dopo notti sotto le 7 ore spendi in media € 12 in più". Pura: niente rete, niente modello, niente orologio.
// Sono confronti tra gruppi di giorni, non prove di causa: serve abbastanza storia (almeno 10 notti con altri dati) e
// una differenza che si veda davvero, altrimenti non si dice niente.

export const SOGLIA_SONNO = 7;        // ore: sotto = "notte corta"
const MIN_GIORNI = 10;               // giorni con entrambi i dati per cercare un legame
const MIN_PER_GRUPPO = 4;            // giorni in ciascun gruppo del confronto
const MIN_R = 0.25;                  // correlazione minima (in valore assoluto) per non dire frasi sul rumore

const media = (v) => v.reduce((s, x) => s + x, 0) / v.length;

// Correlazione di Pearson tra due serie della stessa lunghezza (null se non calcolabile).
export function pearson(xs, ys) {
  const n = xs.length;
  if (n < 3 || ys.length !== n) return null;
  const mx = media(xs), my = media(ys);
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    dx += (xs[i] - mx) ** 2;
    dy += (ys[i] - my) ** 2;
  }
  if (dx === 0 || dy === 0) return null;
  return num / Math.sqrt(dx * dy);
}

const fmt = (v, d = 1) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });

// "2026-11-07" → "2026-11-08" (a mezzogiorno UTC, così il cambio d'ora non sposta il giorno)
export function giornoDopo(data) {
  const t = Date.parse(`${data}T12:00:00Z`) + 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

// giorni: [{ date, sonno, umore, passi, kcal, spesa, allenamento }] — qualsiasi ordine, i valori mancanti sono null/undefined.
// "sonno" = ore dormite la notte che finisce in quel giorno; "allenamento" = true se quel giorno hai registrato un allenamento.
export function trovaLegami(giorni = []) {
  const perData = new Map(giorni.map((g) => [g.date, g]));
  const out = [];

  // 1) la notte corta/lunga contro quello che succede NELLO STESSO giorno
  const metriche = [
    { chiave: "umore", campo: "umore", frase: (corto, lungo) => `Dopo notti sotto le ${SOGLIA_SONNO} ore il tuo umore medio è ${fmt(corto)} su 5, contro ${fmt(lungo)} dopo notti da ${SOGLIA_SONNO} ore in su.` },
    { chiave: "passi", campo: "passi", frase: (corto, lungo) => `Dopo notti corte fai in media ${fmt(Math.abs(lungo - corto), 0)} passi ${lungo > corto ? "in meno" : "in più"} (${fmt(corto, 0)} contro ${fmt(lungo, 0)}).` },
    { chiave: "kcal", campo: "kcal", frase: (corto, lungo) => `Dopo notti corte mangi in media ${fmt(Math.abs(corto - lungo), 0)} kcal ${corto > lungo ? "in più" : "in meno"} (${fmt(corto, 0)} contro ${fmt(lungo, 0)}).` },
    { chiave: "spesa", campo: "spesa", frase: (corto, lungo) => `Dopo notti corte spendi in media € ${fmt(Math.abs(corto - lungo), 0)} ${corto > lungo ? "in più" : "in meno"} al giorno (€ ${fmt(corto, 0)} contro € ${fmt(lungo, 0)}).` },
  ];
  for (const m of metriche) {
    const coppie = giorni.filter((g) => g.sonno != null && g[m.campo] != null && !(m.campo === "kcal" && g.kcal === 0));
    if (coppie.length < MIN_GIORNI) continue;
    const corti = coppie.filter((g) => g.sonno < SOGLIA_SONNO).map((g) => g[m.campo]);
    const lunghi = coppie.filter((g) => g.sonno >= SOGLIA_SONNO).map((g) => g[m.campo]);
    if (corti.length < MIN_PER_GRUPPO || lunghi.length < MIN_PER_GRUPPO) continue;
    const r = pearson(coppie.map((g) => g.sonno), coppie.map((g) => g[m.campo]));
    if (r == null || Math.abs(r) < MIN_R) continue;
    const a = media(corti), b = media(lunghi);
    if (Math.abs(a - b) < 1e-9) continue;
    out.push({ chiave: m.chiave, testo: m.frase(a, b), giorni: coppie.length, forza: Math.abs(r) });
  }

  // 2) l'allenamento di un giorno contro il sonno della notte dopo
  const notti = [];
  for (const g of giorni) {
    const dopo = perData.get(giornoDopo(g.date));
    if (dopo && dopo.sonno != null && g.allenamento != null) notti.push({ allenato: !!g.allenamento, sonno: dopo.sonno });
  }
  if (notti.length >= MIN_GIORNI) {
    const si = notti.filter((n) => n.allenato).map((n) => n.sonno);
    const no = notti.filter((n) => !n.allenato).map((n) => n.sonno);
    if (si.length >= MIN_PER_GRUPPO && no.length >= MIN_PER_GRUPPO) {
      const r = pearson(notti.map((n) => (n.allenato ? 1 : 0)), notti.map((n) => n.sonno));
      const diff = media(si) - media(no);
      if (r != null && Math.abs(r) >= MIN_R && Math.abs(diff) >= 0.2) {
        out.push({ chiave: "allenamento", testo: `Dopo un giorno di allenamento dormi in media ${fmt(Math.abs(diff))} ore ${diff > 0 ? "in più" : "in meno"} (${fmt(media(si))} contro ${fmt(media(no))}).`, giorni: notti.length, forza: Math.abs(r) });
      }
    }
  }

  return out.sort((a, b) => b.forza - a.forza);
}

// Il riepilogo del sonno per la scheda: ultima notte, media degli ultimi 7 giorni con dato, quante notti corte.
export function riepilogoSonno(giorni = [], oggi) {
  const conSonno = giorni.filter((g) => g.sonno != null).sort((a, b) => b.date.localeCompare(a.date));
  const ultima = conSonno[0] || null;
  const recenti = conSonno.slice(0, 7);
  return {
    ultima: ultima ? { data: ultima.date, ore: ultima.sonno, oggi: ultima.date === oggi } : null,
    media7: recenti.length ? media(recenti.map((g) => g.sonno)) : null,
    corte7: recenti.filter((g) => g.sonno < SOGLIA_SONNO).length,
    notti: conSonno.length,
  };
}
