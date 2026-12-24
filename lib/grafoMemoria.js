// Grafo neurale deterministico del "Secondo Cervello" (ricordi + documenti sul Mac).
// Classifica per area semantica, calcola coordinate SVG stabili e crea sinapsi tra nodi
// con parole chiave condivise. Logica pura: zero rete, zero AI.

export const AREE_NEURONI = {
  universita: { id: "universita", nome: "Università", colore: "#a855f7" },
  progetti:   { id: "progetti",   nome: "Progetti",   colore: "#38bdf8" },
  documenti:  { id: "documenti",  nome: "Documenti",  colore: "#f59e0b" },
  persone:    { id: "persone",    nome: "Persone",    colore: "#f472b6" },
  preferenze: { id: "preferenze", nome: "Preferenze", colore: "#22c55e" },
  generale:   { id: "generale",   nome: "Ricordi",    colore: "#818cf8" },
};

const RE_UNI = /\b(esam[ei]|lezion[ei]|analisi|fisica|orario|ateneo|universit[aà]|studio|studiare|ripass[a-z]*|appunt[oi]|cfu|prof|corso|teorema|eserciz[io]+)\b/i;
const RE_PROG = /\b(jarvis|codice|progett[oi]|bot|app|sito|server|mini pc|vercel|github|python|swift|funzion[ei]|idea|idee|blueprint)\b/i;
const RE_PERS = /\b(mamma|pap[aà]|fratello|sorella|amico|amici|ragazza|prof\.?|dott\.?|anna|luca|compleanno|famiglia|collega)\b/i;
const RE_PREF = /\b(preferisc|mi piace|non mi piace|odio|amo|inter|palestra|dieta|caff[eè]|sport|abitudin|sempre|mai|orario)\b/i;

const STOP = new Set([
  "della", "delle", "degli", "dello", "nella", "nelle", "negli", "nello", "sulla", "sulle",
  "questo", "questa", "questi", "queste", "quello", "quella", "essere", "avere", "fatto",
  "ricorda", "ricordare", "sempre", "anche", "quando", "perche", "come", "sono", "tutto",
  "tutti", "tutte", "molto", "poco", "dopo", "prima", "senza", "sopra", "sotto", "dentro",
]);

export function classificaAreaNeurone(voce) {
  if (!voce) return "generale";
  if (voce.tipo === "documento") return "documenti";
  const testo = `${voce.cartella || ""} ${voce.titolo || ""} ${voce.testo || ""}`;
  if (RE_UNI.test(testo)) return "universita";
  if (RE_PROG.test(testo)) return "progetti";
  if (RE_PERS.test(testo)) return "persone";
  if (RE_PREF.test(testo)) return "preferenze";
  return "generale";
}

export function estraiParoleChiaveNeurone(testo) {
  return [...new Set(
    String(testo || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((w) => w.length >= 5 && !STOP.has(w))
  )].slice(0, 8);
}

/**
 * Costruisce il grafo { nodi, archi, conteggi } pronto per SVG 360x240.
 * Accetta { note = [], documenti = [], filtroArea = "tutte", maxNodi = 24 }.
 */
export function costruisciGrafoMemoria({ note = [], documenti = [], filtroArea = "tutte", maxNodi = 24 } = {}) {
  const voci = [];
  for (const n of Array.isArray(note) ? note : []) {
    const testo = String(n?.text || n?.testo || "").trim();
    if (!testo) continue;
    voci.push({
      id: `mem-${n.id || voci.length}`,
      rawId: n.id || null,
      source: n.source || "memoria",
      tipo: "ricordo",
      titolo: testo.slice(0, 42) + (testo.length > 42 ? "…" : ""),
      testo,
    });
  }
  for (const d of Array.isArray(documenti) ? documenti : []) {
    const nome = String(d?.nome || "").trim();
    if (!nome) continue;
    voci.push({
      id: `doc-${d.rel || nome}`,
      tipo: "documento",
      cartella: d.cartella || "Documenti",
      titolo: nome.slice(0, 38) + (nome.length > 38 ? "…" : ""),
      testo: `${d.cartella ? `${d.cartella} · ` : ""}${nome}`,
    });
  }

  const conteggi = { tutte: voci.length };
  for (const k of Object.keys(AREE_NEURONI)) conteggi[k] = 0;

  const classificati = voci.map((v) => {
    const area = classificaAreaNeurone(v);
    conteggi[area] = (conteggi[area] || 0) + 1;
    return {
      ...v,
      area,
      colore: AREE_NEURONI[area]?.colore || AREE_NEURONI.generale.colore,
      chiavi: estraiParoleChiaveNeurone(`${v.titolo} ${v.testo}`),
    };
  });

  const filtrati = (filtroArea && filtroArea !== "tutte"
    ? classificati.filter((n) => n.area === filtroArea)
    : classificati
  ).slice(0, Math.max(1, maxNodi));

  const cx = 180;
  const cy = 120;
  const ordArea = Object.keys(AREE_NEURONI);
  const perArea = new Map();
  for (const n of filtrati) {
    if (!perArea.has(n.area)) perArea.set(n.area, []);
    perArea.get(n.area).push(n);
  }

  const nodi = [];
  const areeAttive = [...perArea.keys()].sort((a, b) => ordArea.indexOf(a) - ordArea.indexOf(b));
  const numAree = Math.max(1, areeAttive.length);

  areeAttive.forEach((area, idxArea) => {
    const gruppo = perArea.get(area);
    const settore = (Math.PI * 2) / numAree;
    const angoloBase = -Math.PI / 2 + idxArea * settore;
    gruppo.forEach((n, i) => {
      const anello = i % 2 === 0 ? 1 : 0.66;
      const spread = gruppo.length === 1 ? 0 : ((i / (gruppo.length - 1)) - 0.5) * Math.min(settore * 0.78, 1.35);
      const ang = angoloBase + spread;
      const rx = 132 * anello;
      const ry = 86 * anello;
      nodi.push({
        ...n,
        x: Math.round((cx + Math.cos(ang) * rx) * 10) / 10,
        y: Math.round((cy + Math.sin(ang) * ry) * 10) / 10,
        r: n.tipo === "documento" ? 7 : 6,
      });
    });
  });

  const archi = [];
  // Collegamenti al nucleo centrale Jarvis
  for (const n of nodi) {
    archi.push({ da: "centro", a: n.id, x1: cx, y1: cy, x2: n.x, y2: n.y, tipo: "nucleo", colore: n.colore });
  }
  // Sinapsi trasversali tra nodi con parole chiave in comune (max 18 archi per tenere il grafo pulito)
  let cross = 0;
  for (let i = 0; i < nodi.length && cross < 18; i++) {
    for (let j = i + 1; j < nodi.length && cross < 18; j++) {
      const a = nodi[i];
      const b = nodi[j];
      const comune = a.chiavi.find((k) => b.chiavi.includes(k));
      if (comune) {
        archi.push({ da: a.id, a: b.id, x1: a.x, y1: a.y, x2: b.x, y2: b.y, tipo: "sinapsi", parola: comune, colore: a.colore });
        cross += 1;
      }
    }
  }

  return { centro: { x: cx, y: cy }, nodi, archi, conteggi };
}
