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
  if (tipo === "abbonamento_scadenza") return t ? `Addebito in arrivo: ${t}` : "Addebito in arrivo";
  if (tipo === "abbonamento_cambio_prezzo") return t ? `Prezzo cambiato: ${t}` : "Prezzo abbonamento cambiato";
  return t;
}

// Le etichette delle schede della pagina, in ordine.
export const TIPI_NOTIFICA = [
  { id: "ricerca", etichetta: "Ricerche" },
  { id: "incarico", etichetta: "Incarichi" },
  { id: "posta", etichetta: "Posta" },
  { id: "esame", etichetta: "Esami" },
  { id: "sera", etichetta: "Sera" },
  { id: "abbonamento_scadenza", etichetta: "Addebiti" },
  { id: "abbonamento_cambio_prezzo", etichetta: "Cambi prezzo" },
];

// Formatta una data ISO (AAAA-MM-GG) in italiano (GG/MM/AAAA).
export function formattaDataIt(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || "");
}

function formattaEuro(valore) {
  const n = Number(valore);
  if (!Number.isFinite(n)) return "";
  return n.toFixed(2).replace(".", ",");
}

// Testo pulito (leggibile sia in "Da controllare" sia nello storico) per un addebito in arrivo.
export function testoScadenzaAbbonamento({ importo, nextDate } = {}) {
  const eur = formattaEuro(importo);
  const data = formattaDataIt(nextDate);
  return [eur ? `€ ${eur}` : null, data || null].filter(Boolean).join(" · ");
}

// Testo pulito per un cambio prezzo di un abbonamento.
export function testoCambioPrezzoAbbonamento({ oldAmount, newAmount, changePercent, direction, changeDate } = {}) {
  const vecchio = formattaEuro(oldAmount);
  const nuovo = formattaEuro(newAmount);
  const segno = direction === "diminuzione" ? "-" : "+";
  const pct = Number.isFinite(Number(changePercent)) ? ` (${segno}${Number(changePercent).toFixed(1).replace(".", ",")}%)` : "";
  const data = formattaDataIt(changeDate);
  const partePrezzo = vecchio && nuovo ? `${vecchio} → ${nuovo} €${pct}` : "Prezzo cambiato";
  return data ? `${partePrezzo} · dal ${data}` : partePrezzo;
}

// "posta_urgente" e "biglietto" stanno nella scheda della posta
export const schedaDi = (tipo) => (tipo === "posta_urgente" || tipo === "biglietto" ? "posta" : tipo);
