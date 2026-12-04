// Il testo breve della notifica sul telefono (13 nov 2026): una riga che dice COSA è arrivato, senza il riassunto intero (quello sta
// nella pagina Notifiche). Pura: niente rete. Il titolo e il testo intero restano com'erano, solo la notifica si accorcia.

// Accorcia a "max" caratteri sul confine di una parola, con i puntini; toglie a-capo e spazi doppi.
export function testoBreve(testo, max = 90) {
  const t = String(testo || "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const taglio = t.slice(0, max - 1);
  const ultimo = taglio.lastIndexOf(" ");
  return `${(ultimo > max * 0.5 ? taglio.slice(0, ultimo) : taglio).replace(/[\s,;:.\-–]+$/, "")}…`;
}

// La riga della notifica per tipo: dice cosa è pronto, non il contenuto.
export function rigaNotifica(tipo, { titolo = "", conteggio = 0 } = {}) {
  const t = testoBreve(titolo, 60);
  if (tipo === "ricerca") return t ? `Ricerca pronta: ${t}` : "Ricerca pronta";
  if (tipo === "incarico") return t ? `Incarico: ${t}` : "Incarico aggiornato";
  if (tipo === "posta_urgente") return t ? `Mail urgente: ${t}` : "Mail urgente";
  if (tipo === "posta") return conteggio > 0 ? (conteggio === 1 ? "1 mail importante" : `${conteggio} mail importanti`) : "Nessuna mail importante";
  return t;
}

// Le etichette delle schede della pagina, in ordine.
export const TIPI_NOTIFICA = [
  { id: "ricerca", etichetta: "Ricerche" },
  { id: "incarico", etichetta: "Incarichi" },
  { id: "posta", etichetta: "Posta" },
  { id: "esame", etichetta: "Esami" },
  { id: "sera", etichetta: "Sera" },
];

// "posta_urgente" sta nella scheda della posta
export const schedaDi = (tipo) => (tipo === "posta_urgente" || tipo === "biglietto" ? "posta" : tipo);
