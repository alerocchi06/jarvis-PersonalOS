import { NextResponse } from "next/server";
import crypto from "crypto";
import { createLink, readProfile } from "@/lib/store";
import { normalizePeerUrl } from "@/lib/safeUrl";
import { fetchT } from "@/lib/fetchTimeout";

// Chiude l'appaiamento in una sola chiamata: prende l'indirizzo e il PIN
// dell'altra istanza (fatti avere fuori da qui — messaggio, di persona),
// genera un segreto forte per sé, e chiama il suo /api/link/ping
// presentando il PIN. Se risponde bene, il collegamento è completo su
// entrambi i lati senza un secondo giro manuale — e la sua risposta
// porta già il segreto forte che sostituisce il PIN da usare per ogni
// chiamata futura verso di lui. Crea sempre un collegamento NUOVO, in
// più rispetto a quelli già attivi — collegarsi a un secondo Jarvis non
// deve toccare il primo.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const rawUrl = typeof body?.url === "string" ? body.url.trim() : "";
  // Maiuscole e senza spazi/trattini: il PIN si detta a voce o si copia da
  // un messaggio, e "abcd-efgh" deve valere come "ABCDEFGH".
  const code = typeof body?.code === "string" ? body.code.replace(/[^A-Za-z0-9]/g, "").toUpperCase() : "";
  if (!rawUrl || !code) {
    return NextResponse.json({ error: "servono l'indirizzo e il codice dell'altra istanza" }, { status: 400 });
  }
  // Solo https pubblici: l'indirizzo finisce in una fetch lato server.
  const peerUrl = normalizePeerUrl(rawUrl);
  if (!peerUrl) {
    return NextResponse.json({ error: "l'indirizzo deve essere un https pubblico (es. https://nome.vercel.app)" }, { status: 400 });
  }

  const myIncomingSecret = crypto.randomUUID();
  // L'indirizzo configurato, non l'header Host: quello lo sceglie chi chiama.
  const myUrl = process.env.NEXT_PUBLIC_APP_URL || `https://${request.headers.get("host")}`;
  const profile = await readProfile({ light: true });

  let pingRes;
  try {
    pingRes = await fetchT(`${peerUrl}/api/link/ping`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Link-Secret": code },
      body: JSON.stringify({ url: myUrl, secret: myIncomingSecret, name: profile.name || "Jarvis" }),
    });
  } catch {
    return NextResponse.json({ error: "non riesco a contattare quell'indirizzo — controllalo" }, { status: 502 });
  }
  if (!pingRes.ok) {
    return NextResponse.json({ error: "collegamento rifiutato — codice scaduto, già usato o indirizzo sbagliato" }, { status: 502 });
  }
  const peerData = await pingRes.json().catch(() => null);

  const link = await createLink({
    peerName: typeof peerData?.name === "string" ? peerData.name : null,
    peerUrl,
    outgoingSecret: typeof peerData?.secret === "string" ? peerData.secret : code,
    incomingSecret: myIncomingSecret,
    status: "collegato",
  });
  return NextResponse.json(link);
}
