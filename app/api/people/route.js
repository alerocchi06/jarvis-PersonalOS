import { NextResponse } from "next/server";
import { readPeople, upsertPerson, readContattiMessaggi } from "@/lib/store";
import { normalizzaNumero } from "@/lib/messaggiMac";

// A ogni persona con un numero si aggiunge, se il Mac li ha mandati, l'ultimo scambio di messaggi (campo "messaggi").
// statPronte: le statistiche già chieste in parallelo alle persone (GET), per non fare due viaggi al database uno dopo l'altro.
async function conMessaggi(people, statPronte) {
  const stat = await (statPronte || readContattiMessaggi().catch(() => ({})));
  if (!Object.keys(stat).length) return people;
  return people.map((p) => {
    const m = stat[normalizzaNumero(p.phone || "")];
    return m ? { ...p, messaggi: m } : p;
  });
}

export async function GET() {
  const [people, stat] = await Promise.all([readPeople(), readContattiMessaggi().catch(() => ({}))]);
  return NextResponse.json(await conMessaggi(people, Promise.resolve(stat)));
}

// Una riga per nome — compleanno e numero di telefono, niente da collegare
// a un task o un debito specifico: la persona è la stessa ovunque compaia
// il suo nome (Parte 5, groupByPerson in ScreenCRM). Si scrive solo il
// campo passato nel corpo, l'altro resta quello che era.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "serve un nome" }, { status: 400 });

  const patch = {};
  if ("birthday" in body) patch.birthday = typeof body.birthday === "string" && body.birthday.trim() ? body.birthday.trim() : null;
  if ("phone" in body) patch.phone = typeof body.phone === "string" && body.phone.trim() ? body.phone.trim() : null;

  await upsertPerson(name, patch);
  const people = await readPeople();
  return NextResponse.json(await conMessaggi(people));
}
