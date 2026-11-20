// Il giro mattutino (17 nov 2026): all'inizio della giornata, una scheda sola con le cose che contano oggi, una riga ciascuna — meteo,
// primo impegno, studio, task, pasto. Regole sui dati dell'utente: nessun modello, nessuna chiamata. Pura: tutto arriva da fuori.
const tronca = (t, n) => { const s = String(t || "").trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };

// → [{ chiave, icona, testo }], al massimo `max` righe, nell'ordine in cui si leggono.
export function giroMattutino({ meteo = null, eventiOggi = [], vociStudio = [], giorniAdEsame = null, esame = null, daFare = [], pasto = null, soloOra = (x) => x, max = 5 } = {}) {
  const righe = [];
  if (meteo && meteo.temp != null) {
    const pioggia = meteo.rainHour != null ? `, pioggia verso le ${String(meteo.rainHour).padStart(2, "0")}:00` : "";
    righe.push({ chiave: "meteo", icona: meteo.icon || "🌤", testo: `${meteo.temp}° ${String(meteo.label || "").toLowerCase()}${pioggia}`.trim() });
  }
  const conOra = (eventiOggi || []).filter((e) => e && e.start && !e.allDay).sort((a, b) => a.start.localeCompare(b.start));
  if (conOra.length) {
    const altri = (eventiOggi || []).length - 1;
    righe.push({ chiave: "impegno", icona: "📅", testo: `${soloOra(conOra[0].start)} ${tronca(conOra[0].title, 42)}${altri > 0 ? ` · +${altri}` : ""}` });
  } else if ((eventiOggi || []).length) {
    righe.push({ chiave: "impegno", icona: "📅", testo: `${tronca(eventiOggi[0].title, 48)}${eventiOggi.length > 1 ? ` · +${eventiOggi.length - 1}` : ""}` });
  } else {
    righe.push({ chiave: "impegno", icona: "📅", testo: "Nessun impegno in agenda" });
  }
  const daStudiare = (vociStudio || []).filter((v) => v.stato !== "fatto");
  if (daStudiare.length) {
    righe.push({ chiave: "studio", icona: "📚", testo: `${daStudiare[0].materia} ${tronca(daStudiare[0].testo, 30)}${daStudiare.length > 1 ? ` · +${daStudiare.length - 1}` : ""}` });
  } else if (giorniAdEsame != null && giorniAdEsame >= 0 && giorniAdEsame <= 21 && esame) {
    righe.push({ chiave: "studio", icona: "📚", testo: `${esame}: esame tra ${giorniAdEsame} ${giorniAdEsame === 1 ? "giorno" : "giorni"}` });
  }
  if ((daFare || []).length) {
    righe.push({ chiave: "task", icona: "✅", testo: `${tronca(daFare[0].title, 40)}${daFare.length > 1 ? ` · +${daFare.length - 1}` : ""}` });
  }
  if (pasto && !pasto.fatto) righe.push({ chiave: "pasto", icona: "🍽", testo: `${pasto.nome}: ${tronca(pasto.testo, 44)}` });
  return righe.slice(0, max);
}
