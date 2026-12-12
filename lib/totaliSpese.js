// I totali delle spese: oggi, ultimi 7 giorni, mese, e lo stesso tratto del mese scorso. Stava in app/api/expenses/route.js e
// confrontava la data UTC con quella di Roma: una spesa fatta dopo mezzanotte finiva nel giorno (e a volte nel mese) prima.
// Qui ogni spesa va nel giorno di Roma. Pura: provata in tests/vistaModello.test.mjs. La usano la scheda Spese e gli agenti.
import { getDateKey } from "./date.js";

export function totaliSpese(spese, oggi, adesso = new Date()) {
  const settimanaFa = adesso.getTime() - 7 * 86400000;
  // Solo le uscite: un'entrata in contanti (pensione, una mancia) non è una spesa (solo dove le entrate sono attive).
  const uscite = (spese || [])
    .filter((e) => e.amount != null && e.kind !== "entrata")
    .map((e) => ({ importo: e.amount, quando: Date.parse(e.createdAt), giorno: getDateKey(new Date(e.createdAt)) }));
  const somma = (filtro) => Math.round(uscite.filter(filtro).reduce((s, e) => s + e.importo, 0) * 100) / 100;

  const inizioMese = `${oggi.slice(0, 7)}-01`;
  // Lo stesso tratto del mese scorso (dal 1° allo stesso giorno di oggi): il confronto onesto con "mese".
  const [y, m, d] = oggi.split("-").map(Number);
  const prima = new Date(Date.UTC(y, m - 2, 1, 12));
  const inizioPrima = getDateKey(prima);
  const stessoGiorno = getDateKey(new Date(Date.UTC(prima.getUTCFullYear(), prima.getUTCMonth(), Math.min(d, 28), 12)));

  return {
    today: somma((e) => e.giorno === oggi),
    week: somma((e) => e.quando >= settimanaFa),
    month: somma((e) => e.giorno >= inizioMese),
    lastMonthToDate: somma((e) => e.giorno >= inizioPrima && e.giorno <= stessoGiorno),
  };
}
