// Il giro di un messaggio WhatsApp, uguale per le due strade (dic 2026):
//  - Meta (WhatsApp Cloud API): app/api/whatsapp/webhook/route.js
//  - Twilio (sandbox WhatsApp, scelto il 5 dic 2026 perché Meta non mandava l'SMS di verifica): app/api/whatsapp/webhook/twilio/route.js
// Chi chiama passa come si manda un testo (`invia`) e come si scarica un vocale (`scaricaAudio`): il resto non sa da dove arriva.
// Le stesse cose di Telegram, in solo testo: catture, domande agli agenti, vocali, «oggi», «spesa», «peso», «aiuto».
import { comandoDi, rispostaCattura, accorcia, AIUTO } from "@/lib/whatsappTesti";
import { transcribeAudio } from "@/lib/transcribe";
import { runCapture } from "@/lib/capture";
import { isQuestion } from "@/lib/question";
import { streamAgentAnswer, pickAgent } from "@/lib/agent";
import { getCalendarEvents } from "@/lib/calendar";
import { readTasksForList, readAppointmentsLight, readProfile, updateDailyLog, addShoppingListItem } from "@/lib/store";
import { getTodayKey, getDateKey } from "@/lib/date";

/** m: { da, tipo: "testo"|"audio"|"altro", testo, ... }; invia(testo); scaricaAudio(m) → Buffer. */
export async function gestisciMessaggio(m, { invia, scaricaAudio }) {
  let testo = m.testo;
  if (m.tipo === "audio") testo = await transcribeAudio(await scaricaAudio(m), "voice.ogg");
  if (m.tipo === "altro") return invia("Per ora capisco testi e vocali. Foto e documenti li leggo dall'app.");
  testo = String(testo || "").trim();
  if (!testo) return invia("Non ho capito — riprova.");

  const cmd = comandoDi(testo);
  if (cmd?.tipo === "aiuto") return invia(AIUTO);
  if (cmd?.tipo === "oggi") return invia(await testoOggi());
  if (cmd?.tipo === "peso") {
    if (!(cmd.kg >= 20 && cmd.kg <= 400)) return invia("Scrivi il peso così: «peso 82,4».");
    const kg = Math.round(cmd.kg * 100) / 100;
    await updateDailyLog(getTodayKey(), (log) => ({ ...log, health: { ...log.health, weight: kg } }));
    return invia(`⚖️ Segnato: ${kg} kg oggi.`);
  }
  if (cmd?.tipo === "spesa") {
    if (cmd.cose.length) {
      for (const name of cmd.cose) await addShoppingListItem({ id: crypto.randomUUID(), name, quantity: "", amount: null, unit: null, haveAmount: null, bought: false, inStock: false });
      return invia(`🛒 In lista: ${cmd.cose.join(", ")}`);
    }
    const profilo = await readProfile();
    const manca = (profilo.shoppingList || []).filter((i) => !i.inactive && !i.bought && !i.inStock);
    return invia(manca.length ? accorcia(`🛒 Lista della spesa (${manca.length})\n${manca.map((i) => `• ${i.name}${i.quantity ? ` — ${i.quantity}` : ""}`).join("\n")}`) : "🛒 Lista della spesa: niente da comprare.");
  }

  // una domanda vuole una risposta (stessi agenti di Telegram e della barra), il resto è una cattura
  if (isQuestion(testo)) {
    const agente = pickAgent(testo);
    let risposta = "";
    for await (const pezzo of streamAgentAnswer(testo, { agentId: agente.id })) risposta += pezzo;
    return invia(accorcia(`${agente.icona} ${agente.nome}\n\n${risposta.trim() || "Non ho una risposta."}`));
  }
  return invia(rispostaCattura(await runCapture(testo)));
}

async function testoOggi() {
  const oggi = getTodayKey();
  const tz = process.env.USER_TIMEZONE || "Europe/Rome";
  const [tasks, ical, propri] = await Promise.all([readTasksForList(), getCalendarEvents().catch(() => ({ events: [] })), readAppointmentsLight().catch(() => [])]);
  const eventi = [...ical.events, ...propri.map((a) => ({ title: a.title, start: a.start, allDay: a.allDay }))]
    .filter((e) => getDateKey(new Date(e.start)) === oggi).sort((a, b) => a.start.localeCompare(b.start));
  const righe = [`📅 Oggi, ${new Date().toLocaleDateString("it-IT", { timeZone: tz, weekday: "long", day: "numeric", month: "long" })}`, ""];
  if (!eventi.length) righe.push("Nessun impegno in calendario.");
  for (const e of eventi) righe.push(`  ${e.allDay ? "tutto il giorno" : new Date(e.start).toLocaleTimeString("it-IT", { timeZone: tz, hour: "2-digit", minute: "2-digit" })} — ${e.title}`);
  const ritardo = tasks.filter((t) => !t.completedAt && t.fascia === "in-ritardo");
  const diOggi = tasks.filter((t) => !t.completedAt && t.fascia === "oggi");
  if (ritardo.length) righe.push("", "⚠️ In ritardo:", ...ritardo.slice(0, 8).map((t) => `  • ${t.title}`));
  righe.push("", diOggi.length ? "✅ Da fare oggi:" : "✅ Nessun task per oggi.", ...diOggi.slice(0, 8).map((t) => `  • ${t.title}`));
  return accorcia(righe.join("\n"));
}
