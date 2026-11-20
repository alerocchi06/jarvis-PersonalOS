import { NextResponse } from "next/server";
import { readExpensesForSubscriptions } from "@/lib/store";
import { detectSubscriptions } from "@/lib/subscriptions";

export async function GET() {
  try {

    const expenses = await readExpensesForSubscriptions();
    return NextResponse.json(detectSubscriptions(expenses));

  } catch (error) {
    console.error("GET /api/expenses/subscriptions fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
