// La frase grande in cima alla schermata Incarichi, scritta da codice (nessuna AI): prima ciò che aspetta te, poi cosa
// Jarvis tiene d'occhio. Le schede sotto non mostrano questi conteggi. Pura.
export function fraseIncarichi({ osservati = 0, inAttesa = 0 } = {}) {
  const parti = [];
  if (inAttesa > 0) parti.push(inAttesa === 1 ? "1 bozza aspetta il tuo via libera." : `${inAttesa} bozze aspettano il tuo via libera.`);
  parti.push(osservati === 0 ? "Per ora non tengo d'occhio niente." : osservati === 1 ? "Tengo d'occhio 1 cosa." : `Tengo d'occhio ${osservati} cose.`);
  return parti.join(" ");
}
