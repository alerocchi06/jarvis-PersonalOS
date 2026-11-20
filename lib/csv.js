// Una cella di CSV (separatore ";", come lo aprono Excel e Numbers italiani).
// Sta qui, e non dentro la rotta di export, perché è la parte che protegge
// dall'iniezione di formule e va testata da sola (tests/csv.test.mjs).
export function csvCell(value) {
  let text = String(value ?? "");
  // Excel esegue come formula una cella che inizia con = + - @ (o tab/CR):
  // la descrizione di una spesa arriva da banca e catture, testo non fidato.
  // Gli importi (anche negativi, es. rimborsi) restano numeri.
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(,\d+)?$/.test(text)) text = `'${text}`;
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
