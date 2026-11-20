import { NextResponse } from "next/server";
import { generateResetCode, hashResetCode } from "@/lib/auth";
import { canRequestPasswordReset, setPasswordResetCode } from "@/lib/store";
import { sendMessage } from "@/lib/telegram";

// Pubblica per costruzione (vedi proxy.js, /api/auth è escluso dal
// cancello) — è il punto di partenza di chi è rimasto fuori e non ha
// altro modo di rientrare. Manda il codice SOLO al chat_id già
// autorizzato a scrivere al bot (TELEGRAM_USER_ID, lo stesso controllo di
// app/api/telegram/webhook): nessun indirizzo a scelta di chi chiama.
export async function POST() {
  const chatId = process.env.TELEGRAM_USER_ID;
  if (!chatId) {
    return NextResponse.json({ error: "Nessun bot Telegram collegato — cambia la password da Vercel." }, { status: 500 });
  }

  if (!(await canRequestPasswordReset())) {
    return NextResponse.json({ error: "Hai già chiesto un codice da poco — controlla Telegram, o riprova tra un paio di minuti." }, { status: 429 });
  }

  const code = generateResetCode();
  try {
    await setPasswordResetCode(await hashResetCode(code));
    await sendMessage(chatId, `🔑 Codice per reimpostare la password: ${code}\nValido 10 minuti — se non sei stato tu, ignora questo messaggio.`);
  } catch (error) {
    console.error("invio codice di reset fallito:", error);
    return NextResponse.json({ error: "Non sono riuscito a mandare il codice — riprova." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
