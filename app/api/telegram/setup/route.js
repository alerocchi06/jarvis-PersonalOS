import { NextResponse } from "next/server";
import { setMyCommands } from "@/lib/telegram";

// Registra il menu "/" del bot su Telegram — vedi lib/telegram.js. Da
// chiamare a mano una volta (o di nuovo se l'elenco cambia): non un
// automatismo che gira da solo, non c'è motivo di richiamarla ad ogni
// avvio. Protetta come ogni altra rotta dal cancello globale (proxy.js).
const COMMANDS = [
  { command: "oggi", description: "Impegni e task di oggi" },
  { command: "sera", description: "Riepilogo veloce della giornata" },
  { command: "libero", description: "Quando sono libero (senza dettagli privati)" },
  { command: "spese", description: "Spese e budget del mese" },
  { command: "debiti", description: "Debiti e crediti in sospeso" },
  { command: "calorie", description: "Calorie e macro mangiati oggi" },
  { command: "abitudini", description: "Abitudini e acqua di oggi" },
  { command: "prestiti", description: "Chi ha le mie cose e cosa restituire" },
  { command: "esami", description: "Prossimi esami e conto alla rovescia" },
  { command: "settimana", description: "Riepilogo della settimana" },
  { command: "umore", description: "Segna come è andata la giornata" },
  { command: "peso", description: "Segna il peso di oggi" },
  { command: "spesa", description: "Lista della spesa" },
  { command: "agenti", description: "Chi sono gli agenti e cosa hanno fatto" },
  { command: "pianificatore", description: "Chiedi al Pianificatore (agenda e task)" },
  { command: "finanze", description: "Chiedi a Finanze (soldi)" },
  { command: "salute", description: "Chiedi a Salute" },
  { command: "sport", description: "Chiedi a Sport (calcio e F1)" },
  { command: "ricerca", description: "Cerca sul web (biglietti, notizie)" },
];

export async function GET() {
  try {
    await setMyCommands(COMMANDS);
    return NextResponse.json({ ok: true, commands: COMMANDS });
  } catch (error) {
    console.error("GET /api/telegram/setup fallita:", error);
    return NextResponse.json({ error: error.message || "errore interno" }, { status: 500 });
  }
}
