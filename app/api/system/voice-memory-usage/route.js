import { NextResponse } from "next/server";
import { readVoiceUsageThisMonth, VOICE_MONTHLY_CHAR_CAP } from "@/lib/store";

// Solo per Impostazioni — letto una volta all'apertura, come lo spazio
// Supabase e il costo delle chiamate con ricerca web qui accanto. Il tetto
// (9.000 caratteri/mese per la voce) è deciso con l'utente per non spendere
// mai un euro vero — vedi lib/voice.js.
export async function GET() {
  try {
    return NextResponse.json({ voiceCharacters: await readVoiceUsageThisMonth(), voiceCap: VOICE_MONTHLY_CHAR_CAP });
  } catch (error) {
    console.error("lettura utilizzo voce non riuscita:", error);
    return NextResponse.json({ voiceCharacters: 0, voiceCap: VOICE_MONTHLY_CHAR_CAP });
  }
}
