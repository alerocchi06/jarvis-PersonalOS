// Solo nel seguito vocale di un racconto. Non tocca comandi o note.
export function seguitoVoce(testo, domanda) {
  if (!/\b(?:storia|favola|fiaba|novella)\b/i.test(domanda) ||
      !/\b(?:raccont\w*|scriv\w*|invent\w*|continua|ambienta\w*)\b/i.test(domanda)) return testo;
  return testo.replace(/^(?:ambientale|ambiente|ambienta la)\s+(?=(?:in|su|sul|sulla|al|alla|nel|nella|a)\s+\S)/i, "ambientala ");
}

export function contestoVoce(storia, domanda, lettura, agente) {
  if (!agente) return storia;
  const a = lettura.trim().slice(-700);
  return [...storia, {q:domanda.slice(0,200), a, agente}].slice(-6);
}

export function leggiTurno(frase) {
  const testo = frase.trim().replace(/^(?:ehi[ ,]+)?jarvis\b[ ,:!?]*/i, "").replace(/[.!?…]+$/, "").trim();
  if (/^(?:smetti di ascoltare|spegni il microfono|metti in pausa)$/i.test(testo)) return { tipo:"pausa" };
  if (/^(?:stop|basta|fermati|annulla|chiudi (?:la )?conversazione|fine conversazione|lascia (?:stare|perdere)|grazie basta|grazie e basta|ciao jarvis|a dopo|dimentica questa conversazione)$/i.test(testo)) return { tipo:"fine" };
  if (!testo || /^(?:aspetta|un attimo|scusa|fermo|zitto|interrompi|ehm+|mmm+)$/i.test(testo)) return { tipo:"attendi" };
  return { tipo:"dialogo", testo: testo.replace(/^(?:aspetta|fermo|interrompi|scusa)[ ,:!.…]+/i, "") };
}

// Una sola richiesta e un solo ascoltatore per turno. Gli eventi vecchi sono ignorati.
export function apriTurno({ ponte, eventi, interrompi, chiudi, id = crypto.randomUUID(), attesa = 20000 }) {
  let timer, attivo = true, interrotto = false;
  const invia = (azione, dati = {}) => ponte.postMessage({azione, id, ...dati});
  const valido = e => attivo && e.detail?.id === id;
  function fine(esito = {tipo:"fine"}) {
    if (!attivo) return;
    attivo = false;
    clearTimeout(timer);
    for (const [k,v] of gestori) eventi.removeEventListener(k,v);
    invia("fine");
    chiudi(esito);
  }
  function limite(ms) {
    clearTimeout(timer);
    timer = setTimeout(() => fine(), ms);
  }
  function inizio(e) {
    if (!valido(e) || interrotto) return;
    interrotto = true;
    interrompi();
    limite(attesa);
  }
  function ascolta() {
    if (!attivo) return;
    interrotto = false;
    invia("ascolta");
    limite(attesa);
  }
  function frase(e) {
    if (!valido(e) || typeof e.detail.frase !== "string") return;
    inizio(e);
    const esito = leggiTurno(e.detail.frase);
    if (esito.tipo === "attendi") ascolta();
    else fine(esito);
  }
  const gestori = [["jarvis:turno-inizio",inizio],["jarvis:turno-frase",frase],["jarvis:turno-fine",e => { if (valido(e)) fine(); }]];
  for (const [k,v] of gestori) eventi.addEventListener(k,v);
  invia("dialogo");
  limite(75000);
  return {
    lettura(testo) { if (attivo && !interrotto) { invia("lettura",{testo}); limite(45000); } },
    ascolta, fine,
  };
}
