// Disegna il corpo anatomico della mappa muscoli (7 dic 2026) da BodyParts3D (© DBCLS, CC BY 4.0):
//   node scripts/disegna-corpo.mjs <cartella con gli .obj di isa_BP3D_4.0_obj_99.zip>
// Scrive public/muscoli/corpo.png (bianco e nero, davanti e dietro) e parti.png (rosso = numero della parte in PARTI, 1 in su).
// Nessuna libreria: proiezione diritta, memoria di profondità, luce, fibre lungo l'asse di ogni muscolo, bordi scuri tra muscoli.
// Il modello non ha il retto dell'addome né il gran dorsale: si disegnano qui, appoggiati sulla superficie della pelle.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { PARTI } from "../lib/mappaMuscoli.js";

const dir = process.argv[2];
if (!dir) throw new Error("serve la cartella degli .obj");

const QUALI = {
  collo: /^(sternocleidomastoid|platysma|scalenus (anterior|medius|posterior))$/,
  trapezi: /part of trapezius$/,
  spalle: /part of deltoid$/,
  petto: /part of pectoralis major$/,
  bicipiti: /head of biceps brachii$|^brachialis$/,
  tricipiti: /head of triceps brachii$|^anconeus$/,
  avambracci: /^(brachioradialis|extensor carpi (radialis (brevis|longus)|ulnaris)|extensor (digitorum|digiti minimi|indicis|pollicis (brevis|longus))|flexor carpi radialis|flexor digitorum (superficialis|profundus)|flexor pollicis longus|palmaris longus)$|head of (flexor carpi ulnaris|pronator teres)$/,
  addome: /^external oblique$/,
  dorsali: /^(teres (major|minor)|infraspinatus muscle|rhomboid (major|minor))$/,
  lombari: /^(iliocostalis (lumborum|thoracis)|longissimus thoracis|spinalis thoracis)$/,
  glutei: /^gluteus (maximus|medius)$/,
  quadricipiti: /^(rectus femoris|vastus (lateralis|medialis|intermedius))$/,
  femorali: /head of biceps femoris$|^(semitendinosus|semimembranosus)$/,
  polpacci: /head of gastrocnemius$|^soleus$/,
};
const NEUTRI = /^(serratus anterior|sartorius|gracilis|pectineus|adductor (longus|brevis|magnus)|tensor fasciae latae|tibialis anterior|extensor digitorum longus|extensor hallucis longus|fibularis (longus|brevis)|flexor digitorum longus|flexor hallucis longus|tibialis posterior|supraspinatus|levator scapulae|semispinalis capitis|iliacus|psoas major)$/;
const TENDINI = /^(iliotibial tract|linea alba|flexor retinaculum of wrist)$/;
const OSSA = /(vertebra|^rib|\brib$|clavicle|scapula|sternum|hip bone|sacrum|humerus|radius|ulna|femur|patella|tibia|fibula|calcaneus|metatarsal bone|metacarpal bone|phalanx.*)$/;

const pulito = (n) => n.toLowerCase().replace(/\b(left|right) /g, "").replace(/ of (left|right) /, " of ").trim();

function leggi(file) {
  const testo = readFileSync(`${dir}/${file}`, "utf8");
  const nome = testo.match(/# English name : (.*)/)?.[1]?.trim() || "";
  const v = [], f = [];
  for (const r of testo.split("\n")) {
    if (r.startsWith("v ")) { const p = r.split(/\s+/); v.push([+p[1], +p[2], +p[3]]); }
    else if (r.startsWith("f ")) { const p = r.trim().split(/\s+/).slice(1).map((x) => parseInt(x, 10) - 1); for (let i = 1; i + 1 < p.length; i++) f.push([p[0], p[i], p[i + 1]]); }
  }
  return { nome, v, f };
}

const mesh = [];
let pelle = null;
for (const file of readdirSync(dir).filter((x) => x.endsWith(".obj"))) {
  const testa = readFileSync(`${dir}/${file}`, "utf8").slice(0, 700);
  const nome = testa.match(/# English name : (.*)/)?.[1]?.trim() || "";
  const n = pulito(nome);
  if (n === "skin") { pelle = leggi(file); continue; }
  const parte = Object.keys(QUALI).find((p) => QUALI[p].test(n));
  const tipo = parte ? "muscolo" : NEUTRI.test(n) ? "muscolo" : TENDINI.test(n) ? "tendine" : OSSA.test(n) && !/artery|vein|nerve|muscle/.test(n) ? "osso" : null;
  if (tipo) mesh.push({ ...leggi(file), tipo, parte: parte ? PARTI.indexOf(parte) + 1 : 0 });
}
if (!pelle) throw new Error("manca la pelle");
console.log("parti usate:", mesh.length);

// ——— tela ———
const S = 2;                                   // si disegna al doppio e poi si rimpicciolisce (bordi lisci)
const W = 1000 * S, H = 1180 * S, META = W / 2;
const zMin = -80, zMax = 1645;
const scala = (H - 20 * S) / (zMax - zMin);
const prof = new Float32Array(W * H).fill(Infinity);
const luce = new Float32Array(W * H);
const chi = new Int32Array(W * H).fill(-1);    // quale pezzo
const parte = new Uint8Array(W * H);

const norma = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const meno = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const croce = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function normali(m) {
  const n = m.v.map(() => [0, 0, 0]);
  for (const [a, b, c] of m.f) {
    const q = croce(meno(m.v[b], m.v[a]), meno(m.v[c], m.v[a]));
    for (const i of [a, b, c]) { n[i][0] += q[0]; n[i][1] += q[1]; n[i][2] += q[2]; }
  }
  return n.map(norma);
}
// l'asse lungo del muscolo: la direzione in cui i suoi punti si allargano di più (le fibre vanno di lì)
function asse(v) {
  const c = v.reduce((s, p) => [s[0] + p[0] / v.length, s[1] + p[1] / v.length, s[2] + p[2] / v.length], [0, 0, 0]);
  let d = [0.3, 0.2, 1];
  for (let k = 0; k < 20; k++) {
    const nuovo = [0, 0, 0];
    for (const p of v) { const q = meno(p, c); const t = punto(q, d); nuovo[0] += q[0] * t; nuovo[1] += q[1] * t; nuovo[2] += q[2] * t; }
    d = norma(nuovo);
  }
  return { c, d };
}
const rumore = (x) => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };
function fibre(t) { const i = Math.floor(t), f = t - i; return rumore(i) * (1 - f) + rumore(i + 1) * f; }

const TONO = { muscolo: 162, tendine: 196, osso: 190, pelle: 168 };
const LARGO = 1.1;   // un filo più largo del modello: corporatura più atletica

// vista: 0 = davanti (si guarda lungo +y), 1 = dietro
function disegna(m, indice, vista, tieni) {
  const n = normali(m);
  const { c, d } = asse(m.v);
  const verso = vista === 0 ? [0, 1, 0] : [0, -1, 0];
  const lato = norma(croce(d, verso));
  const lampada = norma(vista === 0 ? [-0.35, -0.85, 0.4] : [0.35, 0.85, 0.4]);
  const cx = vista === 0 ? META / 2 : META + META / 2;
  const P = m.v.map((p) => [cx + (vista === 0 ? p[0] : -p[0]) * scala * LARGO, 10 * S + (zMax - p[2]) * scala, vista === 0 ? p[1] : -p[1]]);
  for (const [a, b, e] of m.f) {
    if (tieni && !tieni(m.v[a], m.v[b], m.v[e])) continue;
    const A = P[a], B = P[b], C = P[e];
    const area = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
    if (!area) continue;
    const x0 = Math.max(vista * META, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(vista * META + META - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
    const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const u = ((B[0] - x) * (C[1] - y) - (C[0] - x) * (B[1] - y)) / area;
      const v = ((C[0] - x) * (A[1] - y) - (A[0] - x) * (C[1] - y)) / area;
      const w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      const z = u * A[2] + v * B[2] + w * C[2];
      const i = y * W + x;
      if (z >= prof[i]) continue;
      const nn = norma([0, 1, 2].map((k) => u * n[a][k] + v * n[b][k] + w * n[e][k]));
      const p3 = [0, 1, 2].map((k) => u * m.v[a][k] + v * m.v[b][k] + w * m.v[e][k]);
      const diretta = Math.abs(punto(nn, lampada));
      const faccia = Math.abs(punto(nn, verso));
      let val = TONO[m.tipo] * (0.34 + 0.62 * diretta + 0.2 * faccia * faccia);
      if (m.tipo === "muscolo") val *= 0.84 + 0.3 * fibre(punto(meno(p3, c), lato) / 3.1 + indice * 17);
      prof[i] = z; luce[i] = val; chi[i] = indice; parte[i] = m.parte || 0;
    }
  }
}

// ——— pezzi veri ———
for (const vista of [0, 1]) mesh.forEach((m, i) => disegna(m, i, vista));

// ——— la pelle: superficie di riferimento (per i due muscoli mancanti), poi solo testa, mani e piedi ———
const sagoma = (() => {
  const salva = [prof.slice(), luce.slice(), chi.slice(), parte.slice()];
  prof.fill(Infinity); chi.fill(-1);
  for (const vista of [0, 1]) disegna({ ...pelle, tipo: "pelle", parte: 0 }, 9000, vista);
  const s = prof.slice(), l = luce.slice();
  prof.set(salva[0]); luce.set(salva[1]); chi.set(salva[2]); parte.set(salva[3]);
  return { prof: s, luce: l };
})();

// muscoli mancanti, descritti in millimetri sul corpo: x dal centro, z altezza
const pixel = (vista, x, z) => [(vista === 0 ? META / 2 : META + META / 2) + x * scala * LARGO, 10 * S + (zMax - z) * scala];
function dentro(poli, x, y) {
  let d = false;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) if ((poli[i][1] > y) !== (poli[j][1] > y) && x < ((poli[j][0] - poli[i][0]) * (y - poli[i][1])) / (poli[j][1] - poli[i][1]) + poli[i][0]) d = !d;
  return d;
}
function distanzaBordo(poli, x, y) {
  let min = Infinity;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const [ax, ay] = poli[j], dx = poli[i][0] - ax, dy = poli[i][1] - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    min = Math.min(min, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return min;
}
function appoggia(vista, puntiMm, { indice, idParte, angolo, gonfio, sotto = 14, tono = TONO.muscolo, sopra = false }) {
  const poli = puntiMm.map(([x, z]) => pixel(vista, x, z));
  const xs = poli.map((p) => p[0]), ys = poli.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
    const i = y * W + x;
    if (!Number.isFinite(sagoma.prof[i]) || !dentro(poli, x, y)) continue;
    const z = sagoma.prof[i] + sotto;
    if (!sopra && z >= prof[i] + 6) continue;   // se c'è già un muscolo più in superficie, resta quello
    const bordo = Math.min(1, distanzaBordo(poli, x, y) / (gonfio * scala));
    const f = fibre((x * Math.sin(angolo) + y * Math.cos(angolo)) / (3.1 * scala) + indice);
    luce[i] = tono * (0.52 + 0.55 * Math.sin((bordo * Math.PI) / 2)) * (0.86 + 0.26 * f) * Math.min(1.12, Math.max(0.7, sagoma.luce[i] / 165));
    prof[i] = z; chi[i] = indice; parte[i] = idParte;
  }
}
const idAddome = PARTI.indexOf("addome") + 1, idDorsali = PARTI.indexOf("dorsali") + 1;
let k = 5000;
for (const s of [-1, 1]) {
  // retto dell'addome: quattro mattonelle per lato, dallo sterno al pube
  const righe = [[1172, 1116], [1112, 1056], [1052, 996], [992, 868]];
  righe.forEach(([alto, basso], r) => {
    const largo = [64, 61, 59, 54][r], cz = (alto + basso) / 2, mz = (alto - basso) / 2, cx = 5 + (largo - 5) / 2, mx = (largo - 5) / 2;
    // un rettangolo molto stondato (l'ultimo si stringe verso il pube)
    const forma = Array.from({ length: 28 }, (_, i) => {
      const t = (i / 28) * Math.PI * 2, c = Math.cos(t), q = Math.sin(t);
      const px = cx + mx * Math.sign(c) * Math.abs(c) ** 0.55, pz = cz + mz * Math.sign(q) * Math.abs(q) ** 0.55;
      return [s * (r === 3 && q < 0 ? 5 + (px - 5) * (1 + q * 0.55) : px), pz];
    });
    appoggia(0, forma, { indice: k++, idParte: idAddome, angolo: Math.PI / 2, gonfio: 28, sopra: true, tono: 170 });
  });
  // gran dorsale: dall'ascella alla colonna e giù fino al bacino
  appoggia(1, [[s * 150, 1265], [s * 143, 1180], [s * 118, 1105], [s * 92, 1040], [s * 62, 985], [s * 14, 1050], [s * 8, 1170], [s * 40, 1195], [s * 105, 1262]], { indice: k++, idParte: idDorsali, angolo: s * 0.95, gonfio: 34, sotto: 9 });
}
// la losanga tendinea in fondo alla schiena, chiara come nelle tavole di anatomia
appoggia(1, [[0, 1130], [34, 1030], [62, 985], [20, 940], [0, 905], [-20, 940], [-62, 985], [-34, 1030]], { indice: k++, idParte: PARTI.indexOf("lombari") + 1, angolo: 0.1, gonfio: 30, sotto: 8, tono: 205 });

for (const vista of [0, 1]) disegna({ ...pelle, tipo: "pelle", parte: 0 }, 9001, vista, (a, b, c) => {
  const z = (a[2] + b[2] + c[2]) / 3, x = Math.abs((a[0] + b[0] + c[0]) / 3);
  return z > 1456 || (z > 1436 && x < 62 && (a[1] + b[1] + c[1]) / 3 < -120) || z < 92 || (x > 228 && z < 822);
});

// ——— bordi scuri tra pezzi diversi, contorno, e rimpicciolimento ———
const finale = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) {
  if (chi[i] < 0) continue;
  let v = luce[i], diversi = 0;
  for (const o of [1, -1, W, -W, 2, -2, 2 * W, -2 * W]) { const j = i + o; if (j >= 0 && j < W * H && chi[j] >= 0 && chi[j] !== chi[i] && prof[j] <= prof[i] + 25) diversi++; }
  if (diversi) v *= 1 - Math.min(0.42, diversi * 0.09);
  finale[i] = Math.max(0, Math.min(250, (v - 128) * 1.12 + 132));
}

const w = W / S, h = H / S;
const corpo = Buffer.alloc((w * 2 + 1) * h), mappa = Buffer.alloc((w * 4 + 1) * h);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  let somma = 0, pieni = 0;
  const conta = new Map();
  for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) {
    const i = (y * S + dy) * W + x * S + dx;
    if (chi[i] < 0) continue;
    somma += finale[i]; pieni++;
    conta.set(parte[i], (conta.get(parte[i]) || 0) + 1);
  }
  const c = y * (w * 2 + 1) + 1 + x * 2;
  corpo[c] = pieni ? somma / pieni : 0;
  corpo[c + 1] = (pieni / (S * S)) * 255;
  const p = pieni ? [...conta].sort((a, b) => b[1] - a[1])[0][0] : 0;
  const m = y * (w * 4 + 1) + 1 + x * 4;
  mappa[m] = p;
  mappa[m + 3] = p ? 255 : 0;
}

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const pezzo = (tipo, dati) => { const t = Buffer.concat([Buffer.from(tipo), dati]); const l = Buffer.alloc(4), s = Buffer.alloc(4); l.writeUInt32BE(dati.length); s.writeUInt32BE(crc(t)); return Buffer.concat([l, t, s]); };
function png(colore, righe) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = colore;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pezzo("IHDR", ihdr), pezzo("IDAT", deflateSync(righe, { level: 9 })), pezzo("IEND", Buffer.alloc(0))]);
}
mkdirSync("public/muscoli", { recursive: true });
writeFileSync("public/muscoli/corpo.png", png(4, corpo));
writeFileSync("public/muscoli/parti.png", png(6, mappa));
console.log("fatto", w, h);
