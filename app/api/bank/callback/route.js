import { NextResponse } from "next/server";
import { checkState, completeBankAuthorization, syncBank } from "@/lib/bank";

// La banca rimanda qui il browser con ?code=...&state=... — protetta dal
// normale accesso (il browser porta il cookie di sessione).
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const base = (process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin).replace(/\/$/, "");
  const back = (flag) => NextResponse.redirect(`${base}/?screen=finanze&bank=${flag}`);
  if (searchParams.get("error")) return back("annullato");
  const code = searchParams.get("code");
  if (!code || !checkState(searchParams.get("state"))) return back("errore");
  try {
    await completeBankAuthorization(code);
    await syncBank().catch((e) => console.error("prima sincronizzazione banca fallita:", e));
    return back("ok");
  } catch (error) {
    console.error("GET /api/bank/callback fallita:", error);
    return back("errore");
  }
}
