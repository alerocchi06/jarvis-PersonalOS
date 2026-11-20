// La griglia su cui camminano i personaggini: la casa è divisa in caselle da 3 pixel e
// ognuna è libera o bloccata (muri, mobili, la fascia dei mobili a parete in alto).
// Le stanze comunicano solo dalle porte, e fra le stanze ci sono i corridoi. Il
// percorso lo trova una ricerca A* a 8 direzioni, senza tagliare gli angoli dei muri.
// Pura, senza disegno né rete.
import { W, H, ALL_ROOMS, OBSTACLES, roomRect, roomKey, doorSides } from "./casaLayout.js";

export const CELL = 3;
export const GW = Math.ceil(W / CELL); // 69
export const GH = Math.ceil(H / CELL);
const V_CORRIDORS = [17, 34, 51];      // colonne dei corridoi
const H_CORRIDORS = [17, 34];          // righe dei corridoi

let GRID = null;

function build() {
  const g = Array.from({ length: GH }, () => new Array(GW).fill(false));
  const set = (i, j, v) => { if (i >= 0 && j >= 0 && i < GW && j < GH) g[j][i] = v; };

  // corridoi: tre colonne e due righe che attraversano tutta la casa. La prima colonna
  // passa dentro l'ufficio (largo due stanze) nella fila in alto: lì non è un corridoio.
  for (const c of V_CORRIDORS) for (let k = 1; k < GH - 1; k++) if (!(c === 17 && k < 17)) set(c, k, true);
  for (const c of H_CORRIDORS) for (let k = 1; k < GW - 1; k++) set(k, c, true);

  const seen = new Set();
  for (const id of Object.keys(ALL_ROOMS)) {
    const key = roomKey(id);
    if (seen.has(key)) continue;
    seen.add(key);
    const r = roomRect(id);
    const ci = Math.round(r.x / CELL);
    const cj = Math.round(r.y / CELL);
    const wc = Math.round(r.w / CELL);   // larghezza in caselle: 16, o 33 per l'ufficio
    // interno libero: fuori dal giro dei muri, e sotto la fascia dei mobili a parete (12 px)
    for (let j = 4; j <= 14; j++) for (let i = 1; i <= wc - 2; i++) set(ci + i, cj + j, true);
    // porte: un varco di 4 caselle nel muro del lato giusto
    for (const side of doorSides(key)) {
      for (let k = 6; k <= 9; k++) {
        if (side === "right") set(ci + wc - 1, cj + k, true);
        if (side === "left") set(ci + 0, cj + k, true);
        if (side === "bottom") set(ci + k, cj + 15, true);
        if (side === "top") for (let j = 0; j <= 3; j++) set(ci + k, cj + j, true);
      }
    }
    // mobili: ogni casella toccata da un ostacolo si blocca
    for (const [ox, oy, ow, oh] of OBSTACLES[key] || []) {
      const x0 = Math.floor((r.x + ox) / CELL), x1 = Math.floor((r.x + ox + ow - 0.01) / CELL);
      const y0 = Math.floor((r.y + oy) / CELL), y1 = Math.floor((r.y + oy + oh - 0.01) / CELL);
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) set(i, j, false);
    }
  }
  return g;
}

export function grid() { return (GRID ||= build()); }
export const cellOf = (x, y) => [Math.floor(x / CELL), Math.floor(y / CELL)];
export const centerOf = (i, j) => ({ x: i * CELL + CELL / 2, y: j * CELL + CELL / 2 });
export function walkable(i, j) { return i >= 0 && j >= 0 && i < GW && j < GH && grid()[j][i] === true; }
export function walkablePx(x, y) { const [i, j] = cellOf(x, y); return walkable(i, j); }

// La casella libera più vicina (a onde): serve se un punto cade su un mobile.
export function nearestWalkable(i, j) {
  if (walkable(i, j)) return [i, j];
  for (let d = 1; d < 8; d++) for (let dj = -d; dj <= d; dj++) for (let di = -d; di <= d; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) === d && walkable(i + di, j + dj)) return [i + di, j + dj];
  }
  return null;
}

// Il centro (in pixel) della casella libera dove si finirebbe andando verso (x, y).
export function snapPx(x, y) {
  const n = nearestWalkable(...cellOf(x, y));
  return n ? centerOf(...n) : { x, y };
}

const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];

// Percorso da (x0,y0) a (x1,y1) in pixel: elenco di punti (centri di caselle), senza
// il punto di partenza. Vuoto se si è già lì o se non esiste strada.
export function findPath(x0, y0, x1, y1) {
  const s = nearestWalkable(...cellOf(x0, y0));
  const t = nearestWalkable(...cellOf(x1, y1));
  if (!s || !t || (s[0] === t[0] && s[1] === t[1])) return [];
  const key = (i, j) => j * GW + i;
  const best = new Map([[key(...s), 0]]);
  const from = new Map();
  const open = [[0, s[0], s[1]]];
  const h = (i, j) => { const dx = Math.abs(i - t[0]), dy = Math.abs(j - t[1]); return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy); };
  while (open.length) {
    // si prende il più promettente (la griglia è piccola: una scansione basta)
    let bi = 0;
    for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
    const [, ci, cj] = open.splice(bi, 1)[0];
    if (ci === t[0] && cj === t[1]) break;
    const g0 = best.get(key(ci, cj));
    for (const [di, dj, cost] of DIRS) {
      const ni = ci + di, nj = cj + dj;
      if (!walkable(ni, nj)) continue;
      if (di !== 0 && dj !== 0 && (!walkable(ci + di, cj) || !walkable(ci, cj + dj))) continue; // niente angoli tagliati
      const g1 = g0 + cost;
      if (g1 < (best.get(key(ni, nj)) ?? Infinity)) {
        best.set(key(ni, nj), g1);
        from.set(key(ni, nj), [ci, cj]);
        open.push([g1 + h(ni, nj), ni, nj]);
      }
    }
  }
  if (!from.has(key(...t))) return [];
  const cells = [];
  for (let c = t; c && !(c[0] === s[0] && c[1] === s[1]); c = from.get(key(...c))) cells.push(c);
  return cells.reverse().map(([i, j]) => centerOf(i, j));
}
