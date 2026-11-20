import { NextResponse } from "next/server";
import crypto from "crypto";
import { createLink } from "@/lib/store";

// Un PIN corto (8 caratteri), non un blob lungo — pensato per essere letto ad alta
// voce o scritto in un messaggio senza copia-incolla. Vale solo per la
// stretta di mano: /api/link/ping lo scambia subito con un segreto forte
// vero e proprio (mai digitato a mano) alla prima chiamata valida, quindi
// restare corto non indebolisce la sicurezza di quello che conta davvero
// — i collegamenti già stabiliti.
//
// Ogni chiamata crea un invito NUOVO, in più rispetto a quelli che
// esistono già — con più Jarvis collegabili insieme, generarne uno per
// un fratello non deve toccare quello già attivo con un amico.
//
// 8 caratteri (quasi mille miliardi di combinazioni, non un milione):
// lettere e cifre senza i simboli che si confondono a voce o a occhio
// (0/O, 1/I), così resta facile da dettare.
const PIN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generatePairingCode() {
  let code = "";
  for (let i = 0; i < 8; i++) code += PIN_ALPHABET[crypto.randomInt(0, PIN_ALPHABET.length)];
  return code;
}

export async function POST(request) {
  try {

    const pairingCode = generatePairingCode();
    await createLink({ incomingSecret: pairingCode, status: "invito-generato" });

    const url = `https://${request.headers.get("host")}`;
    return NextResponse.json({ url, code: pairingCode });

  } catch (error) {
    console.error("POST /api/link/invite fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
