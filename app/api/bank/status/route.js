import { NextResponse } from "next/server";
import { readBankConnection, deleteBankConnection, readBankTransactions } from "@/lib/store";
import { bankConfigured, bankRedirectUrl, disconnectBank } from "@/lib/bank";
import { getTodayKey } from "@/lib/date";

export async function GET() {
  const configured = bankConfigured();
  const connection = configured ? await readBankConnection() : null;
  let recent = [];
  let month = { in: 0, out: 0 };
  if (connection) {
    // Il mese nel fuso di casa (lib/date.js), non in UTC: la notte tra il
    // 31 e il 1° il mese in UTC sarebbe quello sbagliato.
    const monthStart = `${getTodayKey().slice(0, 7)}-01`;
    const logAndEmpty = (what) => (err) => {
      console.error(`GET /api/bank/status: lettura ${what} fallita:`, err);
      return [];
    };
    const [last, thisMonth] = await Promise.all([
      readBankTransactions({ limit: 12 }).catch(logAndEmpty("ultimi movimenti")),
      readBankTransactions({ since: monthStart, limit: 1000 }).catch(logAndEmpty("movimenti del mese")),
    ]);
    recent = last.map((t) => ({ date: t.bookingDate, amount: t.amount, currency: t.currency, direction: t.direction, name: t.counterparty || t.description }));
    for (const t of thisMonth) if (t.currency === "EUR" && t.direction !== "internal") month[t.direction === "in" ? "in" : "out"] += t.amount;
    month = { in: Math.round(month.in * 100) / 100, out: Math.round(month.out * 100) / 100 };
  }
  return NextResponse.json({
    recent,
    month,
    configured,
    redirectUrl: bankRedirectUrl(),
    connection: connection
      ? {
          aspspName: connection.aspspName,
          validUntil: connection.validUntil,
          lastSyncAt: connection.lastSyncAt,
          accounts: connection.accounts.map((a) => ({ name: a.name, currency: a.currency, balance: a.balance ?? null, balanceCurrency: a.balanceCurrency || a.currency })),
        }
      : null,
  });
}

export async function DELETE() {
  const connection = await readBankConnection();
  await disconnectBank(connection);
  await deleteBankConnection();
  return NextResponse.json({ ok: true });
}
