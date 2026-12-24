// La musica a 8 bit della casa (dic 2026, idea 153): una melodia corta e tranquilla che gira in loop, fatta con il Web Audio del
// browser (onde quadre, nessun file da scaricare). Parte solo quando la accendi tu (i browser non suonano niente senza un tocco).
// Solo browser. Chi la usa: components/ScreenHome.js (pulsante sotto la casa).

// la melodia: [nota MIDI o null per una pausa, durata in ottavi]; il basso fa la sua linea sotto
const MELODIA = [[72, 2], [76, 2], [79, 2], [76, 2], [74, 2], [77, 2], [81, 4], [79, 2], [77, 2], [76, 2], [74, 2], [72, 4], [null, 4],
  [69, 2], [72, 2], [76, 2], [72, 2], [71, 2], [74, 2], [79, 4], [77, 2], [76, 2], [74, 2], [71, 2], [72, 6], [null, 2]];
const BASSO = [48, 48, 53, 53, 55, 55, 48, 48, 45, 45, 50, 50, 55, 55, 48, 48];
const OTTAVO = 0.2;   // secondi

const freq = (m) => 440 * 2 ** ((m - 69) / 12);

export function creaMusica() {
  let ctx = null, timer = null, prossima = 0, passo = 0, bassoPasso = 0, volume = null;

  function nota(f, inizio, durata, tipo, gain) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tipo;
    o.frequency.value = f;
    g.gain.setValueAtTime(gain, inizio);
    g.gain.exponentialRampToValueAtTime(0.0001, inizio + durata * 0.95);
    o.connect(g).connect(volume);
    o.start(inizio);
    o.stop(inizio + durata);
  }

  // programma le note un po' in anticipo, a piccoli blocchi (così non si sente nessuno scatto)
  function programma() {
    if (!volume) return;
    // Se la scheda è rimasta in background, riallinea il cursore invece di accodare centinaia di note.
    if (prossima < ctx.currentTime - 0.1) prossima = ctx.currentTime + 0.05;
    let giri = 0;
    while (prossima < ctx.currentTime + 0.6 && giri < 8) {
      const [m, ottavi] = MELODIA[passo % MELODIA.length];
      const durata = ottavi * OTTAVO;
      if (m != null) nota(freq(m), prossima, durata, "square", 0.05);
      // il basso: una nota ogni quarto (2 ottavi), indipendente dalla melodia
      for (let k = 0; k < ottavi; k += 2) nota(freq(BASSO[bassoPasso++ % BASSO.length]), prossima + k * OTTAVO, 2 * OTTAVO, "triangle", 0.08);
      prossima += durata;
      passo++;
      giri++;
    }
  }

  return {
    get accesa() { return timer !== null; },
    accendi() {
      if (timer) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = ctx || new AC();
      ctx.resume?.();
      volume = ctx.createGain();
      volume.gain.value = 0.6;
      volume.connect(ctx.destination);
      prossima = ctx.currentTime + 0.05;
      programma();
      timer = setInterval(programma, 200);
    },
    spegni() {
      clearInterval(timer);
      timer = null;
      if (volume) { try { volume.gain.setTargetAtTime(0, ctx.currentTime, 0.05); } catch {} volume = null; }
    },
  };
}
