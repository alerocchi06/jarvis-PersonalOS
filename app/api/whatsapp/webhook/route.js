import { NextResponse, after } from "next/server";
import { timingSafeEqual } from "@/lib/auth";
import { firmaValida, messaggiDi, comandoDi, rispostaCattura, accorcia, soloCifre, AIUTO } from "@/lib/whatsappTesti";
import { inviaTesto, scaricaMedia, whatsappConfigurato } from "@/lib/whatsapp";
import { transcribeAudio } from "@/lib/transcribe";
import { runCapture } from "@/lib/capture";
import { isQuestion } from "@/lib/question";
import { streamAgentAnswer, pickAgent } from "@/lib/agent";
import { getCalendarEvents } from "@/lib/calendar";
import { readTasksForList, readAppointmentsLight, readProfile, updateDailyLog, addShoppingListItem } from "@/lib/store";
import { getTodayKey, getDateKey } from "@/lib/date";

export const maxDuration = 60;

// Jarvis su WhatsApp (dic 2026). Resta fuori dal cancello del login (proxy.js: Meta non conosce la password) e si protegge da sé:
//  1. ogni chiamata deve avere la firma di Meta (WHATSAPP_APP_SECRET, lib/whatsappTesti.js firmaValida);
//  2. risponde SOLO al tuo numero (WHATSAPP_MIO_NUMERO): chiunque altro scriva al numero di Jarvis viene ignorato in silenzio.
// Si risponde a Meta subito (200) e si lavora dopo (after): così Meta non rimanda lo stesso messaggio, e un vocale non finisce
// salvato due volte. Le stesse cose di Telegram, in solo testo: catture, domande agli agenti, vocali, «oggi», «spesa», «peso».

// GET: la verifica che Meta fa una volta quando colleghi l'indirizzo (WHATSAPP_VERIFY_TOKEN è una parola scelta da te).
export async function GET(request) {
  const p = new URL(request.url).searchParams;
  if (p.get("hub.mode") === "subscribe" && process.env.WHATSAPP_VERIFY_TOKEN && timingSafeEqual(p.get("hub.verify_token") || "", process.env.WHATSAPP_VERIFY_TOKEN)) {
    return new NextResponse(p.get("hub.challenge") || "", { status: 200 });
  }
  return new NextResponse("no", { status: 403 });
}

const visti = new Set();   // gli id già gestiti da questa istanza (una ripetizione ravvicinata di Meta non conta due volte)

export async function POST(request) {
  const grezzo = await request.text();
  if (!firmaValida(grezzo, request.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET)) {
    return NextResponse.json({ ok: true });   // non è Meta: niente da spiegare a chi bussa
  }
  const mio = soloCifre(process.env.WHATSAPP_MIO_NUMERO);
  let corpo = null;
  try { corpo = JSON.parse(grezzo); } catch { return NextResponse.json({ ok: true }); }
  const adesso = Date.now();
  const da_fare = messaggiDi(corpo).filter((m) => mio && m.da === mio && !visti.has(m.id) && (!m.quando || adesso - m.quando < 10 * 60 * 1000));
  for (const m of da_fare) visti.add(m.id);
  if (visti.size > 500) visti.clear();
  if (da_fare.length && whatsappConfigurato()) {
    after(async () => {
      for (const m of da_fare) {
        try { await gestisci(m); }
        catch (error) {
          console.error("WhatsApp: messaggio non gestito:", error?.message || error);
          await inviaTesto(m.da, "⚠️ Qualcosa è andato storto — riprova.").catch(() => {});
        }
      }
    });
  }
  return NextResponse.json({ ok: true });
}

async function gestisci(m) {
  let testo = m.testo;
  if (m.tipo === "audio" && m.mediaId) {
    const { buffer } = await scaricaMedia(m.mediaId);
    testo = await transcribeAudio(buffer, "voice.ogg");
  }
  if (m.tipo === "altro") return inviaTesto(m.da, "Per ora capisco testi e vocali. Foto e documenti li leggo dall'app.");
  testo = String(testo || "").trim();
  if (!testo) return inviaTesto(m.da, "Non ho capito — riprova.");

  const cmd = comandoDi(testo);
  if (cmd?.tipo === "aiuto") return inviaTesto(m.da, AIUTO);
  if (cmd?.tipo === "oggi") return inviaTesto(m.da, await testoOggi());
  if (cmd?.tipo === "peso") {
    if (!(cmd.kg >= 20 && cmd.kg <= 400)) return inviaTesto(m.da, "Scrivi il peso così: «peso 82,4».");
    const kg = Math.round(cmd.kg * 100) / 100;
    await updateDailyLog(getTodayKey(), (log) => ({ ...log, health: { ...log.health, weight: kg } }));
    return inviaTesto(m.da, `⚖️ Segnato: ${kg} kg oggi.`);
  }
  if (cmd?.tipo === "spesa") {
    if (cmd.cose.length) {
      for (const name of cmd.cose) await addShoppingListItem({ id: crypto.randomUUID(), name, quantity: "", amount: null, unit: null, haveAmount: null, bought: false, inStock: false });
      return inviaTesto(m.da, `🛒 In lista: ${cmd.cose.join(", ")}`);
    }
    const profilo = await readProfile();
    const manca = (profilo.shoppingList || []).filter((i) => !i.inactive && !i.bought && !i.inStock);
    return inviaTesto(m.da, manca.length ? accorcia(`🛒 Lista della spesa (${manca.length})\n${manca.map((i) => `• ${i.name}${i.quantity ? ` — ${i.quantity}` : ""}`).join("\n")}`) : "🛒 Lista della spesa: niente da comprare.");
  }

  // una domanda vuole una risposta (stessi agenti di Telegram e della barra), il resto è una cattura
  if (isQuestion(testo)) {
    const agente = pickAgent(testo);
    let risposta = "";
    for await (const pezzo of streamAgentAnswer(testo, { agentId: agente.id })) risposta += pezzo;
    return inviaTesto(m.da, accorcia(`${agente.icona} ${agente.nome}\n\n${risposta.trim() || "Non ho una risposta."}`));
  }
  return inviaTesto(m.da, rispostaCattura(await runCapture(testo)));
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
