import { NextResponse, after } from "next/server";
import { readExpensesSince, readCashBalance, updateState, applyNetWorthDelta, applyDebtIncrement } from "@/lib/store";
import { syncDebtToPeer } from "@/lib/link";
import { haFunzione } from "@/lib/app";
import { getTodayKey } from "@/lib/date";
import { totaliSpese } from "@/lib/totaliSpese";
import { eseguiAutomazioni } from "@/lib/automazioniEsegui";
import { calcolaDivisione } from "@/lib/dividiSpesa";

// Registro di ogni spesa singola — non un saldo, una riga per volta: "gelato
// 15 euro" diventa una voce con data e importo, così si vede dove finiscono
// i contanti. La cattura la popola da sola; qui si può anche aggiungere
// a mano quando la cattura non ha preso l'importo giusto.
// I totali stanno in lib/totaliSpese.js (li usano anche gli agenti), calcolati sul giorno di Roma.
// Sessanta giorni coprono il mese corrente intero (i totali) e, nell'uso
// reale, ben più delle dodici voci che la scheda mostra.
const WINDOW_DAYS = 60;

export async function GET() {
  const from = new Date();
  from.setDate(from.getDate() - WINDOW_DAYS);
  const [expenses, cashBalance] = await Promise.all([
    readExpensesSince(from.toISOString()).then((list) => list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
    haFunzione("entrate") ? readCashBalance().catch(() => null) : Promise.resolve(undefined),
  ]);
  return NextResponse.json({ expenses, totals: totaliSpese(expenses, getTodayKey()),...(cashBalance !== undefined ? { cashBalance } : {}) });
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const amount = Number(body?.amount);
  const warrantyUntil = typeof body?.warrantyUntil === "string" && body.warrantyUntil.trim() ? body.warrantyUntil.trim() : null;
  // Scelto da chi registra la spesa, mai indovinato — vedi lib/store.js.
  const paymentMethod = ["carta", "contanti"].includes(body?.paymentMethod) ? body.paymentMethod : null;
  // Di default sì (comportamento di sempre) — false solo se scelto
  // esplicitamente ("solo resoconto", quando il patrimonio è già seguito
  // altrove e sottrarre di nuovo lo falserebbe).
  const affectsNetWorth = body?.affectsNetWorth !== false;
  // "uscita" (di sempre) o "entrata" — soldi ricevuti, non spesi (pensione, una mancia). Solo dove le entrate sono attive
  // (lib/app.js): altrove è sempre una spesa. Cambia solo il segno con cui tocca il patrimonio.
  const kind = haFunzione("entrate") && body?.kind === "entrata" ? "entrata" : "uscita";

  if (!description || !Number.isFinite(amount) || amount < 0) {
    return NextResponse.json({ error: "servono una descrizione e un importo valido" }, { status: 400 });
  }

  // Divisione opzionale con amici (stile Splitwise): registra la tua quota nelle spese
  // e i crediti verso gli altri nei debiti, in un solo colpo.
  const divisione = kind === "uscita" && body?.splitWith
    ? calcolaDivisione({ totale: amount, persone: body.splitWith, includiMe: body?.splitIncludeMe !== false })
    : null;
  const importoSpesa = divisione ? divisione.miaQuota : amount;
  const descSpesa = divisione ? `${description} (diviso in ${divisione.partecipanti})` : description;

  let expense = null;
  if (!divisione || importoSpesa > 0) {
    expense = {
      id: crypto.randomUUID(),
      description: descSpesa,
      amount: importoSpesa,
      createdAt: new Date().toISOString(),
      source: "manuale",
      warrantyUntil,
      paymentMethod,
      affectsNetWorth,
      kind,
    };

    await updateState((state) => {
      const next = { ...state, expenses: [...(state.expenses || []), expense] };
      if (!affectsNetWorth) return next;
      const delta = kind === "entrata" ? importoSpesa : -importoSpesa;
      return applyNetWorthDelta(next, delta, kind === "entrata" ? `Entrata: ${descSpesa}` : `Spesa: ${descSpesa}`, "manuale");
    });
    if (kind !== "entrata") await eseguiAutomazioni({ tipo: "spesa", importo: importoSpesa, testo: descSpesa });
  }

  if (divisione) {
    const nota = `${description} (diviso in ${divisione.partecipanti})`;
    for (const q of divisione.quote) {
      await applyDebtIncrement({ persona: q.persona, delta: q.importo, testo: nota, via: "dividi" });
      after(() => syncDebtToPeer({ persona: q.persona, delta: q.importo, testo: nota }).catch(() => {}));
    }
  }

  return NextResponse.json({ expense, divisione });
}
