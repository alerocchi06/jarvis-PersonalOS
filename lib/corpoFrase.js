// La frase grande in cima alla schermata Corpo: come sta andando la giornata, scritta da codice
// (nessuna AI). Pura. Peso e passi non ci sono: stanno già nei riquadri sotto, ripeterli sarebbe rumore.
const n = (v) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: 1 });

// Le abitudini non ci sono più (nov 2026): vivono in Task e Impostazioni, Corpo parla solo di cibo.
export function fraseCorpo({ kcal = null, obiettivoKcal = null, pasti = 0 } = {}) {
  if (pasti > 0 && kcal != null) return obiettivoKcal ? `Oggi sei a ${n(kcal)} kcal su ${n(obiettivoKcal)}.` : `Oggi hai mangiato ${n(kcal)} kcal.`;
  return "Oggi non hai ancora registrato pasti.";
}

// Dal più vecchio al più recente: ultimo valore e quanto è cambiato rispetto al primo della finestra.
export function andamento(valori) {
  const v = (valori || []).filter((x) => Number.isFinite(x));
  if (!v.length) return { ultimo: null, variazione: null };
  return { ultimo: v[v.length - 1], variazione: v.length > 1 ? Math.round((v[v.length - 1] - v[0]) * 10) / 10 : null };
}
