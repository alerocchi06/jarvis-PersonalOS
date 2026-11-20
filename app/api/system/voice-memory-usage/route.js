import { NextResponse } from "next/server";
import {
  readVoiceUsageThisMonth,
  readHonchoSpendUsd,
  VOICE_MONTHLY_CHAR_CAP,
  HONCHO_LIFETIME_USD_CAP,
} from "@/lib/store";

// Solo per Impostazioni — letto una volta all'apertura, come lo spazio
// Supabase e il costo delle chiamate con ricerca web qui accanto. I due
// tetti (9.000 caratteri/mese per la voce, 18$ a vita per la memoria)
// sono decisi con l'utente per non spendere mai un euro vero — vedi
// lib/voice.js e lib/honcho.js.
export async function GET() {
  try {
    const [voiceCharacters, honchoUsd] = await Promise.all([readVoiceUsageThisMonth(), readHonchoSpendUsd()]);
    return NextResponse.json({
      voiceCharacters,
      voiceCap: VOICE_MONTHLY_CHAR_CAP,
      honchoUsd: Math.round(honchoUsd * 1000) / 1000,
      honchoCap: HONCHO_LIFETIME_USD_CAP,
    });
  } catch (error) {
    console.error("lettura utilizzo voce/memoria non riuscita:", error);
    return NextResponse.json({ voiceCharacters: 0, voiceCap: VOICE_MONTHLY_CHAR_CAP, honchoUsd: 0, honchoCap: HONCHO_LIFETIME_USD_CAP });
  }
}
