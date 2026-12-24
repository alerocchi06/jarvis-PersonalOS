const pulisci = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/[.!]+$/, "");

export function materiaStudio(q) {
  const m = q.trim().match(/^(?:proponimi|trovami|cerca|proponi|trova) (?:due|2) sessioni (?:di studio (?:per|di)|per studiare|di) (.{1,90}?)(?: questa settimana)?[.!?]?$/i);
  if (!m || /\b(?:domani|oggi|prossim[ao]|ore|alle|dalle|piano esami|luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)\b/i.test(pulisci(m[1])) || /^studio$/i.test(m[1])) return null;
  return m[1].trim();
}

// Solo risposte esplicite riferite alle schede ancora visibili.
export function sceltaStudio(q, azioni) {
  const studio = azioni.filter(a => a.giornoStudio);
  if (!studio.length) return null;
  const frase = pulisci(q);
  if (frase === "annulla" || frase === "annulla la sessione") {
    const salvate = studio.filter(a => a.undo && a.state === "ok");
    if (salvate.length === 1) return { annulla: azioni.indexOf(salvate[0]) };
    return { avviso: "Usa il pulsante Annulla della sessione salvata." };
  }
  const mOra = frase.match(/^(?:(?:solo|conferma solo|salva solo)\s+)?(?:(?:la\s+)?(lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica)\s+)?alle\s+(\d{1,2})(?::(\d{2}))?$/);
  if (mOra) {
    const giornoFiltro = mOra[1] || null;
    const hh = String(Number(mOra[2])).padStart(2, "0");
    const mm = mOra[3] != null ? mOra[3] : null;
    const oraRe = mm != null ? new RegExp(`\\b${hh}:${mm}\\b`) : new RegExp(`\\b${hh}:\\d{2}\\b`);
    const scelteOra = studio.filter((a) =>
      a.state === "pending" &&
      (!giornoFiltro || pulisci(a.giornoStudio) === giornoFiltro) &&
      oraRe.test(String(a.orarioStudio || a.testo || ""))
    );
    if (scelteOra.length === 1) return { conferma: azioni.indexOf(scelteOra[0]) };
    if (scelteOra.length > 1) return { avviso: "Ci sono più proposte con quell’orario: usa il pulsante Conferma sulla fascia giusta." };
    return { avviso: "Nessuna proposta disponibile a quell’orario. Scegli con il pulsante Conferma." };
  }
  const m = frase.match(/^(?:solo|conferma solo|salva solo) (?:la )?(lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|prima|seconda)$/);
  if (!m) return null;
  const scelte = studio.filter((a, i) => a.state === "pending" &&
    (pulisci(a.giornoStudio) === m[1] || ["prima", "seconda"][i] === m[1]));
  if (scelte.length > 1) {
    return { avviso: `Ci sono più proposte di ${m[1]}: indica quale orario preferisci (es. «solo la prima», «solo la seconda» o «alle 15») oppure usa il pulsante Conferma.` };
  }
  if (scelte.length !== 1) return { avviso: "Scegli una fascia disponibile con il pulsante Conferma." };
  return { conferma: azioni.indexOf(scelte[0]) };
}

// Intercetta solo anticipi espliciti in giorni. Altri vincoli restano al dialogo normale.
export function richiestaAnticipo(q) {
  const frase = q.trim().replace(/^archimede[, :] +/i, "");
  const m = frase.match(/^(?:se )?(?:l['’])?(?:appello|esame) di ([\p{L}\d ’'()&+-]{1,90}?) (?:è |e |viene |fosse )?anticipato di (\d{1,2}|un|uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci) giorn[oi](.*)$/iu);
  if (!m) return null;
  const coda = pulisci(m[3]).replace(/^[,.? ]+|[?.! ]+$/g, "");
  const libera = /^(?:(?:cosa (?:devo )?cambiare|cosa cambia|come mi organizzo)(?: se voglio)? ?)?(?:(?:tenere |lasciando |tenendo )?libera la domenica|con la domenica libera|senza (?:la )?domenica)?$/.test(coda);
  if (!libera && !/^(?:anche (?:la )?domenica|includi (?:la )?domenica)$/.test(coda)) return null;
  const n = m[2].toLowerCase();
  const anticipoGiorni = Number(n) || ["un","uno","due","tre","quattro","cinque","sei","sette","otto","nove","dieci"].indexOf(n);
  return { materia: m[1].trim(), anticipoGiorni: n === "un" ? 1 : anticipoGiorni, domenicaLibera: libera };
}

const dataBreve = s => s.split("-").reverse().join("/");

export function riepilogoAnticipo(p) {
  if (!p.nuova) return p.chiarimento;
  const righe = [
    p.materia + " · Appello in Università il " + dataBreve(p.originale) + ". Hai indicato il " + dataBreve(p.nuova) + " come nuova data.",
    "L’appello resta invariato. Si spostano solo le sessioni che confermi nel Calendario Jarvis.",
    p.domenicaLibera ? "Domenica libera." : "Domenica inclusa.",
  ];
  if (p.spostamenti) righe.push("Sessioni da spostare con un orario disponibile: " + p.spostamenti.length + ". Invariate: " + p.invariate + ".");
  if (p.minutiMancanti) righe.push("Mancano " + p.minutiMancanti + " minuti. Senza posto: " + p.senzaPosto.join(" · ") + ".");
  if (p.chiarimento) righe.push(p.chiarimento);
  return righe.join(" ");
}

export function nodiAppello(p, azioni) {
  if (!p?.nuova) return [];
  const stato = { pending: "Proposta", run: "Verifica", ok: "Spostata", no: "Non spostata", err: "Da verificare" };
  const testi = [
    "Esame di " + p.materia + " · " + dataBreve(p.originale) + " → " + dataBreve(p.nuova) + " (ipotesi). Data originale da Università, anticipo dalla tua richiesta.",
    ...azioni.filter(a => a.spostamento).map(a => stato[a.state] + " · Studio " + a.testo),
    ...(p.senzaPosto || []).map(s => "Senza posto · Studio " + p.materia + " · " + s),
  ];
  return testi.map((text, i) => ({ id: "appello-" + i, source: "anteprima-studio", text }));
}
