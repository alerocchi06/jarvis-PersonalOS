// Il disegno della casa pixel: tutto con rettangolini colorati su una tela
// W×H (vedi lib/casaPixel.js), niente immagini. `drawStatic` disegna una
// volta sola pavimenti, muri e mobili; `drawFrame` ridisegna a ogni
// fotogramma solo le parti vive (luci che lampeggiano, il monitor
// dell'ospedale, il nucleo di Jarvis) e i personaggi.
import { drawArredo } from "./casaArredo.js";
import { W, H, ROOM, ROOMS, ALL_ROOMS, OBSTACLES, COLS, ROWS, GAP, MARGIN, roomRect, roomKey, doorSides } from "./casaPixel.js";

const COL = { corridor: "#15131c", corridor2: "#1d1a27", wall: "#1b1a24", wallHi: "#34314a" };

// Come si vede ognuno: pelle, capelli, vestito, pantaloni, accessorio.
export const LOOKS = {
  pianificatore: { skin: "#f1c9a0", hair: "#5a3a22", shirt: "#4f86d9", pants: "#2c3a5a", acc: "headset" },
  ricerca:       { skin: "#e8b88a", hair: "#222222", shirt: "#7a5cd1", pants: "#2a2a3a", acc: "glasses" },
  sport:         { skin: "#c98f62", hair: "#2a1a10", shirt: "#e0592e", pants: "#222a33", acc: "band" },
  persone:       { skin: "#f5d2b0", hair: "#b0602a", shirt: "#d95f8f", pants: "#3a2a4a", acc: "scarf" },
  finanze:       { skin: "#e2ad7f", hair: "#1c1c1c", shirt: "#2f3b4a", pants: "#20262e", acc: "tie" },
  universita:    { skin: "#f1c9a0", hair: "#7a4a22", shirt: "#3fa37a", pants: "#2c3a3a", acc: "gradcap" },
  salute:        { skin: "#f1c9a0", hair: "#d8c27a", shirt: "#f4f6f8", pants: "#5a7fa0", acc: "coat" },
  interessi:     { skin: "#d9a070", hair: "#3a2415", shirt: "#8a6a3a", pants: "#4a3a2a", acc: "explorer" },
  generale:      { skin: "#f1c9a0", hair: "#2a2a3a", shirt: "#f2a93b", pants: "#2a2438", acc: "visor" },
  operativo:     { skin: "#e8b88a", hair: "#3a2a1a", shirt: "#e8c93a", pants: "#2a2a2a", acc: "hardhat" },
  posta:         { skin: "#d9a070", hair: "#8a2a2a", shirt: "#c8504a", pants: "#3a2a3a", acc: "envelope" },
};

function room(id) { return roomRect(id); }

// 0 = pieno giorno, 1 = notte fonda; alba e tramonto sfumano per due-tre ore.
export function nightAmount(hour) {
  if (hour >= 7 && hour < 19) return 0;
  if (hour >= 22 || hour < 5) return 1;
  if (hour >= 19) return (hour - 19) / 3;
  return 1 - (hour - 5) / 2;
}

// Il tempo che fa fuori, dalle parole del meteo dell'app ("sereno", "pioggia"...): sereno,
// nuvoloso, nebbia, pioggia, neve o temporale. Qualunque altra cosa vale "sereno".
export function weatherKind(label) {
  const l = String(label || "").toLowerCase();
  if (/temporal/.test(l)) return "storm";
  if (/neve/.test(l)) return "snow";
  if (/piogg|rovesc|piovigg/.test(l)) return "rain";
  if (/nebbia/.test(l)) return "fog";
  if (/nuvol|coperto/.test(l)) return "cloud";
  return "clear";
}

// Il colore del cielo alle finestre: alba, giorno, tramonto, notte; più grigio col brutto tempo.
export function skyColor(hour, kind = "clear") {
  const n = nightAmount(hour);
  const dusk = hour >= 17 && hour < 21 ? 1 - Math.abs(hour - 19) / 2 : hour >= 5 && hour < 8 ? 1 - Math.abs(hour - 6.5) / 1.5 : 0;
  let [r, g, b] = [143, 200, 236];                       // giorno
  if (dusk > 0) [r, g, b] = [r + (240 - r) * dusk * 0.7, g + (150 - g) * dusk * 0.7, b + (110 - b) * dusk * 0.7];
  [r, g, b] = [r + (14 - r) * n, g + (20 - g) * n, b + (52 - b) * n];   // notte
  if (kind !== "clear") { const gr = kind === "cloud" || kind === "fog" ? 0.45 : 0.7; const m = (r + g + b) / 3; [r, g, b] = [r + (m - r) * gr, g + (m - g) * gr, b + (m - b) * gr]; if (kind === "rain" || kind === "storm" || kind === "snow") { r *= 0.82; g *= 0.82; b *= 0.85; } }
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

// ---- piccoli aiuti ----------------------------------------------------------
function makeR(ctx, ox, oy) { return (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(ox + x, oy + y, w, h); }; }

function floor(R, c1, c2, w = ROOM, hedge = null) {
  for (let y = 0; y < ROOM; y += 4) for (let x = 0; x < w; x += 4) R(x, y, Math.min(4, w - x), 4, ((x + y) / 4) % 2 ? c1 : c2);
  // grana del pavimento: puntini chiari e scuri sparsi, sempre gli stessi
  for (let y = 4; y < ROOM - 2; y++) for (let x = 2; x < w - 2; x++) {
    const h = (x * 73 + y * 151 + x * y * 7) % 97;
    if (h === 0) R(x, y, 1, 1, "rgba(255,255,255,0.07)");
    else if (h === 1) R(x, y, 1, 1, "rgba(0,0,0,0.12)");
  }
  // la parete in fondo, vista di fronte: alta 10 pixel, con zoccolo e striscia di luce, così si
  // distingue dal pavimento (i mobili a parete si disegnano dopo, sopra questa)
  const base = hedge || shade(c1, 0.6);
  R(0, 0, w, 10, base);
  R(0, 2, w, 1, hedge ? shade(hedge, 1.3) : shade(c1, 0.95));
  for (let x = 6; x < w - 2; x += 9) R(x, 3, 1, 5, hedge ? shade(hedge, 0.8) : shade(c1, 0.48));
  if (hedge) for (let x = 2; x < w - 2; x += 3) R(x, 3 + (x % 5), 2, 1, shade(hedge, 1.5));
  R(0, 8, w, 2, hedge ? shade(hedge, 0.6) : shade(c1, 0.38));
  R(0, 10, w, 1, "rgba(0,0,0,0.4)");
}

function walls(R, id) {
  const w = room(id).w;   // l'ufficio è largo due stanze
  R(0, 0, w, 2, COL.wall); R(0, 0, w, 1, COL.wallHi);          // il bordo del muro in alto (la parete, vista di fronte, la disegna floor())
  R(0, ROOM - 2, w, 2, COL.wall); R(0, 0, 2, ROOM, COL.wall); R(w - 2, 0, 2, ROOM, COL.wall);
  const open = COL.corridor2;
  for (const d of doorSides(roomKey(id))) {
    if (d === "right") R(w - 2, 19, 2, 10, open);
    if (d === "left") R(0, 19, 2, 10, open);
    if (d === "bottom") R(19, ROOM - 2, 10, 2, open);
    if (d === "top") R(19, 0, 10, 10, open);
  }
}

// Ritocchi comuni a ogni stanza, dopo i mobili: ombra del muro sul pavimento, battiscopa,
// ombre sotto i mobili grossi (dagli ingombri che già conosce la navigazione), angoli
// scuriti e stipiti alle porte. Sono quelli che danno profondità senza cambiare i mobili.
function finish(R, id) {
  const w = room(id).w;
  const key = roomKey(id);
  R(2, 11, w - 4, 2, "rgba(0,0,0,0.30)"); R(2, 13, w - 4, 2, "rgba(0,0,0,0.16)"); R(2, 15, w - 4, 1, "rgba(0,0,0,0.07)");
  R(2, 10, 2, ROOM - 12, "rgba(0,0,0,0.16)"); R(w - 4, 10, 2, ROOM - 12, "rgba(0,0,0,0.16)");
  R(2, ROOM - 4, w - 4, 2, "rgba(0,0,0,0.22)");
  for (const [ox, oy, ow, oh] of OBSTACLES[key] || []) {
    if (oy < 12) continue;   // quello che sta contro il muro in alto ha già la sua ombra
    R(ox + 1, oy + oh, ow, 2, "rgba(0,0,0,0.30)"); R(ox + ow, oy + 2, 1, oh, "rgba(0,0,0,0.16)");
    // volume: il piano in alto prende luce, la fronte sotto è più scura
    R(ox, oy, ow, 1, "rgba(255,255,255,0.16)"); R(ox, oy + oh - 2, ow, 2, "rgba(0,0,0,0.20)"); R(ox, oy, 1, oh, "rgba(255,255,255,0.07)");
  }
  for (const d of doorSides(key)) {
    const post = (x, y, ww, hh) => R(x, y, ww, hh, COL.wallHi);
    if (d === "right") { post(w - 3, 17, 3, 2); post(w - 3, 29, 3, 2); }
    if (d === "left") { post(0, 17, 3, 2); post(0, 29, 3, 2); }
    if (d === "bottom") { post(18, ROOM - 3, 2, 3); post(29, ROOM - 3, 2, 3); R(21, ROOM - 4, 6, 2, "#6a5a3a"); }
    if (d === "top") { post(18, 0, 2, 5); post(29, 0, 2, 5); }
  }
}

const BOOKS = ["#c44a4a", "#4a8ac4", "#d9b84a", "#5aa86a", "#8a5ac4", "#d98a4a"];

// ---- le stanze (parte ferma) ---------------------------------------------------
const STATIC = {
  pianificatore(R) {
    floor(R, "#5b3d28", "#664530", 99);
    R(6, 5, 12, 9, "#f2f2ee"); R(6, 5, 12, 2, "#d94b4b");
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) R(8 + i * 3, 8 + j * 2, 2, 1, "#9aa0a6");
    R(30, 6, 8, 8, "#f2f2ee"); R(33, 7, 1, 4, "#222"); R(33, 10, 3, 1, "#222");
    R(10, 18, 28, 8, "#8a5a34"); R(10, 18, 28, 1, "#a87442"); R(10, 26, 28, 1, "#3a2616");
    R(20, 11, 10, 7, "#1a1a24"); R(21, 12, 8, 5, "#2a6db0"); R(22, 20, 8, 2, "#d8d8d8");
    R(21, 30, 8, 5, "#3a3a44"); R(21, 34, 8, 1, "#25252c");
    R(40, 36, 5, 5, "#2f7d3a"); R(41, 41, 3, 3, "#a85a4a");
    // seconda scrivania, per la posta
    R(30, 31, 14, 6, "#8a5a34"); R(30, 31, 14, 1, "#a87442"); R(30, 37, 14, 1, "#3a2616");
    R(34, 26, 8, 5, "#1a1a24"); R(35, 27, 6, 3, "#3a8f7a"); R(36, 33, 3, 2, "#f2f2ee"); R(36, 33, 3, 1, "#d94b4b");
    // ---- la metà destra: sala riunioni e postazioni libere
    // tre finestre sul muro in alto
    for (const x of [54, 68, 82]) { R(x, 4, 10, 7, "#2a2d3a"); R(x + 1, 5, 8, 5, "#8fc8ec"); R(x + 1, 5, 8, 2, "#b4dcf4"); R(x + 4, 5, 2, 5, "#2a2d3a"); }
    // libreria d'angolo
    R(88, 4, 9, 11, "#4a2f1a"); for (const y of [7, 11]) { R(89, y, 7, 1, "#2e1c0f"); for (let x = 89; x < 96; x += 2) R(x, y - 3, 1, 3, BOOKS[(x + y) % 6]); }
    // stampante su un mobiletto
    R(52, 13, 10, 8, "#7a7d86"); R(52, 13, 10, 1, "#aeb2bb"); R(53, 14, 8, 4, "#e9ecf1"); R(54, 12, 6, 2, "#f4f4f0"); R(55, 18, 4, 1, "#33363d"); R(60, 15, 1, 1, "#46d189");
    // due postazioni libere, con monitor e sedia
    for (const x of [64, 77]) {
      R(x, 16, 12, 6, "#8a5a34"); R(x, 16, 12, 1, "#a87442"); R(x, 22, 12, 1, "#3a2616");
      R(x + 3, 11, 6, 5, "#1a1a24"); R(x + 4, 12, 4, 3, "#2a6db0"); R(x + 2, 18, 4, 2, "#d8d8d8"); R(x + 8, 18, 2, 3, "#f2f2ee");
      R(x + 3, 23, 6, 3, "#3a3a44");
    }
    // tavolo riunioni su un tappeto, con le sedie
    R(58, 29, 32, 18, "#3a3f5c"); R(59, 30, 30, 16, "#454b70");
    R(62, 33, 24, 9, "#8a5a34"); R(62, 33, 24, 1, "#a87442"); R(62, 41, 24, 1, "#3a2616"); R(70, 35, 8, 3, "#f2f2ee"); R(71, 36, 6, 1, "#9aa0a6");
    for (const x of [64, 72, 80]) { R(x, 30, 4, 3, "#3a3a44"); R(x, 43, 4, 3, "#3a3a44"); }
    // distributore d'acqua e pianta
    R(91, 34, 5, 10, "#dfe6ee"); R(92, 35, 3, 4, "#7ec8f0"); R(92, 40, 3, 3, "#b6bec8");
    R(91, 12, 5, 6, "#2f7d3a"); R(92, 18, 3, 3, "#a85a4a");
  },
  cucina(R) {
    floor(R, "#cfc8b4", "#d9d2be");
    R(4, 5, 40, 7, "#7a5a3a"); R(4, 5, 40, 2, "#a87f55");                       // piano di lavoro
    R(5, 4, 9, 13, "#d9dde3"); R(5, 10, 9, 1, "#aeb4bf"); R(12, 6, 1, 3, "#7a7d86"); R(12, 12, 1, 3, "#7a7d86"); // frigo
    R(20, 4, 9, 8, "#2a2d33"); R(21, 5, 7, 3, "#454a54"); R(22, 8, 5, 2, "#f4f4f0"); R(26, 5, 1, 1, "#f2685e"); // macchina del caffè
    R(33, 6, 9, 5, "#8aa0b0"); R(34, 7, 7, 3, "#5d7585"); R(37, 4, 1, 3, "#7a7d86");                              // lavello
    R(12, 24, 24, 14, "#6a4a2c"); R(12, 24, 24, 2, "#8a5e38"); R(12, 36, 24, 2, "#3a2616");                       // tavolo
    R(16, 28, 4, 3, "#f4f4f0"); R(28, 29, 4, 3, "#f4f4f0"); R(17, 28, 2, 1, "#7a4a2a"); R(29, 29, 2, 1, "#7a4a2a"); // tazze
    for (const [x, y] of [[8, 28], [8, 33], [38, 28], [38, 33]]) R(x, y, 3, 3, "#3a3a44");                       // sgabelli
    R(40, 38, 5, 6, "#2f7d3a"); R(41, 44, 3, 2, "#a85a4a");
  },
  giardino(R) {
    floor(R, "#2f6b3a", "#356f3f", ROOM, "#235a2b");
    for (const [x, y] of [[4, 16], [20, 20], [42, 30], [12, 44], [36, 42], [24, 36]]) { R(x, y, 1, 2, "#4a8f52"); R(x + 2, y + 1, 1, 2, "#4a8f52"); }
    // sentiero di sassi
    for (const [x, y] of [[22, 10], [24, 14], [22, 18], [25, 22], [27, 26], [26, 30], [22, 34], [20, 38], [19, 42]]) R(x, y, 4, 3, "#b8b2a2");
    R(8, 25, 17, 13, "#2a6a8f"); R(9, 26, 15, 11, "#3a8fc0"); R(10, 27, 6, 1, "#8fd0ee");                         // laghetto
    R(8, 25, 17, 1, "#8a8478"); R(8, 37, 17, 1, "#8a8478"); R(8, 25, 1, 13, "#8a8478"); R(24, 25, 1, 13, "#8a8478");
    R(14, 31, 4, 3, "#48a868"); R(15, 30, 2, 1, "#48a868");                                                     // ninfea
    R(37, 14, 4, 8, "#6a4a2c");                                                                                 // tronco
    for (const [x, y, w, h] of [[33, 5, 12, 6], [31, 8, 16, 6], [34, 12, 10, 5]]) R(x, y, w, h, "#2f7d3a");
    for (const [x, y] of [[35, 7], [40, 9], [37, 13], [43, 11]]) R(x, y, 2, 2, "#4aa84a");
    R(30, 34, 12, 3, "#8a5a34"); R(30, 34, 12, 1, "#a87442"); R(30, 37, 12, 3, "#6a4a2c");                        // panchina
    for (const [x, y, c] of [[5, 8, "#f2685e"], [8, 10, "#f2c94c"], [4, 12, "#f4f4f0"], [43, 40, "#f2685e"], [40, 43, "#d95f8f"], [44, 44, "#f2c94c"]]) { R(x, y, 2, 2, c); R(x, y + 2, 1, 2, "#2f5a30"); }
  },
  ricerca(R) {
    floor(R, "#26334a", "#2b3a54");
    R(5, 7, 12, 24, "#15161d"); for (let i = 0; i < 6; i++) R(6, 9 + i * 4, 10, 2, "#2a2d3a");
    R(22, 18, 22, 7, "#4a5568"); R(22, 18, 22, 1, "#6a7588");
    R(27, 11, 10, 7, "#111118"); R(28, 12, 8, 5, "#5ec8ff"); R(28, 19, 8, 2, "#cfd6de");
    R(36, 4, 8, 8, "#2b6cb0"); R(37, 5, 3, 3, "#48a868"); R(41, 8, 2, 2, "#48a868");
    R(26, 30, 8, 5, "#3a3a44"); R(26, 34, 8, 1, "#25252c");
  },
  sport(R) {
    floor(R, "#2f6b3a", "#2c6336", ROOM, "#235a2b");
    R(4, 7, 40, 1, "#f4f4f4"); R(4, 41, 40, 1, "#f4f4f4"); R(4, 7, 1, 35, "#f4f4f4"); R(43, 7, 1, 35, "#f4f4f4");
    R(4, 24, 40, 1, "#f4f4f4"); R(20, 20, 8, 1, "#f4f4f4"); R(20, 28, 8, 1, "#f4f4f4"); R(20, 20, 1, 9, "#f4f4f4"); R(27, 20, 1, 9, "#f4f4f4");
    R(17, 4, 14, 3, "#e6e6e6"); R(18, 5, 12, 1, "#9aa0a6");
    R(5, 42, 5, 3, "#d99a2a"); R(38, 42, 5, 3, "#d99a2a");
  },
  persone(R) {
    floor(R, "#6a3340", "#733947");
    R(10, 12, 28, 24, "#a04a5a"); R(12, 14, 24, 20, "#b5586a");
    R(18, 4, 12, 6, "#111118"); R(19, 5, 10, 4, "#2a4a8a");
    R(8, 36, 32, 8, "#c26a4a"); R(8, 34, 32, 3, "#a85538"); R(8, 36, 2, 8, "#a85538"); R(38, 36, 2, 8, "#a85538");
    R(18, 22, 12, 6, "#5b3d28"); R(19, 23, 10, 1, "#7a5638");
    R(40, 6, 5, 5, "#2f7d3a"); R(41, 11, 3, 3, "#a85a4a");
    R(40, 38, 5, 5, "#e8a0b0"); R(41, 39, 3, 3, "#f4c0cc"); R(40, 42, 5, 1, "#b87888");   // il cuscino del gatto
  },
  finanze(R) {
    floor(R, "#35453c", "#3b4c42");
    R(6, 5, 16, 10, "#0e1d17"); R(7, 6, 14, 8, "#122a1f");
    R(9, 10, 2, 3, "#46d189"); R(12, 8, 2, 5, "#46d189"); R(15, 7, 2, 6, "#46d189"); R(18, 9, 2, 4, "#f2685e");
    R(34, 6, 11, 14, "#4d525b"); R(36, 8, 7, 10, "#6a707a"); R(38, 11, 3, 3, "#aeb4bf"); R(39, 12, 1, 1, "#33363d");
    R(8, 20, 24, 8, "#6b5a3a"); R(8, 20, 24, 1, "#85714a"); R(8, 28, 24, 1, "#3e321f");
    R(10, 16, 3, 4, "#f2c94c"); R(10, 18, 3, 1, "#c79a2a"); R(14, 17, 3, 3, "#f2c94c"); R(24, 17, 6, 3, "#dfe3e8"); R(25, 18, 4, 1, "#33363d");
    R(20, 32, 8, 5, "#2f3b4a"); R(20, 36, 8, 1, "#1d242d");
  },
  universita(R) {
    floor(R, "#7e7c6c", "#85836f");
    R(6, 5, 36, 12, "#6b4a2f"); R(7, 6, 34, 10, "#1f3d2f");
    R(10, 8, 14, 1, "#e6e6e6"); R(10, 11, 10, 1, "#e6e6e6"); R(28, 8, 8, 5, "#e6e6e6"); R(29, 9, 6, 1, "#1f3d2f"); R(30, 11, 4, 1, "#1f3d2f");
    for (const [x, y] of [[8, 24], [30, 24], [8, 35], [30, 35]]) { R(x, y, 10, 5, "#8a5a34"); R(x, y, 10, 1, "#a87442"); R(x + 2, y - 2, 3, 2, BOOKS[(x + y) % 6]); R(x + 3, y + 6, 5, 3, "#3a3a44"); }
  },
  salute(R) {
    floor(R, "#d3e6ec", "#c6dde5");
    R(6, 8, 16, 26, "#e9f0f3"); R(6, 8, 16, 1, "#b9c7ce"); R(8, 10, 12, 5, "#ffffff"); R(6, 18, 16, 16, "#6fb1d6"); R(6, 18, 16, 2, "#8cc6e6");
    R(30, 5, 9, 9, "#ffffff"); R(33, 6, 3, 7, "#d33a3a"); R(31, 8, 7, 3, "#d33a3a");
    R(29, 18, 14, 11, "#16181d"); R(30, 19, 12, 7, "#05281a");
    R(24, 10, 1, 20, "#a9b4bb"); R(22, 6, 5, 5, "#a8dcff"); R(23, 7, 3, 3, "#d8f0ff");
    R(35, 32, 9, 12, "#9fb7c2"); R(35, 32, 9, 1, "#c4d6de"); R(39, 33, 1, 10, "#7a95a3");
  },
  interessi(R) {
    floor(R, "#6b5236", "#73583a");
    R(4, 5, 40, 11, "#4a2f1a"); for (const y of [7, 12]) { R(5, y, 38, 1, "#2e1c0f"); for (let x = 6; x < 42; x += 3) R(x, y - 3 + ((x / 3) % 2), 2, 3, BOOKS[((x / 3) | 0) % 6]); }
    R(6, 20, 12, 8, "#e8d9a8"); R(7, 22, 3, 1, "#b04a3a"); R(10, 24, 4, 1, "#b04a3a"); R(14, 22, 2, 1, "#b04a3a");
    R(34, 24, 8, 8, "#2b6cb0"); R(36, 26, 3, 3, "#48a868"); R(37, 32, 2, 4, "#8a6a3a"); R(34, 36, 8, 2, "#8a6a3a");
    R(10, 34, 11, 8, "#a0522d"); R(10, 36, 11, 1, "#6e3418"); R(14, 33, 3, 2, "#6e3418");
    R(26, 36, 8, 7, "#8a3b3b"); R(26, 34, 8, 3, "#6e2a2a");
  },
  hall(R) {
    floor(R, "#2a2438", "#2f2940");
    R(14, 14, 20, 20, "#241f30"); R(16, 16, 16, 16, "#2c2640");
    R(4, 6, 14, 9, "#0c1b2b"); R(5, 7, 12, 7, "#0f2a44"); R(7, 9, 4, 1, "#3fb0ff"); R(7, 11, 7, 1, "#3fb0ff");
    R(34, 5, 10, 22, "#14131b"); R(35, 6, 8, 7, "#0c2b2b"); R(36, 8, 6, 1, "#2fe0a0"); R(36, 10, 4, 1, "#2fe0a0");
    R(10, 38, 12, 6, "#3a3350"); R(26, 38, 12, 6, "#3a3350");
  },
};

export function drawStatic(ctx, arredo = []) {
  ctx.fillStyle = COL.corridor; ctx.fillRect(0, 0, W, H);
  // corridoi: strisce più chiare nei vuoti fra le stanze, con una linea tratteggiata
  ctx.fillStyle = COL.corridor2;
  const gapAt = (i) => MARGIN + (i + 1) * ROOM + i * GAP;   // dove comincia l'i-esimo corridoio
  for (let i = 0; i < COLS - 1; i++) ctx.fillRect(gapAt(i), 0, GAP, H);
  for (let i = 0; i < ROWS - 1; i++) ctx.fillRect(0, gapAt(i), W, GAP);
  ctx.fillStyle = "#3a3450";
  for (let i = 0; i < COLS - 1; i++) for (let k = 0; k < H; k += 6) ctx.fillRect(gapAt(i) + 1, k, 1, 3);
  for (let i = 0; i < ROWS - 1; i++) for (let k = 0; k < W; k += 6) ctx.fillRect(k, gapAt(i) + 1, 3, 1);
  // lampade a soffitto: un puntino di luce calda ogni tanto, con un alone, agli incroci
  for (let i = 0; i < COLS - 1; i++) for (let j = 0; j < ROWS - 1; j++) {
    const x = gapAt(i) + 1, y = gapAt(j) + 1;
    ctx.fillStyle = "rgba(255,213,146,0.10)"; ctx.fillRect(x - 3, y - 3, 7, 7);
    ctx.fillStyle = "rgba(255,213,146,0.22)"; ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillStyle = "#ffe2b0"; ctx.fillRect(x, y, 1, 1);
  }
  for (const id of Object.keys(ALL_ROOMS)) {
    if ((ALL_ROOMS[id].hall && id !== "generale") || ALL_ROOMS[id].shared) continue; // le stanze condivise si disegnano una volta sola
    const r = room(id);
    const R = makeR(ctx, r.x, r.y);
    (ALL_ROOMS[id].hall ? STATIC.hall : STATIC[id])(R);
    finish(R, id);
    walls(R, id);
  }
  drawArredo(ctx, arredo);
}

// ---- parti vive ---------------------------------------------------------------------
const HEART = [0, 0, 0, 0, 0, -1, -3, 2, 0, 0, 0, 0];
function circle(ctx, cx, cy, rad, color) {
  for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad) { ctx.fillStyle = color(Math.hypot(x, y)); ctx.fillRect(cx + x, cy + y, 1, 1); }
}

const DYNAMIC = {
  ricerca(R, t, on) {
    for (let i = 0; i < 6; i++) { const lit = Math.floor(t * (on ? 7 : 2.5) + i * 1.7) % 3; R(7, 10 + i * 4, 1, 1, lit === 0 ? "#46d189" : lit === 1 ? "#f2b431" : "#2a2d3a"); R(10, 10 + i * 4, 1, 1, lit === 2 ? "#f2685e" : "#2a2d3a"); }
    R(37 + (Math.floor(t * 2) % 5), 5, 1, 7, "rgba(255,255,255,0.28)");
    if (on) R(27, 11, 10, 1, "#ffffff");
  },
  salute(R, t, on) {
    const speed = on ? 14 : 8;
    const shift = Math.floor(t * speed);
    let prev = 0;
    for (let x = 0; x < 11; x++) {
      const y = 22 + HEART[(x + shift) % HEART.length];
      R(30 + x, Math.min(y, 24), 1, 1, "#33ff99");
      if (x && Math.abs(y - prev) > 1) R(30 + x, Math.min(y, prev), 1, Math.abs(y - prev), "#33ff99");
      prev = y;
    }
    R(11, 12, 6, 1, Math.floor(t * 2) % 2 ? "#ffffff" : "#e9f0f3");
  },
  hall(R, t, on) {
    const pulse = 0.5 + 0.5 * Math.sin(t * (on ? 7 : 2.2));
    const cx = 24, cy = 24;
    const rad = on ? 8 : 7;
    for (let y = -rad - 3; y <= rad + 3; y++) for (let x = -rad - 3; x <= rad + 3; x++) {
      const d = Math.hypot(x, y);
      let c = null;
      if (d <= rad) c = d < 2.5 ? "#fff6dc" : d < 4.5 ? "#ffd592" : d < 6.2 ? "#f2a93b" : `rgba(190,110,25,${0.7 + 0.3 * pulse})`;
      else if (d <= rad + 1.2) { const a = Math.atan2(y, x) + t * (on ? 3.4 : 0.9); if (Math.sin(a * 4) > -0.2) c = "rgba(255,213,146,0.75)"; }
      else if (d <= rad + 3 && on) c = "rgba(242,169,59,0.18)";
      if (c) R(cx + x, cy + y, 1, 1, c);
    }
    for (let i = 0; i < 5; i++) R(40, 14 + i * 2, 2, 1, (Math.floor(t * (on ? 6 : 2)) + i) % 4 === 0 ? "#f2685e" : "#2fe0a0");
    R(7 + (Math.floor(t * 3) % 8), 12, 2, 1, "#9ad8ff");
  },
  sport(R, t, on) {
    const bx = 24 + Math.round(Math.cos(t * (on ? 3 : 1.2)) * 10);
    const by = 25 + Math.round(Math.abs(Math.sin(t * (on ? 5 : 2))) * -4);
    R(bx, by, 2, 2, "#ffffff"); R(bx, by + 2, 2, 1, "rgba(0,0,0,0.35)");
  },
  finanze(R, t, on) {
    if (Math.floor(t * (on ? 6 : 2)) % 2) { R(11, 15, 1, 1, "#fff6b0"); R(15, 16, 1, 1, "#fff6b0"); }
    R(9 + (Math.floor(t * 2) % 10), 11, 2, 1, on ? "#46d189" : "#2a5a40");
  },
  cucina(R, t) {
    // il vapore sopra la macchina del caffè e la lucina che lampeggia
    const k = Math.floor(t * 2) % 3;
    R(23 + (k % 2), 3 - (k === 2 ? 1 : 0), 1, 2, "rgba(255,255,255,0.55)");
    if (Math.floor(t) % 2) R(26, 5, 1, 1, "#ffb09a");
  },
  giardino(R, t) {
    // lo specchio d'acqua che luccica e una farfalla che gira intorno ai fiori
    R(10 + (Math.floor(t * 2) % 12), 28 + (Math.floor(t) % 3) * 2, 2, 1, "#cdeeff");
    R(5 + Math.round(Math.cos(t * 1.1) * 4) + 4, 9 + Math.round(Math.sin(t * 1.7) * 3), 2, 1, "#ffffff");
  },
  pianificatore(R, t, on, night, ctxInfo) {
    // il cielo vero alle tre finestre: ora del giorno e meteo (pioggia che scivola sui vetri)
    for (const x of [54, 68, 82]) {
      R(x + 1, 5, 8, 5, skyColor(ctxInfo.hour, ctxInfo.kind));
      if (night > 0.6) { R(x + 2, 6, 1, 1, "#fff6dc"); R(x + 6, 7, 1, 1, "#fff6dc"); }
      if (ctxInfo.kind === "rain" || ctxInfo.kind === "storm") for (let k = 0; k < 3; k++) R(x + 2 + k * 3, 5 + ((Math.floor(t * 6) + k * 2) % 5), 1, 2, "rgba(220,235,255,0.7)");
      if (ctxInfo.kind === "snow") for (let k = 0; k < 3; k++) R(x + 2 + k * 3, 5 + ((Math.floor(t * 3) + k) % 5), 1, 1, "#ffffff");
      R(x + 4, 5, 2, 5, "#2a2d3a");
    }
    // raggi di sole dalle finestre, solo di giorno, che si spostano piano
    if (night < 0.3 && (ctxInfo.kind === "clear" || ctxInfo.kind === "cloud")) for (const x of [54, 68, 82]) for (let k = 0; k < 12; k++) R(x + 2 + k + Math.round(Math.sin(t * 0.2) * 1), 11 + k, 7, 1, "rgba(255,244,210,0.05)");
    // la metà destra: i due schermi liberi e la spia della stampante
    R(68, 12, 4, 3, Math.floor(t * 0.7) % 2 ? "#2a6db0" : "#1f4f80"); R(81, 12, 4, 3, Math.floor(t * 0.5) % 2 ? "#3a8f7a" : "#2a6a5a");
    R(60, 15, 1, 1, Math.floor(t * 3) % 6 === 0 ? "#f2c94c" : "#46d189");
    if (on) { R(21, 12, 8, 5, Math.floor(t * 8) % 2 ? "#3a8de0" : "#2a6db0"); R(22 + (Math.floor(t * 6) % 6), 14, 1, 1, "#ffffff"); }
    // l'orologio a parete: le lancette sono l'ora vera
    R(30, 6, 8, 8, "#f2f2ee"); R(30, 6, 8, 1, "#d8d8d2"); R(33, 9, 2, 2, "#c8c8c2");
    const hand = (angle, len, c) => { for (let k = 1; k <= len; k++) R(34 + Math.round(Math.sin(angle) * k), 10 - Math.round(Math.cos(angle) * k), 1, 1, c); };
    hand(((ctxInfo.hour % 12) / 12) * Math.PI * 2, 2, "#222"); hand(((ctxInfo.hour % 1)) * Math.PI * 2, 3, "#d94b4b");
  },
  persone(R, t) {
    const c = ["#2a4a8a", "#6a3a8a", "#2a8a6a"][Math.floor(t * 1.5) % 3];
    R(19, 5, 10, 4, c);
  },
  universita(R, t, on) {
    if (on || Math.floor(t * 1.2) % 2) R(11 + (Math.floor(t * 3) % 12), 14, 2, 1, "#e6e6e6");
  },
  interessi(R, t) {
    R(7 + (Math.floor(t * 4) % 8), 22 + (Math.floor(t * 4) % 3), 1, 1, "#ffffff");
  },
};

// Il meteo dove non c'è tetto, il Campo e il Giardino: pioggia, neve, nuvole che passano
// con la loro ombra, nebbia, lampi. Particelle a posizione calcolata dal tempo, senza stato.
function weatherOutside(ctx, t, kind, night) {
  if (kind === "clear") return;
  for (const id of ["sport", "giardino"]) {
    const r = roomRect(id);
    const R = makeR(ctx, r.x, r.y);
    if (kind === "cloud" || kind === "rain" || kind === "storm" || kind === "snow") {
      const x = ((t * 3 + (id === "sport" ? 0 : 30)) % 80) - 24;          // un'ombra di nuvola che attraversa
      R(Math.max(2, x), 12, Math.max(0, Math.min(26, ROOM - 2 - Math.max(2, x))), 14, "rgba(10,14,30,0.16)");
    }
    if (kind === "rain" || kind === "storm") {
      for (let i = 0; i < 26; i++) {
        const px = (i * 37 + 11) % 44 + 2, speed = 26 + (i % 5) * 6;
        const py = ((t * speed + i * 17) % 38) + 10;
        R(px, py, 1, 3, "rgba(190,215,255,0.65)");
      }
      if (id === "giardino") for (let i = 0; i < 4; i++) { const k = Math.floor(t * 3 + i * 5) % 6; R(10 + i * 3, 28 + (i % 2) * 4, 3, 1, `rgba(220,240,255,${k < 3 ? 0.55 : 0})`); }  // cerchi sull'acqua
      if (kind === "storm" && Math.floor(t * 2.3) % 9 === 0) R(2, 10, ROOM - 4, ROOM - 12, "rgba(255,255,255,0.35)");
    }
    if (kind === "snow") for (let i = 0; i < 22; i++) R((i * 29 + Math.round(Math.sin(t + i) * 2)) % 44 + 2, ((t * (6 + (i % 4) * 2) + i * 13) % 36) + 10, 1, 1, "#ffffff");
    if (kind === "fog") { R(2, 14 + Math.round(Math.sin(t * 0.4) * 2), ROOM - 4, 10, "rgba(220,225,235,0.18)"); R(2, 30, ROOM - 4, 8, "rgba(220,225,235,0.14)"); }
  }
}

// ---- il gatto -----------------------------------------------------------------------------
// Un gattino rosso di 7×5 pixel che vive nella casa (logica in lib/casaPixel.js): di notte dorme
// sulla panchina del giardino, di giorno segue qualcuno o gira, ogni tanto si siede.
// `pet.umore` viene dalle abitudini di oggi (vedi umoreGatto): "felice" fa uscire dei cuoricini,
// "triste" una nuvoletta e una goccia sopra la testa.
export function umoreGatto({ done = 0, total = 0 } = {}, hour = 12) {
  if (!total) return null;
  if (done >= total) return "felice";
  if (done === 0 && hour >= 18) return "triste";
  return null;
}

function petMood(ctx, pet, t, x, y) {
  if (pet.state === "sleep" || !pet.umore) return;
  const k = (t * 0.9) % 2;
  if (pet.umore === "felice") {
    const c = k > 1.5 ? "rgba(255,120,150,0.4)" : "#ff7896";
    const hy = y - 10 - Math.floor(k * 3);
    ctx.fillStyle = c; ctx.fillRect(x - 1, hy, 1, 1); ctx.fillRect(x + 1, hy, 1, 1); ctx.fillRect(x - 1, hy + 1, 3, 1); ctx.fillRect(x, hy + 2, 1, 1);
  } else if (pet.umore === "triste") {
    ctx.fillStyle = "rgba(170,175,190,0.85)"; ctx.fillRect(x - 2, y - 10, 5, 2); ctx.fillRect(x - 1, y - 11, 3, 1);
    ctx.fillStyle = "#7ab8f0"; ctx.fillRect(x, y - 8 + Math.floor(k * 2), 1, 1);
  }
}

export function drawPet(ctx, pet, t, night = 0) {
  const x = Math.round(pet.x), y = Math.round(pet.y);
  petMood(ctx, pet, t, x, y);
  const flip = pet.facing < 0;
  const R = (px, py, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(flip ? x + 3 - px - w + 1 : x - 3 + px, y - 5 + py, w, h); };
  const fur = "#d9a05a", dark = "#8a5a2a", light = "#f2c98a";
  ctx.fillStyle = "rgba(0,0,0,0.28)"; ctx.fillRect(x - 3, y - 1, 7, 1);
  if (pet.state === "sleep") {
    R(0, 2, 6, 3, fur); R(1, 2, 4, 1, light); R(0, 4, 6, 1, dark); R(4, 1, 2, 2, fur); R(5, 3, 1, 1, dark);
    const k = (t * 1.2) % 3; ctx.fillStyle = k > 2.2 ? "rgba(190,210,255,0.35)" : "#bcd0ff"; ctx.fillRect(x + 3, y - 8 - Math.floor(k * 2), 2, 1);
    return;
  }
  const walking = pet.state === "walk";
  const step = walking ? Math.floor(t * 10) % 2 : 0;
  if (pet.state === "sit") {
    R(1, 1, 3, 4, fur); R(1, 2, 3, 1, light); R(1, 0, 3, 2, fur); R(1, -1, 1, 1, dark); R(3, -1, 1, 1, dark); R(2, 1, 1, 1, "#1a1a1a");
    R(0, 4, 1, 1, dark); R(4, 3 + (Math.floor(t * 1.5) % 2), 1, 2, dark);   // la coda
    return;
  }
  R(0, 1, 5, 2, fur); R(0, 1, 5, 1, light); R(4, 0, 3, 3, fur); R(4, -1, 1, 1, dark); R(6, -1, 1, 1, dark); R(6, 1, 1, 1, "#1a1a1a");
  R(1 + step, 3, 1, 2, dark); R(3 - step, 3, 1, 2, dark);
  R(-1, 0 - (walking ? step : 0), 1, 3, dark);   // la coda
}

// ---- i personaggi -------------------------------------------------------------------------
// Persone, non pupazzi: 9×14 pixel, con testa, collo, spalle, braccia, mani, gambe e scarpe,
// luce da sinistra (un lato più scuro), contorno scuro, occhi che sbattono, respiro da fermi,
// passo a quattro tempi con le braccia che oscillano, e vista di fronte, di lato o di spalle
// secondo dove vanno. (x, y) sono i piedi.
const shade = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
};
const LONG_HAIR = new Set(["persone", "posta", "salute"]);

// L'elenco dei rettangoli [x, y, w, h, colore] di una persona, in coordinate del suo riquadro.
function personRects(ch, t, night) {
  const look = ch.look || LOOKS[ch.id];
  const dir = ch.dir || "down";
  const side = dir === "left" || dir === "right";
  const back = dir === "up";
  const flip = dir === "left";
  const walking = ch.state === "walk";
  const working = ch.state === "work";
  const done = ch.state === "done";
  const asleep = night > 0.6 && ch.state === "idle" && !walking;
  const tick = Math.floor(t * 8);
  const frame = Math.floor(t * 10) % 6;          // passo a sei tempi: 0-1 sinistra avanti, 2 in piedi, 3-4 destra avanti, 5 in piedi
  const stride = frame < 2 ? -1 : frame > 2 && frame < 5 ? 1 : 0;
  const phase = ch.x * 0.37 + ch.y * 0.11;
  const breathe = !walking && !working && !done ? (Math.floor(t * 1.4 + phase) % 2) : 0;
  const bob = walking ? (stride === 0 ? 0 : 1) : 0;   // su quando i piedi sono uniti, giù quando sono aperti
  const top = walking ? bob : breathe;          // la parte alta del corpo si alza un po'
  const blink = (Math.floor(t * 10 + phase * 7) % 38) === 0;
  const skin = look.skin, skinD = shade(skin, 0.82), hair = look.hair, hairL = shade(hair, 1.45), hairD = shade(hair, 0.7);
  const shirt = look.shirt, shirtL = shade(shirt, 1.18), shirtD = shade(shirt, 0.78);
  const pants = look.pants, pantsD = shade(pants, 0.78);
  const shoe = "#1c1a22";
  const long = LONG_HAIR.has(ch.id);
  const o = [];
  const P = (x, y, w, h, c) => o.push([flip ? 8 - x - w + 1 : x, y, w, h, c]);   // specchia per "left"
  const T = top;   // spostamento della parte alta

  // ---- gambe e scarpe
  if (done) { P(2, 11, 2, 2, pants); P(5, 11, 2, 2, pants); P(2, 13, 2, 1, shoe); P(5, 13, 2, 1, shoe); }
  else if (side) {
    const a = walking ? stride : 0;
    P(3 + a, 11, 2, 2, pantsD); P(3 + a, 13, 3, 1, shoe);
    P(4 - a, 11, 2, 2, pants); P(4 - a, 13, 3, 1, shoe);
  } else {
    const l = walking && stride < 0 ? 1 : 0, r = walking && stride > 0 ? 1 : 0;   // chi alza il piede
    P(2, 11, 2, 2 - l, pants); P(2, 13 - l, 2, 1, shoe);
    P(5, 11, 2, 2 - r, pantsD); P(5, 13 - r, 2, 1, shoe);
  }

  // ---- busto
  if (side) {
    P(2, 6 + T, 5, 5, shirt); P(5, 6 + T, 2, 5, shirtD); P(2, 6 + T, 5, 1, shirtL);
    P(2, 10 + T, 5, 1, pantsD);   // cintura
  } else {
    P(1, 6 + T, 7, 5, shirt); P(6, 6 + T, 2, 5, shirtD); P(1, 6 + T, 6, 1, shirtL);
    P(2, 10 + T, 5, 1, pantsD);
    if (back) P(3, 7 + T, 3, 1, shirtD);   // piega fra le scapole
  }
  // ---- collo
  P(side ? 3 : 3, 5 + T, side ? 3 : 3, 1, skinD);

  // ---- braccia e mani
  const swing = walking ? stride : 0;
  if (done) { P(0, 2 + T, 1, 5, shirt); P(0, 1 + T, 1, 1, skin); P(8, 2 + T, 1, 5, shirtD); P(8, 1 + T, 1, 1, skin); }
  else if (working) {
    const a = tick % 2;   // batte sulla tastiera
    if (back) { P(0, 6 + T, 1, 3, shirt); P(1, 5 + T - a, 1, 1, skin); P(8, 6 + T, 1, 3, shirtD); P(7, 5 + T - (1 - a), 1, 1, skin); }
    else { P(0, 6 + T, 1, 3 + a, shirt); P(0, 9 + T + a, 1, 1, skin); P(8, 6 + T, 1, 4 - a, shirtD); P(8, 10 + T - a, 1, 1, skin); }
  } else if (side) {
    P(3 - swing, 6 + T, 2, 4, shirtL); P(3 - swing, 10 + T, 2, 1, skin);
  } else {
    P(0, 6 + T - (swing < 0 ? 1 : 0), 1, 4, shirt); P(0, 10 + T - (swing < 0 ? 1 : 0), 1, 1, skin);
    P(8, 6 + T - (swing > 0 ? 1 : 0), 1, 4, shirtD); P(8, 10 + T - (swing > 0 ? 1 : 0), 1, 1, skin);
  }

  // ---- testa
  if (back) {
    P(2, 0 + T, 5, 6, hair); P(2, 0 + T, 5, 1, hairL); P(6, 1 + T, 1, 5, hairD);
    if (long) P(2, 5 + T, 5, 3, hair);
  } else if (side) {
    P(2, 1 + T, 5, 5, skin); P(5, 2 + T, 2, 4, skinD);
    P(2, 0 + T, 5, 2, hair); P(2, 0 + T, 5, 1, hairL); P(2, 1 + T, 2, 3, hair);   // capelli dietro
    P(7, 3 + T, 1, 1, skin);                                                      // il naso
    if (long) P(2, 3 + T, 2, 5, hair);
    if (asleep || blink) P(5, 3 + T, 2, 1, "#5a4a3a"); else { P(5, 3 + T, 1, 1, "#1a1a1a"); }
    P(5, 5 + T, 2, 1, shade(skin, 0.7));   // la bocca
  } else {
    P(2, 1 + T, 5, 5, skin); P(6, 1 + T, 1, 5, skinD);
    P(2, 0 + T, 5, 2, hair); P(2, 0 + T, 5, 1, hairL); P(1, 1 + T, 1, 2, hair); P(7, 1 + T, 1, 2, hairD);
    if (long) { P(1, 1 + T, 1, 7, hair); P(7, 1 + T, 1, 7, hairD); }
    if (asleep || blink) { P(3, 3 + T, 1, 1, "#5a4a3a"); P(5, 3 + T, 1, 1, "#5a4a3a"); }
    else { P(3, 3 + T, 1, 1, "#14121a"); P(5, 3 + T, 1, 1, "#14121a"); P(3, 2 + T, 1, 1, hair); P(5, 2 + T, 1, 1, hair); }   // occhi e sopracciglia
    P(4, 4 + T, 1, 1, skinD);                                                      // il naso
    P(3, 5 + T, 3, 1, done ? "#f4f4f0" : shade(skin, 0.68));                       // la bocca (un sorriso a lavoro finito)
    P(2, 4 + T, 1, 1, "rgba(220,110,110,0.45)"); P(6, 4 + T, 1, 1, "rgba(220,110,110,0.35)");   // guance
  }

  // ---- accessori
  const f = !back && !side;
  switch (look.acc) {
    case "headset": P(1, 1 + T, 1, 3, "#262630"); P(7, 1 + T, 1, 3, "#262630"); P(2, 0 + T, 5, 1, "#262630"); if (!back) P(side ? 7 : 1, 4 + T, 2, 1, "#262630"); break;
    case "glasses": if (f) { P(2, 3 + T, 2, 1, "rgba(220,240,255,0.95)"); P(5, 3 + T, 2, 1, "rgba(220,240,255,0.95)"); P(4, 3 + T, 1, 1, "#3a3a44"); } else if (side) P(5, 3 + T, 3, 1, "rgba(220,240,255,0.95)"); break;
    case "band": P(2, 1 + T, 5, 1, "#ffffff"); break;
    case "scarf": P(2, 5 + T, 5, 2, "#f2c94c"); P(side ? 4 : 6, 6 + T, 1, 3, "#d9a92c"); break;
    case "tie": if (f) { P(4, 6 + T, 1, 1, "#ffffff"); P(4, 7 + T, 1, 3, "#b02a2a"); } break;
    case "gradcap": P(0, -1 + T, 9, 1, "#161616"); P(2, -2 + T, 5, 1, "#161616"); P(8, 0 + T, 1, 3, "#f2c94c"); break;
    case "coat": if (!back || true) { P(1, 6 + T, 1, 5, "#f4f6f8"); P(7, 6 + T, 1, 5, "#dfe4e8"); if (f) { P(3, 6 + T, 3, 5, "#f4f6f8"); P(4, 7 + T, 1, 2, "#d33a3a"); P(3, 8 + T, 3, 1, "#d33a3a"); } else P(2, 6 + T, 5, 5, "#f4f6f8"); } break;
    case "explorer": P(0, 0 + T, 9, 1, "#8a6a3a"); P(2, -1 + T, 5, 2, "#a07a44"); P(2, 0 + T, 5, 1, "#6a4a2a"); P(flip ? 0 : 7, 8 + T, 2, 3, "#a0522d"); break;
    case "visor": if (f) { P(2, 3 + T, 5, 1, "#ffd592"); P(3, 3 + T, 3, 1, "#fff6dc"); } else if (side) P(5, 3 + T, 3, 1, "#ffd592"); break;
    case "hardhat": P(1, -1 + T, 7, 2, "#f2c94c"); P(2, -2 + T, 5, 1, "#f2c94c"); P(0, 1 + T, 9, 1, "#d9a92c"); break;
    case "chef": P(1, -3 + T, 7, 3, "#ffffff"); P(2, -4 + T, 5, 1, "#ffffff"); P(1, 0 + T, 7, 1, "#e6e6e0"); if (f) P(4, 7 + T, 1, 3, "#e8743a"); break;
    case "envelope": if (!back) { P(3, 8 + T, 3, 2, "#f4f4f0"); P(3, 8 + T, 3, 1, "#d94b4b"); } break;
    default: break;
  }
  return o;
}

function drawChar(ctx, ch, t, night = 0) {
  const x = Math.round(ch.x) - 4;
  let y = Math.round(ch.y) - 14;
  if (ch.state === "done") y -= Math.floor(t * 8) % 2 ? 2 : 0;
  // ombra a terra, più larga di chi la fa
  ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fillRect(x, Math.round(ch.y) - 2, 9, 2);
  ctx.fillStyle = "rgba(0,0,0,0.34)"; ctx.fillRect(x + 1, Math.round(ch.y) - 1, 7, 1);
  const rects = personRects(ch, t, night);
  // contorno: la stessa sagoma, scura, spostata di un pixel nelle quattro direzioni
  ctx.fillStyle = "rgba(12,8,20,0.7)";
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (const [rx, ry, rw, rh] of rects) ctx.fillRect(x + rx + dx, y + ry + dy, rw, rh);
  for (const [rx, ry, rw, rh, c] of rects) { ctx.fillStyle = c; ctx.fillRect(x + rx, y + ry, rw, rh); }
  if (night > 0.6 && ch.state === "idle") {
    // le "z" che salgono e svaniscono
    const k = (t * 1.4 + ch.x) % 3;
    const zy = -3 - Math.floor(k * 3);
    ctx.fillStyle = k > 2.2 ? "rgba(190,210,255,0.35)" : "#bcd0ff";
    ctx.fillRect(x + 8, y + zy, 3, 1); ctx.fillRect(x + 9, y + zy + 1, 1, 1); ctx.fillRect(x + 8, y + zy + 2, 3, 1);
  }
  if (ch.emote) drawEmote(ctx, ch, t, x, y);
}

// I piccoli gesti sopra la testa: chiacchiera (fumetto coi puntini), caffè (tazza col
// vapore), "?" (si guarda intorno), spunta verde (lavoro consegnato). Se la testa è
// troppo in alto per starci sopra, il gesto va di lato.
function drawEmote(ctx, ch, t, x, y) {
  const above = y - 8 >= 0;
  const bx = above ? x + 1 : Math.min(W - 8, x + 9);
  const by = above ? y - 8 : Math.max(0, y);
  const R = (px, py, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(bx + px, by + py, w, h); };
  const frame = Math.floor(t * 3) % 3;
  switch (ch.emote) {
    case "chat":
      R(0, 0, 7, 5, "#f4f4f0"); R(1, -1, 5, 1, "#f4f4f0"); R(1, 5, 2, 1, "#f4f4f0");
      for (let i = 0; i < 3; i++) R(1 + i * 2, 2, 1, 1, i === frame ? "#1a1a1a" : "#9a9a96");
      break;
    case "coffee":
      R(1, 2, 4, 3, "#f4f4f0"); R(1, 2, 4, 1, "#7a4a2a"); R(5, 3, 1, 1, "#f4f4f0");
      R(2 + (frame % 2), 0 - (frame === 2 ? 1 : 0), 1, 2, "rgba(255,255,255,0.7)");
      break;
    case "look":
      R(1, 0, 3, 1, "#ffd592"); R(3, 1, 1, 1, "#ffd592"); R(2, 2, 1, 1, "#ffd592"); R(2, 4, 1, 1, "#ffd592");
      break;
    case "done":
      R(0, 0, 7, 6, "#1f6f43"); R(1, 3, 1, 1, "#d8ffe8"); R(2, 4, 1, 1, "#d8ffe8"); R(3, 3, 1, 1, "#d8ffe8"); R(4, 2, 1, 1, "#d8ffe8"); R(5, 1, 1, 1, "#d8ffe8");
      break;
    default: break;
  }
}

// ---- le stagioni (10 nov 2026): la casa cambia con la data, senza dati e senza chiamate --------------------------
// natale: dal 1° dicembre all'Epifania (albero con le lucine nel Salotto); autunno: dal 22 settembre al 30 novembre (foglie nel
// Giardino); primavera: dal 21 marzo al 20 giugno (petali nel Giardino); il resto dell'anno nessun ornamento.
export function stagioneDi(d = new Date()) {
  const gg = (d.getMonth() + 1) * 100 + d.getDate();
  if (gg >= 1201 || gg <= 106) return "natale";
  if (gg >= 922 && gg <= 1130) return "autunno";
  if (gg >= 321 && gg <= 620) return "primavera";
  return null;
}
const FOGLIE = ["#d9822b", "#b5521e", "#e0b040", "#8a4a1c"];
const PETALI = ["#f6c1d6", "#ffffff", "#f3a6c4"];
// pezzetti che cadono piano dall'alto, con un po' di vento: `n` pezzetti in una stanza larga `w` e alta `h`
function caduta(R, t, colori, n, w, h) {
  for (let i = 0; i < n; i++) {
    const x = Math.round((i * 37) % (w - 2) + Math.sin(t * 0.8 + i * 1.7) * 3);
    const y = Math.floor((t * (5 + (i % 3) * 2) + i * 11) % h);
    const cx = Math.min(w - 2, Math.max(0, x));
    R(cx, y, 1, 1, colori[i % colori.length]);
    if (i % 2 === 0) R(cx + 1, y, 1, 1, colori[(i + 1) % colori.length]);
  }
}
const STAGIONALE = {
  giardino(R, t, s) { if (s === "autunno") caduta(R, t, FOGLIE, 10, 46, 44); else if (s === "primavera") caduta(R, t, PETALI, 9, 46, 44); },
  persone(R, t, s) {
    if (s !== "natale") return;
    const x = 36, y = 22;   // l'albero, nell'angolo del Salotto
    R(x + 3, y + 12, 2, 3, "#6b4423");
    R(x + 3, y, 2, 2, "#2f8f4e"); R(x + 2, y + 2, 4, 3, "#2f8f4e"); R(x + 1, y + 5, 6, 3, "#287a42"); R(x, y + 8, 8, 4, "#216a3a");
    R(x + 3, y - 1, 2, 1, "#ffd54a");
    [[3, 3], [1, 6], [5, 7], [2, 10], [6, 10]].forEach(([lx, ly], i) => { const k = Math.floor(t * 2 + i) % 3; R(x + lx, y + ly, 1, 1, k === 0 ? "#ff5a4f" : k === 1 ? "#ffe066" : "#6fd0ff"); });
  },
};

// Un fotogramma: parti vive delle stanze + i personaggi, dal fondo in avanti.
// `bg` è la tela con tutto il fermo già disegnato; `chars` e `working` come in CasaPixel.
export function drawFrame(ctx, bg, chars, working, t, hour = 12, meteo = "clear", pet = null, stagione = null) {
  ctx.drawImage(bg, 0, 0);
  const drawn = new Set();
  const meeting = Object.values(chars).some((c) => c.state === "meet");
  const roomOn = (key) => (key === "pianificatore" && meeting) || Object.keys(ROOMS).some((m) => roomKey(m) === key && working[m]);
  for (const id of Object.keys(ALL_ROOMS)) {
    const key = roomKey(id);
    if (drawn.has(key)) continue;
    drawn.add(key);
    const r = room(id);
    const R = makeR(ctx, r.x, r.y);
    DYNAMIC[key]?.(R, t, roomOn(key), nightAmount(hour), { hour, kind: meteo });
    if (stagione) STAGIONALE[key]?.(R, t, stagione);
  }
  const night = nightAmount(hour);
  weatherOutside(ctx, t, meteo, night);
  const actors = [...Object.values(chars).map((ch) => ({ y: ch.y, draw: () => drawChar(ctx, ch, t, night) })), ...(pet ? [{ y: pet.y, draw: () => drawPet(ctx, pet, t, night) }] : [])];
  actors.sort((a, b) => a.y - b.y).forEach((a) => a.draw());

  // Alba, tramonto e notte: un velo scuro su tutta la casa TRANNE le stanze dove
  // qualcuno sta lavorando, che restano accese (con un filo di luce calda).
  if (night > 0) {
    const lit = [];
    for (const id of Object.keys(ROOMS)) {
      const key = roomKey(id);
      if (roomOn(key) && !lit.some((r) => r.key === key)) lit.push({ key, ...room(id) });
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    for (const r of lit) ctx.rect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = night < 0.9 && night > 0 && (hour >= 19 || hour < 5.5) ? `rgba(60,24,70,${0.32 * night})` : `rgba(6,10,40,${0.34 * night})`;
    ctx.fill("evenodd");
    ctx.restore();
    // la luce calda di chi lavora: una pozza di luce che sfuma dal centro verso i muri
    for (const r of lit) for (let k = 0; k < 6; k++) { ctx.fillStyle = `rgba(255,190,90,${0.035 * night})`; ctx.fillRect(r.x + k * 4, r.y + k * 3, Math.max(2, r.w - k * 8), Math.max(2, r.h - k * 6)); }
  }
}

// Il ritratto fermo di un personaggio (5 dic 2026, nuova struttura): accanto al titolo di ogni sezione, come nel prototipo.
// Di fronte, in piedi, di giorno. `chi` è un id di LOOKS oppure "cuoco" (il Cibo non ha un agente: un cuoco solo per il ritratto).
// Restituisce i rettangoli [x, y, w, h, colore] in un riquadro di 11 x 18 pixel (il cappello del cuoco sale sopra la testa).
export const CUOCO = { skin: "#f1c9a0", hair: "#5a3a22", shirt: "#f4f6f8", pants: "#3a3a44", acc: "chef" };
export function ritrattoRects(chi) {
  const look = chi === "cuoco" ? CUOCO : LOOKS[chi];
  if (!look) return [];
  return personRects({ id: chi, look, dir: "down", state: "idle", x: 0, y: 0 }, 0, 0).map(([x, y, w, h, c]) => [x + 1, y + 4, w, h, c]);
}
