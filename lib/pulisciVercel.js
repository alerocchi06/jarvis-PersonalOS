// Scelta pura dei vecchi deploy Vercel da eliminare per tenere leggero "Functions Storage" (limite 10 GB su Hobby).
// Tiene SEMPRE gli ultimi `quanti` deploy Production READY più qualsiasi deploy ancora in corso.
// Provata in tests/pulisciVercel.test.mjs.

const IN_CORSO = new Set(["BUILDING", "INITIALIZING", "QUEUED"]);

export function scegliDaTogliere(deployments = [], { quanti = 3 } = {}) {
  const n = Math.max(1, Math.floor(Number(quanti) || 3));
  const ordinati = [...(deployments || [])].sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  const daTenere = new Set();

  let tenutiProd = 0;
  for (const d of ordinati) {
    if (!d?.uid) continue;
    if (IN_CORSO.has(d.readyState)) {
      daTenere.add(d.uid);
      continue;
    }
    if (d.target === "production" && d.readyState === "READY" && tenutiProd < n) {
      daTenere.add(d.uid);
      tenutiProd += 1;
    }
  }

  return {
    tieni: ordinati.filter((d) => daTenere.has(d.uid)),
    togli: ordinati.filter((d) => d?.uid && !daTenere.has(d.uid)),
  };
}
