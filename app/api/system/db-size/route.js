import { NextResponse } from "next/server";
import { readDatabaseSizeMb } from "@/lib/store";

// Solo per Impostazioni — quanto spazio sta usando il database rispetto
// al limite del piano gratuito Supabase (500 MB), letto una volta ogni
// tanto (chi apre Impostazioni), non un giro periodico: la dimensione
// del database non cambia da un minuto all'altro.
export async function GET() {
  try {
    const mb = await readDatabaseSizeMb();
    return NextResponse.json({ mb, limitMb: 500 });
  } catch (error) {
    console.error("dimensione database non raggiungibile:", error);
    return NextResponse.json({ mb: null, limitMb: 500 });
  }
}
