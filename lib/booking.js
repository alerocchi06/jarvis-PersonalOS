// Condiviso tra la barra di cattura (client) e il webhook di Telegram
// (server) — chi cattura "prenota da Nobu venerdì per 4" deve avere lo
// stesso link vero, che lo faccia dal pannello o dal telefono.
//
// Google Maps viene proposto per primo, non OpenTable: verificato dal vivo
// (settembre 2026) che OpenTable ha pochissima copertura sui ristoranti
// italiani (nessun risultato per un caso reale, "EOS The Sushi Temple" a
// Roma), mentre Google mostra il bottone "Prenota" del locale collegandosi
// da solo al suo vero gestionale (Restoo, TheFork, OpenTable stesso —
// qualunque sia) tramite la scheda Google del locale. OpenTable resta
// un'alternativa per i locali internazionali/di catena, non la prima
// scelta. Entrambi restano semplici ricerche pubbliche, nessuna API né
// accordo da partner richiesto — login solo per completare la
// prenotazione, mai per cercare.
const FUSO = { timeZone: "Europe/Rome" };

export function buildOpenTableUrl({ locale, title, dataOra, numeroPersone }) {
  const params = new URLSearchParams();
  params.set("term", locale || title);
  params.set("covers", String(numeroPersone || 2));
  if (dataOra) {
    const d = new Date(dataOra);
    if (!Number.isNaN(d.getTime())) {
      // ora italiana anche quando il link lo costruisce il server (UTC)
      params.set("dateTime", d.toLocaleString("sv-SE", { ...FUSO, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(" ", "T"));
    }
  }
  return `https://www.opentable.com/s?${params.toString()}`;
}

export function buildMapsUrl(locale, title) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locale || title)}`;
}

// Stesso principio dei ristoranti: nessuna API né codice IATA richiesto,
// Google Voli risolve città e data da una ricerca in linguaggio naturale
// (verificato dal vivo, settembre 2026: "voli da Roma a Milano il 12
// settembre" restituisce voli reali FCO→LIN). Un link di ricerca, mai una
// prenotazione automatica: qui non esiste un gestionale unico come Restoo
// da automatizzare.
export function buildFlightSearchUrl({ origine, destinazione, dataOra }) {
  let query = origine ? `voli da ${origine} a ${destinazione}` : `voli per ${destinazione}`;
  if (dataOra) {
    const d = new Date(dataOra);
    if (!Number.isNaN(d.getTime())) {
      const giorno = d.toLocaleDateString("it-IT", { ...FUSO, day: "numeric", month: "long" });
      query += ` il ${giorno}`;
    }
  }
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(query)}`;
}

// Stesso pattern di Google Voli, verificato dal vivo sullo stesso dominio
// (settembre 2026): "hotel a Barcellona dal 10 al 14 ottobre" restituisce
// alloggi veri con prezzo — l'origine del volo non serve qui, ma un
// intervallo di date sì, quando la cattura lo conosce.
export function buildHotelSearchUrl({ destinazione, dataOra, viaggioFine }) {
  let query = `hotel a ${destinazione}`;
  const inizio = dataOra ? new Date(dataOra) : null;
  const fine = viaggioFine ? new Date(viaggioFine) : null;
  if (inizio && !Number.isNaN(inizio.getTime())) {
    query += ` dal ${inizio.toLocaleDateString("it-IT", { ...FUSO, day: "numeric", month: "long" })}`;
    if (fine && !Number.isNaN(fine.getTime())) {
      query += ` al ${fine.toLocaleDateString("it-IT", { ...FUSO, day: "numeric", month: "long" })}`;
    }
  }
  return `https://www.google.com/travel/hotels?q=${encodeURIComponent(query)}`;
}

// Una semplice ricerca Google, non un'API di attività — non esiste un
// gestionale unico da precompilare come per voli/hotel, ma "cose da fare
// a X" è comunque un punto di partenza pronto invece di una pagina bianca.
export function buildActivitiesSearchUrl(destinazione) {
  return `https://www.google.com/search?q=${encodeURIComponent(`cose da fare a ${destinazione}`)}`;
}

// Stesso principio del promemoria debiti (lib/mailer.js): Jarvis non manda
// niente a terzi da sola — apre WhatsApp con il testo già scritto, la
// persona lo controlla e preme invia lei stessa. wa.me vuole solo cifre,
// senza "+" né spazi.
export function buildWhatsAppUrl(phone, message) {
  const digits = String(phone || "").replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

// Numero da scrivere come lo scrive la gente ("338 123 4567", "06/1234567",
// "+39 ...") → formato internazionale per wa.me e tel:. Senza prefisso si
// assume l'Italia.
export function normalizePhone(raw) {
  let p = String(raw || "").replace(/[^\d+]/g, "");
  if (p.startsWith("00")) p = `+${p.slice(2)}`;
  if (p && !p.startsWith("+")) p = `+39${p}`;
  return p;
}

// Il messaggio da mandare al locale: Jarvis lo scrive, la persona lo
// controlla e preme invia lei stessa (stesso principio di
// buildWhatsAppUrl).
export function buildBookingMessage({ dataOra, numeroPersone, name }) {
  const n = numeroPersone || 2;
  let when = "";
  const d = dataOra ? new Date(dataOra) : null;
  if (d && !Number.isNaN(d.getTime())) {
    const day = d.toLocaleDateString("it-IT", { ...FUSO, weekday: "long", day: "numeric", month: "long" });
    const time = d.toLocaleTimeString("it-IT", { ...FUSO, hour: "2-digit", minute: "2-digit" });
    when = ` ${day} alle ${time}`;
  }
  return `Buonasera, vorrei prenotare un tavolo per ${n} ${n === 1 ? "persona" : "persone"}${when}${name ? `, a nome ${name}` : ""}. Grazie!`;
}
