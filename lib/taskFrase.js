// La frase grande in cima alla schermata Task, scritta da codice (nessuna AI). Non ripete i conteggi che le colonne
// già mostrano: dice cosa viene per primo oggi e quante cose hai chiuso. Pura.
const corto = (s, n = 70) => { const t = String(s || "").trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };

// oggi: titoli dei task in fascia "Oggi", già in ordine; chiusiOggi: quanti ne hai completati oggi.
export function fraseTask({ oggi = [], chiusiOggi = 0, aperti = 0 } = {}) {
  const parti = [];
  if (oggi.length === 0) parti.push(aperti === 0 ? "Non hai niente in sospeso." : "Per oggi non hai niente in programma.");
  else parti.push(`Per oggi: ${corto(oggi[0])}${oggi.length > 1 ? ` e altre ${oggi.length - 1}` : ""}.`);
  if (chiusiOggi > 0) parti.push(chiusiOggi === 1 ? "Ne hai chiusa 1." : `Ne hai chiuse ${chiusiOggi}.`);
  return parti.join(" ");
}
