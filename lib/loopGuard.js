// Guardiano anti-loop per gli agenti (ispirato a OpenJarvis agents/loop_guard.py).
// Rileva quando un agente chiama lo stesso strumento con gli stessi argomenti più volte o fa ping-pong A→B→A→B,
// bloccando lo spreco di tempo e token e spingendolo a rispondere subito con i dati già raccolti.
// Pura, senza rete né stato esterno. Provata in tests/loopGuard.test.mjs.

function chiaveCanonica(nome, input) {
  let args = "";
  if (input && typeof input === "object" && !Array.isArray(input)) {
    const ordinati = Object.keys(input).sort().reduce((acc, k) => { acc[k] = input[k]; return acc; }, {});
    try { args = JSON.stringify(ordinati); } catch { args = String(input); }
  } else {
    try { args = JSON.stringify(input ?? null); } catch { args = String(input); }
  }
  return `${String(nome || "")}:${args}`;
}

export function creaLoopGuard({ maxIdentiche = 2, finestraPingPong = 6 } = {}) {
  const conteggi = new Map();
  const cronologia = [];

  function controlla(nome, input) {
    const chiave = chiaveCanonica(nome, input);
    const n = (conteggi.get(chiave) || 0) + 1;
    conteggi.set(chiave, n);
    cronologia.push(chiave);
    if (cronologia.length > finestraPingPong * 2) cronologia.shift();

    if (n >= maxIdentiche) {
      return {
        bloccato: true,
        motivo: `Chiamata ripetuta identica a «${nome}»: hai già questi dati. Rispondi subito all'utente senza richiamare altri strumenti.`,
      };
    }

    // Rileva ping-pong A → B → A → B nelle ultime 4 chiamate
    if (cronologia.length >= 4) {
      const len = cronologia.length;
      const a1 = cronologia[len - 4];
      const b1 = cronologia[len - 3];
      const a2 = cronologia[len - 2];
      const b2 = cronologia[len - 1];
      if (a1 === a2 && b1 === b2 && a1 !== b1) {
        return {
          bloccato: true,
          motivo: `Ciclo ripetuto tra strumenti («${nome}»): fermati e rispondi subito all'utente con ciò che hai già trovato.`,
        };
      }
    }

    return { bloccato: false, motivo: null };
  }

  return { controlla };
}
