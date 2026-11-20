// La giornata pianificata (nov 2026): prende gli impegni che hai già oggi e i task di oggi senza un orario, e propone
// DOVE metterli nei buchi liberi. Non decide da sola: la proposta si vede, si conferma (o si annulla), e solo allora
// ogni task prende il suo orario "🕐 HH:MM" come se l'avessi scritto tu. Pura: niente rete, niente orologio.
//
// Tutto in minuti dalla mezzanotte. Un blocco non si sovrappone a un impegno, parte dopo "adesso" e lascia una pausa
// tra un task e l'altro; i task che non entrano restano fuori e vengono elencati.

const PASSO = 5;               // gli orari proposti sono sempre multipli di 5 minuti
export const MINUTI_PREDEFINITI = 30;
export const PAUSA = 10;

export const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const alza = (min) => Math.ceil(min / PASSO) * PASSO;

// occupati: [{ daMin, aMin }] impegni, lezioni e task con orario di oggi (anche sovrapposti, anche con aMin mancante = 60 minuti).
// task: [{ id, titolo, minuti? }] già nell'ordine in cui vanno messi (prima i più urgenti).
// opzioni: { adessoMin, inizioMin = 8:00, fineMin = 21:00, pausa = 10 }
export function proponiGiornata({ occupati = [], task = [], adessoMin = 0, inizioMin = 8 * 60, fineMin = 21 * 60, pausa = PAUSA } = {}) {
  const uniti = (intervalli) => {
    // gli impegni uniti in blocchi che non si toccano, ordinati
    const o = intervalli.map((x) => ({ da: x.daMin, a: x.aMin ?? x.daMin + 60 })).filter((x) => x.a > x.da).sort((p, q) => p.da - q.da);
    const out = [];
    for (const x of o) {
      const ultimo = out[out.length - 1];
      if (ultimo && x.da <= ultimo.a) ultimo.a = Math.max(ultimo.a, x.a);
      else out.push({ ...x });
    }
    return out;
  };

  const inizio = alza(Math.max(inizioMin, adessoMin));
  const blocchi = [];
  const fuori = [];
  const presi = occupati.slice();

  for (const t of task) {
    const durata = Math.max(PASSO, Math.round((Number(t.minuti) || MINUTI_PREDEFINITI) / PASSO) * PASSO);
    const impegni = uniti(presi);
    let cursore = inizio;
    let messo = null;
    for (const imp of [...impegni, { da: fineMin, a: fineMin }]) {
      // il tratto libero va da "cursore" fino all'inizio del prossimo impegno (con una pausa prima di lui)
      const finoA = Math.min(fineMin, imp.da - (imp.da < fineMin ? pausa : 0));
      if (finoA - cursore >= durata) { messo = cursore; break; }
      cursore = Math.max(cursore, alza(imp.a + pausa));
    }
    if (messo == null) { fuori.push({ id: t.id, titolo: t.titolo }); continue; }
    blocchi.push({ id: t.id, titolo: t.titolo, daMin: messo, aMin: messo + durata, da: hhmm(messo), a: hhmm(messo + durata) });
    presi.push({ daMin: messo, aMin: messo + durata });
  }
  blocchi.sort((p, q) => p.daMin - q.daMin);
  return { blocchi, fuori };
}
