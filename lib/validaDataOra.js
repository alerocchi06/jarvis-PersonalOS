// Convalida immediata di date e orari italiani + etichette di avanzamento reali (Mark XIV · C07/C10).
// Modulo puro: zero rete, zero DB.

const MESI_NOMI = [
  "Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno",
  "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre",
];

function giorniNelMese(anno, mese) {
  return new Date(Date.UTC(anno, mese, 0)).getUTCDate();
}

export function validaDataItaliana(input) {
  const s = String(input || "").trim();
  if (!s) return { ok: false, errore: "Inserisci una data (es. 19/01/2027 o 2027-01-19)." };

  let anno; let mese; let giorno;
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const itMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);

  if (isoMatch) {
    anno = Number(isoMatch[1]);
    mese = Number(isoMatch[2]);
    giorno = Number(isoMatch[3]);
  } else if (itMatch) {
    giorno = Number(itMatch[1]);
    mese = Number(itMatch[2]);
    anno = Number(itMatch[3]);
  } else {
    return { ok: false, errore: "Formato data non riconosciuto: usa GG/MM/AAAA o AAAA-MM-GG." };
  }

  if (mese < 1 || mese > 12) {
    return { ok: false, errore: `Mese ${mese} non valido: scegli un mese tra 1 e 12.` };
  }
  const maxGiorni = giorniNelMese(anno, mese);
  if (giorno < 1 || giorno > maxGiorni) {
    return { ok: false, errore: `${MESI_NOMI[mese - 1]} ${anno} ha ${maxGiorni} giorni: controlla il giorno.` };
  }
  const iso = `${String(anno).padStart(4, "0")}-${String(mese).padStart(2, "0")}-${String(giorno).padStart(2, "0")}`;
  return { ok: true, iso };
}

export function validaOrarioItaliano(input) {
  const s = String(input || "").trim();
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!m) return { ok: false, errore: "Formato orario non valido: usa HH:MM (es. 09:30)." };
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return { ok: false, errore: "Orario impossibile: le ore vanno da 00 a 23 e i minuti da 00 a 59." };
  }
  return { ok: true, orario: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}` };
}

export const PASSI_STUDIO = Object.freeze({
  lettura: "Leggo il piano…",
  calendario: "Controllo il calendario…",
  anticipo: "Simulo l’anticipo sul calendario…",
  scelta: "Scegli una fascia",
  conferma: "Verifico gli impegni e salvo…",
});

export function passoAvanzamentoStudio(fase) {
  return PASSI_STUDIO[fase] || "Controllo il calendario…";
}
