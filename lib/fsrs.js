// La ripetizione a intervalli: ogni "carta" (un argomento da ricordare) ha una stabilità S (dopo quanti
// giorni la ricordi al 90%) e una difficoltà D. Ripassarla al momento giusto, quando sta per essere
// dimenticata, è il modo più efficiente di fissarla. È l'algoritmo FSRS (open-spaced-repetition,
// licenza MIT, versione 4.5 con i pesi predefiniti), scritto qui in JavaScript semplice: lo usano
// Anki e altri. Pura: niente rete, niente orologio (le date arrivano da fuori).
const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
const DECAY = -0.5;
const FACTOR = 19 / 81;
export const VOTI = { DINUOVO: 1, DIFFICILE: 2, BENE: 3, FACILE: 4 };
const DAY_MS = 86400000;
const ms = (k) => Date.parse(`${k}T12:00:00Z`);
const key = (t) => new Date(t).toISOString().slice(0, 10);
export const giorniFra = (a, b) => Math.round((ms(b) - ms(a)) / DAY_MS);
export const aggiungiGiorni = (k, n) => key(ms(k) + n * DAY_MS);

export const ricordo = (giorni, stabilita) => Math.pow(1 + (FACTOR * Math.max(0, giorni)) / stabilita, DECAY);
const limita = (d) => Math.min(10, Math.max(1, d));
const d0 = (g) => limita(W[4] - Math.exp(W[5] * (g - 1)) + 1);
const s0 = (g) => Math.max(0.1, W[g - 1]);
export const intervallo = (s, ritenzione = 0.9) => Math.max(1, Math.round((s / FACTOR) * (Math.pow(ritenzione, 1 / DECAY) - 1)));

export function nuovaCarta({ id, materia, testo, oggi }) {
  return { id, materia, testo: String(testo).trim().slice(0, 160), stato: "nuova", d: null, s: null, due: oggi, ultima: null, rip: 0, errori: 0 };
}

// Il nuovo stato della carta dopo che l'hai ripassata con il voto g (1-4) nel giorno `oggi`.
export function ripassa(carta, g, oggi) {
  if (![1, 2, 3, 4].includes(g)) return carta;
  let s, d;
  if (carta.stato === "nuova" || carta.s == null) { s = s0(g); d = d0(g); }
  else {
    const t = Math.max(0, giorniFra(carta.ultima || oggi, oggi));
    const r = ricordo(t, carta.s);
    d = limita(W[7] * d0(4) + (1 - W[7]) * (carta.d - W[6] * (g - 3)));
    if (g === 1) s = Math.min(carta.s, Math.max(0.1, W[11] * Math.pow(carta.d, -W[12]) * (Math.pow(carta.s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r))));
    else s = carta.s * (1 + Math.exp(W[8]) * (11 - carta.d) * Math.pow(carta.s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * (g === 2 ? W[15] : 1) * (g === 4 ? W[16] : 1));
  }
  const giorni = g === 1 ? 1 : intervallo(s);
  return { ...carta, stato: "in corso", d: Math.round(d * 100) / 100, s: Math.round(s * 100) / 100, ultima: oggi, due: aggiungiGiorni(oggi, giorni), rip: carta.rip + 1, errori: carta.errori + (g === 1 ? 1 : 0) };
}

// Fra quanti giorni tornerebbe la carta con ognuno dei quattro voti (per i pulsanti).
export function anteprima(carta, oggi) {
  return Object.fromEntries([1, 2, 3, 4].map((g) => [g, giorniFra(oggi, ripassa(carta, g, oggi).due)]));
}

// Le carte da ripassare oggi, le più in pericolo per prime (quelle nuove dopo).
export function daRipassare(carte, oggi, max = 20) {
  const scadute = (carte || []).filter((c) => c.due <= oggi);
  const peso = (c) => (c.stato === "nuova" ? 2 : ricordo(giorniFra(c.ultima || oggi, oggi), c.s || 1));
  return scadute.sort((a, b) => peso(a) - peso(b)).slice(0, max);
}

export function riepilogo(carte, oggi) {
  const l = carte || [];
  return { totale: l.length, oggi: l.filter((c) => c.due <= oggi).length, nuove: l.filter((c) => c.stato === "nuova").length, domani: l.filter((c) => c.due === aggiungiGiorni(oggi, 1)).length };
}
