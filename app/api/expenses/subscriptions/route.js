import { NextResponse } from "next/server";
import { readExpensesForSubscriptions } from "@/lib/store";
import { detectSubscriptions } from "@/lib/subscriptions";
import { getTodayKey } from "@/lib/date";

export async function GET() {
  try {
    const expenses = await readExpensesForSubscriptions();
    const oggi = getTodayKey();
    return NextResponse.json(detectSubscriptions(expenses, oggi));
  } catch (error) {
    console.error("GET /api/expenses/subscriptions fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
