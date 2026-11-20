// La planimetria della casa di Jarvis: dimensioni, stanze, dove si sta e si lavora,
// cosa blocca il passo. Solo dati e piccole funzioni, niente movimento (lib/casaNav.js
// trova i percorsi, lib/casaPixel.js muove i personaggi, lib/casaDraw.js disegna).
// Coordinate in "pixel logici": la tela è W×H e si ingrandisce senza sfocare.

export const ROOM = 48;      // lato di una stanza
export const GAP = 3;        // corridoio fra le stanze
export const MARGIN = 3;
export const COLS = 4;
export const ROWS = 3;
export const W = MARGIN * 2 + ROOM * COLS + GAP * (COLS - 1); // 207
export const H = MARGIN * 2 + ROOM * ROWS + GAP * (ROWS - 1); // 156

// cella (colonna, riga) di ogni stanza; `span`: quante celle in larghezza (l'ufficio ne occupa due); "hall" è la sala di controllo al centro
// (ci lavorano Generale ed Esecutore, e ci sta il nucleo di Jarvis).
// `work`: dove sta quando lavora; `idle`: dove passeggia/riposa. Tutto dentro la
// stanza (0..ROOM), lontano dai muri (almeno 6 px) e dai mobili grossi.
export const ROOMS = {
  pianificatore: { cell: [0, 0], span: 2, luogo: "Ufficio agenda", work: [22, 30], idle: [[12, 40], [24, 36], [8, 32], [58, 27], [92, 30], [76, 27]], extraDoors: ["bottom"] },
  // La posta lavora nello stesso ufficio, a una seconda scrivania sulla destra (shared = stanza del Pianificatore).
  posta:         { cell: [0, 0], luogo: "Ufficio agenda", work: [37, 40], idle: [[41, 42], [30, 42], [7, 42], [56, 38], [88, 40]], shared: "pianificatore" },
  ricerca:       { cell: [2, 0], doors: ["bottom"], luogo: "Sala ricerca",   work: [30, 29], idle: [[20, 36], [38, 36], [24, 40]] },
  sport:         { cell: [3, 0], luogo: "Campo",          work: [24, 26], idle: [[14, 30], [34, 30], [24, 40]] },
  persone:       { cell: [0, 1], luogo: "Salotto",        work: [24, 31], idle: [[14, 18], [34, 18], [24, 16]] },
  finanze:       { cell: [2, 1], luogo: "Banca",          work: [20, 33], idle: [[12, 38], [36, 38], [26, 34]] },
  universita:    { cell: [0, 2], luogo: "Aula",           work: [24, 30], idle: [[12, 18], [36, 18], [24, 42]] },
  salute:        { cell: [1, 2], luogo: "Ospedale",       work: [28, 33], idle: [[12, 38], [26, 40], [30, 38]] },
  interessi:     { cell: [2, 2], luogo: "Biblioteca",     work: [24, 28], idle: [[12, 16], [38, 18], [22, 40]] },
  generale:      { cell: [1, 1], luogo: "Sala di controllo", work: [28, 35], idle: [[8, 22], [10, 32], [40, 34]], hall: true },
  operativo:     { cell: [1, 1], luogo: "Sala di controllo", work: [32, 20], idle: [[8, 36], [40, 34], [12, 20]], hall: true },
};

// I posti intorno al tavolo delle riunioni nell'ufficio (relativi all'ufficio): quando una
// squadra di agenti lavora insieme, si siedono (in piedi) lì. `face`: dove guardano.
export const MEET_SEATS = [
  { at: [66, 28], face: "down" }, { at: [74, 28], face: "down" }, { at: [82, 28], face: "down" },
  { at: [58, 36], face: "right" }, { at: [89, 36], face: "left" },
];

// Le stanze senza un agente: dove si va a prendere un caffè o due passi all'aperto.
// `emote`: il gesto che fa chi ci va a fare visita.
export const PLACES = {
  cucina:   { cell: [3, 1], luogo: "Cucina",   idle: [[24, 17], [10, 22], [40, 40], [24, 42]], emote: "coffee" },
  giardino: { cell: [3, 2], luogo: "Giardino", idle: [[22, 18], [16, 44], [30, 28], [42, 24]], emote: "look" },
};
const ALL = { ...ROOMS, ...PLACES };

// Cosa blocca il passo dentro ogni stanza (rettangoli x, y, larghezza, altezza,
// relativi alla stanza). I muri e la fascia in alto (dove stanno i mobili a parete)
// li conosce già la griglia di navigazione: qui solo scrivanie, letti, divani...
export const OBSTACLES = {
  // a sinistra le due scrivanie degli agenti; a destra stampante, due scrivanie, tavolo riunioni, distributore
  pianificatore: [[10, 12, 28, 16], [30, 26, 14, 12], [52, 13, 10, 8], [64, 14, 12, 8], [77, 14, 12, 8], [88, 12, 9, 3], [62, 32, 24, 12], [91, 34, 5, 10], [91, 12, 5, 6]],
  cucina: [[5, 12, 9, 5], [12, 24, 24, 14]],
  giardino: [[8, 25, 17, 13], [33, 12, 13, 6], [30, 34, 12, 6]],
  ricerca: [[5, 12, 12, 20], [22, 12, 22, 14]],
  sport: [[5, 42, 5, 3], [38, 42, 5, 3]],
  persone: [[18, 22, 12, 6], [8, 34, 32, 10]],
  finanze: [[8, 14, 24, 16], [34, 12, 11, 10]],
  universita: [[8, 24, 10, 5], [30, 24, 10, 5], [8, 35, 10, 5], [30, 35, 10, 5]],
  salute: [[6, 12, 16, 22], [29, 18, 14, 11], [35, 32, 9, 12], [23, 12, 1, 18]],
  interessi: [[6, 20, 12, 8], [34, 24, 8, 14], [10, 34, 11, 8], [26, 34, 8, 9]],
  hall: [[18, 17, 12, 14], [34, 12, 10, 16], [10, 38, 12, 6], [26, 38, 12, 6]],
};

// Da che lato ha le porte una stanza (verso i corridoi). La sala di controllo le ha su tutti e quattro.
export const ALL_ROOMS = ALL;

export function doorSides(key) {
  if (key === "hall") return ["top", "bottom", "left", "right"];
  if (ALL[key].doors) return ALL[key].doors;   // porte scelte a mano (il lato sinistro di Ricerca è pieno di mobili)
  const [c, r] = ALL[key].cell;
  const extra = ALL[key].extraDoors || []; // l'ufficio ha una porta in più: la seconda scrivania copre quella laterale
  if (c < 1) return ["right", ...extra];
  if (c > 1) return ["left", ...extra];
  return [r < 1 ? "bottom" : "top", ...extra];
}

// In quale stanza (chiave) cade un punto, o null se è in un corridoio.
export function roomAt(x, y) {
  const seen = new Set();
  for (const id of Object.keys(ALL)) {
    const k = roomKey(id);
    if (seen.has(k)) continue;
    seen.add(k);
    const r = roomRect(id);
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return k;
  }
  return null;
}

// La "chiave" di una stanza: chi la condivide (la sala di controllo, l'ufficio della posta)
// ha la stessa chiave, e la stanza si disegna e si etichetta una volta sola.
export function roomKey(id) {
  const r = ALL[id];
  return r.hall ? "hall" : r.shared || id;
}

// Chi vive nella sala di controllo non ha una stanza tutta sua: condividono la cella.
export function roomRect(id) {
  const [c, r] = ALL[id].cell;
  const span = ALL[id].span || ALL[ALL[id].shared]?.span || 1;  // chi condivide una stanza ne ha la misura
  return { x: MARGIN + c * (ROOM + GAP), y: MARGIN + r * (ROOM + GAP), w: ROOM * span + GAP * (span - 1), h: ROOM };
}

// Il punto assoluto (in pixel logici) di un punto relativo alla stanza.
export function spot(id, [dx, dy]) {
  const r = roomRect(id);
  return { x: r.x + dx, y: r.y + dy };
}

