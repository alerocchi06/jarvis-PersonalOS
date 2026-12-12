// Reparti di spesa indovinati dalla descrizione, senza modello e senza
// chiedere niente a chi registra: un elenco di parole per categoria, la
// prima che compare vince. Serve solo a raggruppare il mese in un grafico
// a barre — nessun dato nuovo salvato, nessuna lettura in più: la scheda
// Spese ha già le voci in mano.
const RULES = [
  ["🍽 Fuori casa", ["ristorante", "pizza", "pizzeria", "sushi", "bar", "caffè", "caffe", "gelato", "gelateria", "cena", "pranzo", "aperitivo", "mc-donald", "mcdonald", "mc donald", "starbucks", "poke", "piadineria", "rosticceria", "just eat", "glovo", "deliveroo", "autogrill", "burger", "kebab", "pub", "birra", "colazione", "brioche", "panino", "trattoria", "osteria", "cocktail"]],
  ["🛒 Spesa", ["spesa", "supermercato", "esselunga", "coop", "conad", "lidl", "carrefour", "eurospin", "penny", "pam", "despar", "crai", "market", "alimentari", "macelleria", "panetteria", "panificio", "forno", "fruttivendolo", "mercato", "todis", "tigre", "iper", "sigma", "aldi", "naturasi"]],
  ["🚗 Trasporti", ["benzina", "gasolio", "carburante", "diesel", "autostrada", "pedaggio", "parcheggio", "treno", "biglietto del treno", "metro", "bus", "autobus", "taxi", "uber", "monopattino", "revisione", "bollo", "assicurazione auto", "gomme", "meccanico", "aereo", "volo", "voli", "flights", "ryanair", "easyjet", "wizz", "ita airways", "trenitalia", "italo", "flixbus", "itabus", "gtt", "atac", "free2move", "enjoy", "sharenow", "lime", "dott", "bolt", "telepass", "q8", "tamoil", "esso", "agip"]],
  ["🏠 Casa", ["affitto", "bolletta", "luce", "gas", "acqua", "condominio", "internet", "wifi", "rifiuti", "tari", "mutuo", "idraulico", "elettricista", "mobili", "ikea", "detersivi", "pulizie", "leroy merlin", "brico", "acqua e sapone", "tigotà", "tigota", "enel", "a2a", "iren"]],
  ["💊 Salute", ["farmacia", "medicina", "medicinale", "dottore", "medico", "visita", "dentista", "analisi", "occhiali", "lenti", "fisioterapia", "psicologo", "integratori", "palestra", "personal trainer", "parafarmacia", "ticket sanitario", "mcfit", "virgin active"]],
  ["💻 Tecnologia", ["mac", "macbook", "iphone", "ipad", "cuffie", "airpods", "monitor", "tastiera", "mouse", "hard disk", "ssd", "cavo", "caricatore", "computer", "pc "]],
  ["👕 Shopping", ["vestiti", "scarpe", "maglia", "pantaloni", "giacca", "zara", "h&m", "nike", "adidas", "decathlon", "amazon", "zalando", "vinted", "shein", "temu", "primark", "ovs", "bershka", "regalo", "profumo", "zaino", "borsa"]],
  ["📱 Abbonamenti", ["abbonamento", "apple.com/bill", "anthropic", "openai", "youtube", "dazn", "now tv", "rcs mediagroup", "github", "vercel", "netflix", "spotify", "disney", "prime", "icloud", "google one", "dropbox", "adobe", "chatgpt", "claude", "telefono", "sim", "vodafone", "tim ", "iliad", "fastweb", "wind"]],
  ["🎮 Svago", ["playstation store", "card 50 euro play", "cinema", "concerto", "teatro", "museo", "libro", "libri", "videogioco", "gioco", "steam", "playstation", "play store", "xbox", "nintendo", "biglietti", "festival", "discoteca", "vacanza", "hotel", "airbnb", "booking.com", "eventim", "ticketone", "vivaticket", "citiplex", "uci", "the space"]],
  ["🎲 Giochi e scommesse", ["sisal", "snai", "lottomatica", "bet365", "goldbet", "eurobet", "superenalotto", "gratta e vinci", "scommessa", "scommesse", "pokerstars"]],
  ["🎓 Studio e lavoro", ["corso", "università", "universita", "tasse", "libro di testo", "cancelleria", "commercialista", "notaio", "avvocato", "banca", "commissioni", "bollo conto"]],
];

import { categoriaImparata } from "./categorieImparate.js";

// La banca scrive i bonifici con il solo nome della persona ("Laura Bianchi"): si riconoscono dai nomi propri più comuni.
const NOMI = new Set("mario alessandra alberto alessia alice andrea angela angelo anna antonio arianna aurora beatrice benedetta bianca camilla carlo carlotta caterina chiara christian claudia claudio cristian daniele daniela dario davide debora diego domenico anna elena eleonora elisa emanuele emma enrico fabio fabrizio federica federico filippo flavio francesca francesco gabriele gaia giacomo gianluca gianni ginevra giorgia giorgio giovanni giulia giuliano giulio giuseppe greta ilaria irene jacopo laura leonardo lorenzo luca lucia luigi manuel marco margherita maria marianna marta martina massimo matilde matteo mattia maurizio michela michele mirko monica nicola nicolo noemi paola luca patrizia pietro raffaele luigi rita roberta roberto rocco rosa sabrina salvatore samuele sara serena silvia simone sofia stefania stefano tommaso valentina valeria valerio veronica vincenzo vittoria".split(" "));
const AZIENDA = /\b(srl|srls|spa|snc|sas|s\.r\.l|s\.p\.a|di)\b/;
export const BONIFICI = "👥 Persone";

function sembraPersona(testo) {
  const parole = testo.replace(/^(bonifico|ricarica|invio)( (a|per))? /, "").split(/\s+/).filter(Boolean);
  return parole.length >= 2 && parole.length <= 4 && NOMI.has(parole[0]) && !AZIENDA.test(parole.slice(2).join(" "));
}

// La parola deve stare da sola: "sim" non è dentro "Simone", "gas" non è dentro "Gaspare".
const confine = (w) => new RegExp(`(^|[^\\p{L}\\p{N}])${w.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "u");
const REGOLE = RULES.map(([label, words]) => [label, words.map(confine)]);

const OTHER = "🧾 Altro";

// Le categorie tra cui scegliere quando ne correggi una (stesse etichette di sopra, più Persone e Altro).
export const CATEGORIE = [...RULES.map(([label]) => label), BONIFICI, OTHER];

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
  for (const [label, parole] of REGOLE) {
    if (parole.some((re) => re.test(text))) return label;
  }
  return sembraPersona(text) ? BONIFICI : OTHER;
}

// Somma per categoria, dalla più cara: [{ category, total, count }].
export function groupByCategory(expenses, regole = []) {
  const totals = new Map();
  for (const e of expenses) {
    if (e.amount == null || e.kind === "entrata") continue;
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
