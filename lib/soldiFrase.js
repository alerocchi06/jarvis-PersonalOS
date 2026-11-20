// La frase grande in cima alla schermata Soldi, scritta da codice (nessuna AI). Pura.
const eur = (v) => `€\u00a0${Math.round(Math.abs(Number(v))).toLocaleString("it-IT")}`;
const segno = (v) => (v > 0 ? "+" : "−");

// Una riga che dice come sta andando, senza ripetere le cifre che i riquadri sotto già mostrano (patrimonio, spese,
// conti): solo la direzione e, per il patrimonio, la variazione in percentuale — l'unica cosa che i riquadri non dicono.
export function fraseSoldi({ patrimonio = null, precedente = null, speseMese = null, mesePrima = null } = {}) {
  if (patrimonio == null) return "Non c'è ancora un'istantanea del patrimonio.";
  const parti = [];
  if (precedente != null && precedente !== 0 && patrimonio !== precedente) {
    const pct = Math.round(Math.abs((patrimonio - precedente) / Math.abs(precedente)) * 1000) / 10;
    const n = pct.toLocaleString("it-IT", { maximumFractionDigits: 1 });
    parti.push(`Il patrimonio ${patrimonio > precedente ? `è cresciuto (+${n}%)` : `è sceso (−${n}%)`}`);
  } else parti.push("Il patrimonio è fermo");
  if (speseMese != null && mesePrima != null && mesePrima > 0 && Math.round(speseMese) !== Math.round(mesePrima)) {
    parti.push(speseMese < mesePrima ? "stai spendendo meno del mese scorso" : "stai spendendo più del mese scorso");
  }
  return parti.join(" e ") + ".";
}

// Somma delle voci di un tipo nell'ultima istantanea (liquidita, investito…).
export function sommaTipo(categorie, tipo) {
  return (categorie || []).filter((c) => c.type === tipo).reduce((s, c) => s + (Number(c.value) || 0), 0);
}
