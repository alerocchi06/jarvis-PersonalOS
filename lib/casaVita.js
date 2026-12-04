// La casa vive dei tuoi dati (dic 2026, Casa Pixel: idee 147–150 e 152 approvate dall'utente). Niente AI e nessuna lettura in più:
// solo i dati che la Home ha già (task, esami, calendario, sport, persone). Due parti:
//  - vitaCasa(...): PURA, decide cosa c'è oggi in casa (provata in tests/casaVita.test.mjs);
//  - drawVita(ctx, vita, t): disegna, a rettangolini come il resto della casa (lib/casaDraw.js), sopra lo sfondo.
//
//   scatoloni (150) → nell'ufficio, quando i task di oggi e in ritardo si accumulano (da 4 in su, al massimo 6 scatole);
//   libri (149)     → nell'aula, uno per ogni esame già passato (al massimo 12);
//   bandiera (148)  → al campo il giorno della partita della squadra del cuore; i coriandoli se ha vinto;
//   ospiti (147)    → nel salotto, chi del registro persone compare negli impegni di oggi (al massimo 3);
//   raro (152)      → ogni tanto (circa un giorno su dieci, sempre lo stesso per quel giorno) un oggetto raro in giardino.
import { roomRect } from "./casaLayout.js";

export const RARI = [
  { tipo: "ufo", nome: "un UFO" },
  { tipo: "cometa", nome: "una cometa" },
  { tipo: "arcobaleno", nome: "un arcobaleno" },
  { tipo: "fungo", nome: "un fungo magico" },
  { tipo: "tesoro", nome: "un forziere" },
];

// un numero stabile per una stringa (lo stesso giorno dà sempre lo stesso oggetto raro)
function impronta(s) {
  let h = 2166136261;
  for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const giornoRoma = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(iso));
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Cosa c'è oggi in casa. sport: la risposta di /api/sport ({ team, next, last }); persone: nomi del registro. */
export function vitaCasa({ tasks = [], esami = [], eventi = [], persone = [], sport = null, oggi }) {
  const aperti = tasks.filter((t) => !t.completedAt && (t.fascia === "oggi" || t.fascia === "in-ritardo")).length;
  const scatoloni = Math.max(0, Math.min(6, aperti - 3));
  const libri = Math.min(12, esami.filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e?.date || "") && e.date < oggi).length);

  const squadra = norm(sport?.team?.name || sport?.team || "");
  const partitaOggi = [sport?.next, sport?.last].find((m) => m?.date === oggi) || null;
  let festa = false;
  if (partitaOggi && partitaOggi.homeScore != null && partitaOggi.awayScore != null) {
    const casa = norm(partitaOggi.home).includes(squadra) || (squadra && squadra.includes(norm(partitaOggi.home)));
    const [noi, loro] = casa ? [partitaOggi.homeScore, partitaOggi.awayScore] : [partitaOggi.awayScore, partitaOggi.homeScore];
    festa = Number(noi) > Number(loro);
  }

  const titoliOggi = eventi.filter((e) => e?.start && e.title && giornoRoma(e.start) === oggi).map((e) => ` ${norm(e.title)} `);
  const ospiti = [...new Set(persone.map((p) => String(p || "").trim()).filter((p) => p.length >= 3))]
    .filter((p) => titoliOggi.some((t) => new RegExp(`[^a-z]${norm(p).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^a-z]`).test(t)))
    .slice(0, 3);

  const h = impronta(`raro-${oggi}`);
  const raro = h % 10 === 0 ? RARI[(h >>> 4) % RARI.length] : null;

  return { scatoloni, libri, bandiera: Boolean(partitaOggi), festa, ospiti, raro };
}

// ---------- disegno

const LIBRI_COLORI = ["#c0392b", "#2e86c1", "#27ae60", "#f39c12", "#8e44ad", "#16a085"];
const OSPITI_MAGLIE = ["#e67e22", "#3498db", "#9b59b6"];

export function drawVita(ctx, vita, t = 0) {
  if (!vita) return;
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };

  // scatoloni nell'ufficio, in basso a sinistra, impilati due a due
  if (vita.scatoloni) {
    const r = roomRect("pianificatore");
    for (let i = 0; i < vita.scatoloni; i++) {
      const x = r.x + 4 + Math.floor(i / 2) * 8, y = r.y + r.h - 10 - (i % 2) * 6;
      R(x, y, 7, 6, "#b8863a"); R(x, y, 7, 1, "#d9a85a"); R(x + 3, y, 1, 6, "#8a6228"); R(x, y + 5, 7, 1, "#7a5420");
    }
  }

  // libri nell'aula: una pila sullo scaffale in basso a destra, un colore per esame passato
  if (vita.libri) {
    const r = roomRect("universita");
    R(r.x + r.w - 20, r.y + r.h - 6, 16, 2, "#6a4a2c");
    for (let i = 0; i < vita.libri; i++) {
      const col = i % 6, riga = Math.floor(i / 6);
      R(r.x + r.w - 19 + col * 2 + riga, r.y + r.h - 12 - riga * 6, 2, 6, LIBRI_COLORI[i % LIBRI_COLORI.length]);
    }
  }

  // la bandiera biancoceleste al campo, che sventola; coriandoli se ha vinto
  if (vita.bandiera) {
    const r = roomRect("sport");
    const px = r.x + r.w - 10, py = r.y + 6;
    R(px, py, 1, 14, "#d8d2c4");
    for (let i = 0; i < 8; i++) {
      const onda = Math.round(Math.sin(t * 4 + i * 0.7));
      R(px + 1 + i, py + onda, 1, 3, "#87ceeb");
      R(px + 1 + i, py + 3 + onda, 1, 2, "#ffffff");
    }
    R(px - 1, py - 1, 3, 1, "#f2c94c");
    if (vita.festa) {
      const colori = ["#87ceeb", "#ffffff", "#f2c94c", "#87ceeb"];
      for (let i = 0; i < 14; i++) {
        const y = r.y + ((t * 18 + i * 11) % (r.h - 4));
        R(r.x + 4 + ((i * 13) % (r.w - 8)), y, 1, 1, colori[i % colori.length]);
      }
    }
  }

  // gli ospiti nel salotto: tre personaggini che dondolano un po'
  if (vita.ospiti?.length) {
    const r = roomRect("persone");
    vita.ospiti.forEach((_, i) => {
      const x = r.x + 10 + i * 12, y = r.y + r.h - 16 + Math.round(Math.sin(t * 2 + i) * 0.6);
      R(x + 1, y, 3, 3, "#f1c27d");                 // testa
      R(x, y + 3, 5, 4, OSPITI_MAGLIE[i % 3]);       // maglia
      R(x + 1, y + 7, 1, 2, "#3a3a44"); R(x + 3, y + 7, 1, 2, "#3a3a44");
      R(x, y + 9, 6, 1, "rgba(0,0,0,0.25)");
    });
  }

  // l'oggetto raro del giorno, in giardino
  if (vita.raro) {
    const r = roomRect("giardino");
    const cx = r.x + r.w / 2, cy = r.y + 14;
    const tipo = vita.raro.tipo;
    if (tipo === "ufo") {
      const y = cy + Math.round(Math.sin(t * 2) * 2);
      R(cx - 6, y, 12, 2, "#9aa3ad"); R(cx - 3, y - 2, 6, 2, "#7fdbff"); R(cx - 4, y + 2, 8, 1, "#5a636d");
      if (Math.floor(t * 3) % 2) R(cx - 1, y + 3, 2, 6, "rgba(180,255,180,0.35)");
    } else if (tipo === "cometa") {
      const x = r.x + ((t * 10) % (r.w + 20)) - 10;
      R(x, cy, 2, 2, "#fff6dc"); for (let i = 1; i < 6; i++) R(x - i * 2, cy + 1, 2, 1, `rgba(255,214,120,${0.7 - i * 0.12})`);
    } else if (tipo === "arcobaleno") {
      ["#e74c3c", "#f39c12", "#f1c40f", "#2ecc71", "#3498db", "#9b59b6"].forEach((c, i) => R(r.x + 6 + i, cy - 6 + i, r.w - 12 - i * 2, 1, c));
    } else if (tipo === "fungo") {
      R(cx - 3, cy + 18, 7, 3, "#e74c3c"); R(cx - 1, cy + 18, 1, 1, "#fff"); R(cx + 2, cy + 19, 1, 1, "#fff"); R(cx - 1, cy + 21, 3, 3, "#f5e6c8");
      if (Math.floor(t * 2) % 2) R(cx + 4, cy + 16, 1, 1, "#fff6dc");
    } else if (tipo === "tesoro") {
      R(cx - 4, cy + 18, 9, 6, "#8a5a2a"); R(cx - 4, cy + 18, 9, 2, "#b07a3a"); R(cx, cy + 20, 1, 2, "#f2c94c");
      if (Math.floor(t * 2) % 2) R(cx + 5, cy + 16, 1, 1, "#f2c94c");
    }
  }
}
