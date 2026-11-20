// L'arredo che scegli tu: piante, tappeti, lampade, quadri... messi dove vuoi nelle stanze
// della casa pixel. Qui il catalogo, il controllo dei posti (restano dentro le stanze, non
// sui muri) e il disegno. Gli oggetti sono solo decorazione: non bloccano il passo ai
// personaggi. Si salvano nel profilo (lib/casaArredoSync.js) e, per averli subito, anche nel browser.
import { MARGIN, ROOM, GAP, COLS, ROWS, roomRect, ALL_ROOMS } from "./casaLayout.js";

export const MAX_ARREDO = 40;

// `muro`: sta appeso alla parete in fondo; `sotto`: si disegna prima degli altri (un tappeto).
export const CATALOGO = [
  { tipo: "pianta", nome: "Pianta", icona: "🪴", w: 5, h: 9 },
  { tipo: "tappeto", nome: "Tappeto", icona: "🟪", w: 14, h: 9, sotto: true },
  { tipo: "lampada", nome: "Lampada", icona: "💡", w: 5, h: 12 },
  { tipo: "quadro", nome: "Quadro", icona: "🖼️", w: 8, h: 6, muro: true },
  { tipo: "poster", nome: "Poster", icona: "📜", w: 6, h: 7, muro: true },
  { tipo: "poltrona", nome: "Poltrona", icona: "🛋️", w: 9, h: 7 },
  { tipo: "cuscino", nome: "Cuscino", icona: "🟧", w: 5, h: 4, sotto: true },
  { tipo: "scatola", nome: "Scatola", icona: "📦", w: 6, h: 5 },
];
const PER_TIPO = Object.fromEntries(CATALOGO.map((c) => [c.tipo, c]));

// Dove cade davvero un oggetto messo vicino a (x, y): dentro una stanza, lontano dai muri. Un
// oggetto da muro si appende alla parete in fondo alla stanza toccata. Torna {x, y} o null.
export function posto(tipo, x, y) {
  const c = PER_TIPO[tipo];
  if (!c || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const id of Object.keys(ALL_ROOMS)) {
    const r = roomRect(id);
    if (x < r.x || x >= r.x + r.w || y < r.y || y >= r.y + r.h) continue;
    const half = Math.ceil(c.w / 2);
    const px = Math.round(Math.min(r.x + r.w - 3 - half, Math.max(r.x + 3 + half, x)));
    if (c.muro) return { x: px, y: r.y + 9 };
    const py = Math.round(Math.min(r.y + ROOM - 3, Math.max(r.y + 12 + c.h, y)));
    return { x: px, y: py };
  }
  return null;
}

// Rilegge quello che c'è nel browser: scarta tutto ciò che non torna (tipo ignoto, fuori stanza).
export function sanitizeArredo(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const it of list.slice(0, MAX_ARREDO)) {
    const p = posto(it?.tipo, Number(it?.x), Number(it?.y));
    if (p) out.push({ id: typeof it.id === "string" ? it.id.slice(0, 40) : `${it.tipo}-${p.x}-${p.y}`, tipo: it.tipo, ...p });
  }
  return out;
}

export function aggiungi(list, tipo, x, y, id) {
  const p = posto(tipo, x, y);
  if (!p || list.length >= MAX_ARREDO) return list;
  return [...list, { id: id || `${tipo}-${p.x}-${p.y}-${list.length}`, tipo, ...p }];
}

// Toglie l'oggetto più vicino al punto (entro 8 pixel), se c'è.
export function togli(list, x, y) {
  let best = -1, bd = 8;
  list.forEach((it, i) => {
    const c = PER_TIPO[it.tipo];
    const d = Math.hypot(it.x - x, (it.y - c.h / 2) - y);
    if (d <= bd) { bd = d; best = i; }
  });
  return best < 0 ? list : list.filter((_, i) => i !== best);
}

const DISEGNI = {
  pianta: (R, x, y) => { R(x - 2, y - 3, 5, 3, "#a85a4a"); R(x - 2, y - 4, 5, 1, "#c27a6a"); R(x - 2, y - 8, 5, 4, "#2f7d3a"); R(x - 1, y - 9, 3, 1, "#48a868"); R(x, y - 7, 1, 2, "#256a30"); },
  tappeto: (R, x, y) => { R(x - 7, y - 9, 14, 9, "#6a3a7a"); R(x - 6, y - 8, 12, 7, "#8a52a0"); R(x - 4, y - 6, 8, 3, "#a870bc"); R(x - 7, y - 9, 14, 1, "#7a4a8a"); },
  lampada: (R, x, y) => { R(x - 2, y - 1, 5, 1, "#3a3a44"); R(x, y - 10, 1, 9, "#8a8478"); R(x - 2, y - 12, 5, 3, "#ffd592"); R(x - 1, y - 12, 3, 1, "#fff6dc"); },
  quadro: (R, x, y) => { R(x - 4, y - 6, 8, 6, "#6a4a2c"); R(x - 3, y - 5, 6, 4, "#6fa8c8"); R(x + 1, y - 5, 2, 2, "#f2c94c"); R(x - 3, y - 2, 6, 1, "#4a8f52"); },
  poster: (R, x, y) => { R(x - 3, y - 7, 6, 7, "#f2685e"); R(x - 2, y - 6, 4, 1, "#fbe3dc"); R(x - 2, y - 4, 4, 1, "#fbe3dc"); R(x - 2, y - 2, 2, 1, "#fbe3dc"); },
  poltrona: (R, x, y) => { R(x - 4, y - 7, 9, 7, "#8a3b3b"); R(x - 4, y - 7, 9, 3, "#6e2a2a"); R(x - 3, y - 4, 7, 3, "#a64848"); R(x - 4, y - 1, 9, 1, "#4a1c1c"); },
  cuscino: (R, x, y) => { R(x - 2, y - 4, 5, 4, "#e8a0b0"); R(x - 1, y - 3, 3, 2, "#f4c0cc"); R(x - 2, y - 1, 5, 1, "#b87888"); },
  scatola: (R, x, y) => { R(x - 3, y - 5, 6, 5, "#b8863a"); R(x - 3, y - 5, 6, 1, "#d9a85a"); R(x, y - 5, 1, 5, "#8a6228"); R(x - 3, y - 1, 6, 1, "#7a5420"); },
};

// Disegna l'arredo sulla tela (una volta, nello sfondo): prima i tappeti, poi il resto dall'alto in basso.
export function drawArredo(ctx, list) {
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const ordinati = [...(list || [])].sort((a, b) => (PER_TIPO[b.tipo]?.sotto ? 1 : 0) - (PER_TIPO[a.tipo]?.sotto ? 1 : 0) || a.y - b.y);
  for (const it of ordinati) {
    DISEGNI[it.tipo]?.(R, it.x, it.y);
    // un'ombra leggera sotto gli oggetti in piedi
    if (!PER_TIPO[it.tipo]?.muro && !PER_TIPO[it.tipo]?.sotto) R(it.x - 3, it.y, 7, 1, "rgba(0,0,0,0.28)");
  }
}

export { COLS, ROWS, GAP, MARGIN };
