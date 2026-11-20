// Reparti di spesa indovinati dalla descrizione, senza modello e senza
// chiedere niente a chi registra: un elenco di parole per categoria, la
// prima che compare vince. Serve solo a raggruppare il mese in un grafico
// a barre — nessun dato nuovo salvato, nessuna lettura in più: la scheda
// Spese ha già le voci in mano.
const RULES = [
  ["🍽 Fuori casa", ["ristorante", "pizza", "pizzeria", "sushi", "bar ", "caffè", "caffe", "gelato", "cena", "pranzo", "aperitivo", "mc-donald", "mcdonald", "burger", "kebab", "pub", "birra", "colazione", "brioche", "panino", "trattoria", "osteria", "cocktail"]],
  ["🛒 Spesa", ["spesa", "supermercato", "esselunga", "coop", "conad", "lidl", "carrefour", "eurospin", "penny", "pam ", "despar", "alimentari", "macelleria", "panetteria", "fruttivendolo", "mercato"]],
  ["🚗 Trasporti", ["benzina", "gasolio", "carburante", "diesel", "autostrada", "pedaggio", "parcheggio", "treno", "biglietto del treno", "metro", "bus", "autobus", "taxi", "uber", "monopattino", "revisione", "bollo", "assicurazione auto", "gomme", "meccanico", "aereo", "volo"]],
  ["🏠 Casa", ["affitto", "bolletta", "luce", "gas", "acqua", "condominio", "internet", "wifi", "rifiuti", "tari", "mutuo", "idraulico", "elettricista", "mobili", "ikea", "detersivi", "pulizie"]],
  ["💊 Salute", ["farmacia", "medicina", "medicinale", "dottore", "medico", "visita", "dentista", "analisi", "occhiali", "lenti", "fisioterapia", "psicologo", "integratori", "palestra", "personal trainer"]],
  ["💻 Tecnologia", ["mac", "macbook", "iphone", "ipad", "cuffie", "airpods", "monitor", "tastiera", "mouse", "hard disk", "ssd", "cavo", "caricatore", "computer", "pc "]],
  ["👕 Shopping", ["vestiti", "scarpe", "maglia", "pantaloni", "giacca", "zara", "h&m", "nike", "adidas", "decathlon", "amazon", "regalo", "profumo", "zaino", "borsa"]],
  ["📱 Abbonamenti", ["abbonamento", "netflix", "spotify", "disney", "prime", "icloud", "google one", "dropbox", "adobe", "chatgpt", "claude", "telefono", "sim", "vodafone", "tim ", "iliad", "fastweb", "wind"]],
  ["🎮 Svago", ["playstation store", "card 50 euro play", "cinema", "concerto", "teatro", "museo", "libro", "libri", "videogioco", "gioco", "steam", "playstation", "play store", "xbox", "nintendo", "biglietti", "festival", "discoteca", "vacanza", "hotel", "airbnb"]],
  ["🎓 Studio e lavoro", ["corso", "università", "universita", "tasse", "libro di testo", "cancelleria", "commercialista", "notaio", "avvocato", "banca", "commissioni", "bollo conto"]],
];

import { categoriaImparata } from "./categorieImparate.js";

const OTHER = "🧾 Altro";

// Le categorie tra cui scegliere quando ne correggi una (stesse etichette di sopra, più Altro).
export const CATEGORIE = [...RULES.map(([label]) => label), OTHER];

// Vero se le parole fisse riconoscono già questa parola (serve a capire cosa è davvero nuovo in una correzione).
export function parolaNota(parola) {
  return RULES.some(([, words]) => words.some((w) => w.trim() === parola || (w.length > 3 && parola.includes(w.trim()))));
}

// regole: le categorie imparate dalle tue correzioni (lib/categorieImparate.js): vincono sulle parole fisse.
export function categoryOf(description, regole = []) {
  const imparata = regole && regole.length ? categoriaImparata(description, regole) : null;
  if (imparata) return imparata;
  const text = (description || "").toLowerCase();
  if (!text.trim()) return OTHER;
  for (const [label, words] of RULES) {
    if (words.some((w) => text.includes(w))) return label;
  }
  return OTHER;
}

// Somma per categoria, dalla più cara: [{ category, total, count }].
export function groupByCategory(expenses, regole = []) {
  const totals = new Map();
  for (const e of expenses) {
    if (e.amount == null) continue;
    const key = categoryOf(e.description, regole);
    const prev = totals.get(key) || { category: key, total: 0, count: 0 };
    prev.total += e.amount;
    prev.count += 1;
    totals.set(key, prev);
  }
  return [...totals.values()]
    .map((r) => ({ ...r, total: Math.round(r.total * 100) / 100 }))
    .sort((a, b) => b.total - a.total);
}
