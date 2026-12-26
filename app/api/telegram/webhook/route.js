import { NextResponse } from "next/server";
import { timingSafeEqual } from "@/lib/auth";
import { sendMessage, sendAudio, editMessageText, answerCallbackQuery, getFileUrl } from "@/lib/telegram";
import { sintetizzaVoce, voceNeuraleConfigurata } from "@/lib/voceServer";
import { vuoleRispostaVocale, preparaTestoAudioTelegram, estensioneDaMime } from "@/lib/telegramVoce";
import { transcribeAudio } from "@/lib/transcribe";
import { runCapture, fasciaFromUrgenza } from "@/lib/capture";
import { isQuestion } from "@/lib/question";
import { readWeekReview, formatWeekReview } from "@/lib/weekReview";
import { getCalendarEvents } from "@/lib/calendar";
import { splitVoiceNote } from "@/lib/splitCapture";
import { streamAgentAnswer, pickAgent } from "@/lib/agent";
import { AGENT_LIST, AGENTS } from "@/lib/agents";
import { summarizeAgents, formatAgentsText } from "@/lib/agentStats";
import { buildOpenTableUrl, buildMapsUrl, buildFlightSearchUrl, buildHotelSearchUrl, buildActivitiesSearchUrl } from "@/lib/booking";
import { removeCaptureRecord, UNDOABLE } from "@/lib/captureUndo";
import {
  updateTaskById,
  createEmailDraft,
  readEmailDraft,
  deleteEmailDraft,
  reverseDebtMovement,
  readProfile,
  readAgentRuns,
  readTasksForList,
  readAppointmentsLight,
  updateDailyLog,
  readLastTelegramUpdateId,
  createPendingCapture,
  readPendingCapture,
  deletePendingCapture,
  recordTelegramUpdateId,
  addShoppingListItem,
  readNoteDi,
  readExpensesSince,
  readDailyLog,
  readDebts,
} from "@/lib/store";
import { PERSONALIZZA_NOTE_KIND, parsePersonalizzaDaNote, abbinaComandoRapido } from "@/lib/personalizzaUtente";
import { eRichiestaDisponibilita, giorniRichiestiDaTesto, calcolaDisponibilita, formattaDisponibilita } from "@/lib/disponibilita";
import { eRichiestaSpeseMese, calcolaRiepilogoSpeseMese, formattaRiepilogoSpese } from "@/lib/riepilogoSpese";
import { eRichiestaEsami, preparaProssimiEsami, formattaEsami } from "@/lib/riepilogoEsami";
import { eRichiestaSera, componiRiepilogoSera } from "@/lib/riepilogoSera";
import { eRichiestaDebiti, preparaRiepilogoDebiti, formattaRiepilogoDebiti } from "@/lib/riepilogoDebiti";
import { eRichiestaNutrizioneOggi, componiRiepilogoNutrizione } from "@/lib/riepilogoNutrizione";
import { sendEmail } from "@/lib/mailer";
import { getTodayKey, getDateKey } from "@/lib/date";
import { fetchT } from "@/lib/fetchTimeout";
import { APP } from "@/lib/app";

export const maxDuration = 60;

// Il webhook di Telegram (Parte 4, A12). Resta fuori dal cancello per
// forza — Telegram non conosce la password — e si protegge da sola con due
// controlli: il segreto che Telegram rimanda in un'intestazione a ogni
// chiamata, e che il mittente sia il tuo identificativo. Chiunque altro
// trovi il bot viene scartato in silenzio.

const DESTINATION_LABELS = {
  task: "Task",
  persone: "Persone",
  finanze: "Finanze",
  nutrizione: "Nutrizione",
  salute: "Salute",
  obiettivi: "Obiettivi",
  memoria: "Memoria",
  debiti: "Debiti e crediti",
  calendario: "Calendario",
};

const MOODS = [
  { value: 1, emoji: "😞", label: "Pessima" },
  { value: 2, emoji: "😕", label: "Così così" },
  { value: 3, emoji: "😐", label: "Normale" },
  { value: 4, emoji: "🙂", label: "Bene" },
  { value: 5, emoji: "😄", label: "Ottima" },
];

const URGENCY_LABELS = { oggi: "Oggi", settimana: "Questa settimana", "più avanti": "Più avanti" };

export async function POST(request) {
  const secretHeader = request.headers.get("x-telegram-bot-api-secret-token");
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!expectedSecret || !secretHeader || !timingSafeEqual(secretHeader, expectedSecret)) {   // a tempo costante (dic 2026)
    // Non è Telegram (o il segreto è sbagliato): non c'è niente da
    // processare, ma si risponde comunque 200 — non è compito nostro
    // spiegare perché a chi bussa senza il segreto giusto.
    return NextResponse.json({ ok: true });
  }

  const update = await request.json().catch(() => null);

  // Telegram rimanda lo stesso update se non riceve una risposta in tempo
  // (trascrizione audio o classificazione lente, o solo un cold start) —
  // senza questo controllo la stessa nota vocale finirebbe archiviata due
  // volte. update_id cresce sempre: se non è più nuovo dell'ultimo
  // elaborato, è una ripetizione, non un messaggio nuovo. Segnato SUBITO,
  // prima di elaborare, così un secondo tentativo arrivato mentre il primo
  // è ancora in corso lo vede già e si ferma.
  if (update?.update_id != null) {
    const lastId = await readLastTelegramUpdateId().catch(() => null);
    if (lastId != null && update.update_id <= lastId) {
      return NextResponse.json({ ok: true });
    }
    await recordTelegramUpdateId(update.update_id).catch(() => {});
  }

  // La cattura — e ora anche il bot — non fallisce mai verso Telegram:
  // qualsiasi errore durante l'elaborazione si logga e la risposta HTTP
  // resta comunque 200, altrimenti Telegram riproverebbe e la stessa nota
  // finirebbe archiviata più volte (Parte 8). Ma un errore silenzioso qui
  // è indistinguibile da "nessuna risposta" per chi aspetta sul telefono
  // — un vero incidente (un giro di updateState() fallito su Supabase)
  // è passato inosservato così. Se conosciamo la chat, un avviso ci va
  // comunque, anche quando il resto è saltato a metà.
  try {
    if (update?.callback_query) {
      await handleCallbackQuery(update.callback_query);
    } else if (update?.message) {
      await handleMessage(update.message);
    }
  } catch (error) {
    console.error("errore nel webhook Telegram:", error);
    const chatId = update?.message?.chat?.id ?? update?.callback_query?.message?.chat?.id;
    if (chatId) {
      await sendMessage(chatId, "⚠️ Qualcosa è andato storto — riprova.").catch(() => {});
    }
  }

  return NextResponse.json({ ok: true });
}

async function handleMessage(message) {
  const senderId = String(message.from?.id ?? "");
  if (senderId !== process.env.TELEGRAM_USER_ID) return; // scarta chiunque non sia te

  const chatId = message.chat.id;

  let text = message.text;
  const daVocale = Boolean(!text && message.voice);
  if (daVocale) {
    const fileUrl = await getFileUrl(message.voice.file_id);
    const audioRes = await fetchT(fileUrl);
    const buffer = Buffer.from(await audioRes.arrayBuffer());
    text = await transcribeAudio(buffer, "voice.ogg");
  }

  // Una foto (scontrino, scheda della dieta) arrivava qui come "non ho
  // capito", che suona come un errore di chi scrive. Leggerla da qui
  // vorrebbe dire registrare spese senza la revisione delle righe e la
  // scelta carta/contanti che l'app chiede sempre — quindi si dice dove
  // farlo, non si indovina.
  if (!text && (message.photo || message.document)) {
    await sendMessage(chatId, "Le foto le leggo solo dall'app: Finanze → Spese → icona fotocamera per uno scontrino, Salute → La mia dieta per la scheda della dieta.");
    return;
  }

  if (!text || !text.trim()) {
    await sendMessage(chatId, "Non ho capito — riprova.");
    return;
  }

  // Nei gruppi Telegram scrive i comandi come "/finanze@NomeDelBot": via il nome.
  text = text.trim().replace(/^(\/\w+)@\w+/, "$1");

  // /agenti: chi sono, dove girano (Claude o gratis) e cosa hanno fatto di
  // recente — senza modello, dal registro delle risposte.
  if (/^\/agenti\b/i.test(text)) {
    const { runs } = await readAgentRuns(500);
    await sendMessage(chatId, formatAgentsText(summarizeAgents(AGENT_LIST, runs, { sinceMs: 7 * 86400000 }), 7).slice(0, 4000));
    return;
  }
  // In un gruppo risponde solo con agenti che usano dati pubblici o d'agenda: soldi,
  // salute, persone e memoria si chiedono in privato — un gruppo può avere altri membri.
  const inGroup = message.chat.type !== "private";
  const notForGroup = "Questa domanda tocca dati privati: scrivimi in privato e ti rispondo lì.";

  // /<agente> domanda: parla con quell'agente in particolare (es. "/finanze
  // quanto ho speso?"), senza lasciar scegliere alle parole. L'Esecutore no: le
  // sue proposte servono i pulsanti Conferma della Modalità Jarvis.
  const direct = text.match(/^\/(\w+)(?:\s+([\s\S]+))?$/);
  const directId = direct ? direct[1].toLowerCase() : null;
  if (directId && Object.hasOwn(AGENTS, directId)) {
    const agent = AGENTS[directId];
    if (agent.id === "operativo") {
      await sendMessage(chatId, `⚡ Le azioni (registrare, completare, comandare il Mac) le preparo dalla Modalità ${APP.nome} nell'app, dove puoi toccare Conferma.`);
      return;
    }
    if (!direct[2]) {
      await sendMessage(chatId, `${agent.icona} ${agent.nome}: scrivi la domanda dopo il comando, per esempio «/${agent.id} ...».`);
      return;
    }
    if (inGroup && !agent.gratis) {
      await sendMessage(chatId, notForGroup);
      return;
    }
    const rispondiVoce = vuoleRispostaVocale({ daVocale, testo: text });
    let answer = "";
    for await (const chunk of streamAgentAnswer(direct[2].trim(), { agentId: agent.id, voce: rispondiVoce })) answer += chunk;
    const pulita = answer.trim();
    await sendMessage(chatId, `${agent.icona} ${agent.nome}\n\n${pulita.slice(0, 3900) || "Non ho una risposta."}`);
    if (rispondiVoce && pulita && voceNeuraleConfigurata()) {
      const testoAudio = preparaTestoAudioTelegram(pulita);
      if (testoAudio) {
        const audio = await sintetizzaVoce(testoAudio, { maxChars: 900 }).catch(() => null);
        if (audio?.buffer) {
          const ext = estensioneDaMime(audio.mime);
          await sendAudio(chatId, audio.buffer, { filename: `jarvis.${ext}`, mimeType: audio.mime, title: `${APP.nome} · ${agent.nome}` }).catch(() => {});
        }
      }
    }
    return;
  }

  // Comandi secchi, senza modello: /settimana è la stessa scheda "La tua
  // settimana" di Review, in testo. Un comando sconosciuto va avanti come
  // una cattura normale (non è compito nostro indovinare cosa volesse dire).
  if (/^\/settimana\b/i.test(text.trim())) {
    // come le domande: la settimana e la giornata contengono dati privati, in un gruppo possono leggerli altri
    if (inGroup) { await sendMessage(chatId, notForGroup); return; }
    const review = await readWeekReview();
    await sendMessage(chatId, formatWeekReview(review));
    return;
  }
  // /oggi: la giornata in un messaggio — impegni (calendario esterno +
  // appuntamenti propri), task in ritardo e di oggi. Lo stesso contenuto
  // del riepilogo del mattino, ma quando lo chiedi tu, con letture leggere.
  if (/^\/oggi\b/i.test(text.trim())) {
    if (inGroup) { await sendMessage(chatId, notForGroup); return; }
    const today = getTodayKey();
    const tz = process.env.USER_TIMEZONE || "Europe/Rome";
    const [tasks, ical, own] = await Promise.all([
      readTasksForList(),
      getCalendarEvents().catch(() => ({ events: [] })),
      readAppointmentsLight().catch(() => []),
    ]);
    const events = [...ical.events, ...own.map((a) => ({ title: a.title, start: a.start, allDay: a.allDay }))]
      .filter((e) => getDateKey(new Date(e.start)) === today)
      .sort((a, b) => a.start.localeCompare(b.start));
    const lines = [`📅 Oggi, ${new Date().toLocaleDateString("it-IT", { timeZone: tz, weekday: "long", day: "numeric", month: "long" })}`, ""];
    if (events.length === 0) lines.push("Nessun impegno in calendario.");
    for (const e of events) {
      const time = e.allDay ? "tutto il giorno" : new Date(e.start).toLocaleTimeString("it-IT", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
      lines.push(`  ${time} — ${e.title}`);
    }
    const overdue = tasks.filter((t) => !t.completedAt && t.fascia === "in-ritardo");
    const todayTasks = tasks.filter((t) => !t.completedAt && t.fascia === "oggi");
    if (overdue.length) {
      lines.push("", "⚠️ In ritardo:");
      for (const t of overdue.slice(0, 8)) lines.push(`  • ${t.title}`);
    }
    lines.push("", todayTasks.length ? "✅ Da fare oggi:" : "✅ Nessun task per oggi.");
    for (const t of todayTasks.slice(0, 8)) lines.push(`  • ${t.title}`);
    await sendMessage(chatId, lines.join("\n").slice(0, 4000));
    return;
  }
  // /umore: le stesse cinque facce di "Chiudi la giornata", come pulsanti
  // — un tocco e il giorno è segnato (health.mood, vedi /api/health/mood).
  if (/^\/umore\b/i.test(text.trim())) {
    if (inGroup) { await sendMessage(chatId, notForGroup); return; }
    await sendMessage(chatId, "Com'è andata oggi?", {
      inline_keyboard: [MOODS.map((m) => ({ text: m.emoji, callback_data: `mood:${m.value}` }))],
    });
    return;
  }
  // /peso 122,5 → la pesata di oggi (health.weight, come dalla Scorciatoia
  // e dalla scheda Salute). Senza numero dice come si usa.
  if (/^\/peso\b/i.test(text.trim())) {
    if (inGroup) { await sendMessage(chatId, notForGroup); return; }
    const raw = text.trim().replace(/^\/peso\s*/i, "").replace(",", ".");
    const kg = Number(raw);
    if (!Number.isFinite(kg) || kg < 20 || kg > 400) {
      await sendMessage(chatId, "Scrivi il peso dopo il comando, es. «/peso 82,4».");
      return;
    }
    const value = Math.round(kg * 100) / 100;
    await updateDailyLog(getTodayKey(), (log) => ({ ...log, health: { ...log.health, weight: value } }));
    await sendMessage(chatId, `⚖️ Segnato: ${value} kg oggi.`);
    return;
  }
  // "/spesa latte, uova" → aggiunge alla lista (senza modello); "/spesa"
  // da solo la mostra.
  const spesaAdd = text.trim().match(/^\/spesa\s+(.+)$/i);
  if (spesaAdd) {
    if (inGroup) { await sendMessage(chatId, notForGroup); return; }
    const names = spesaAdd[1].split(/\s*,\s*|\s+e\s+/).map((n) => n.trim()).filter(Boolean);
    // Una voce alla volta con la stessa RPC atomica usata dalla scheda
    // Salute (migration 044) — non più il giro readState()/updateState()
    // sull'intera colonna shopping_list, esposto alla stessa race di
    // due scritture quasi simultanee che si cancellano a vicenda (qui
    // ancora più probabile: chi scrive da qui può benissimo capitare
    // nello stesso istante di chi tocca la lista dall'app).
    for (const name of names) {
      await addShoppingListItem({ id: crypto.randomUUID(), name, quantity: "", amount: null, unit: null, haveAmount: null, bought: false, inStock: false });
    }
    await sendMessage(chatId, `🛒 In lista: ${names.join(", ")}`);
    return;
  }
  if (/^\/spesa\b/i.test(text.trim())) {
    if (inGroup) { await sendMessage(chatId, notForGroup); return; }
    const profile = await readProfile();
    const missing = (profile.shoppingList || []).filter((i) => !i.inactive && !i.bought && !i.inStock);
    if (missing.length === 0) {
      await sendMessage(chatId, "🛒 Lista della spesa: niente da comprare.");
      return;
    }
    const byGroup = new Map();
    for (const i of missing) {
      const g = i.category || "altro";
      if (!byGroup.has(g)) byGroup.set(g, []);
      byGroup.get(g).push(`• ${i.name}${i.quantity ? ` — ${i.quantity}` : ""}`);
    }
    const body = [...byGroup].map(([g, rows]) => `${g.toUpperCase()}\n${rows.join("\n")}`).join("\n\n");
    await sendMessage(chatId, `🛒 Lista della spesa (${missing.length})\n\n${body}`.slice(0, 4000));
    return;
  }

  // Comandi rapidi personalizzati dall'utente (0 ms, zero AI) prima di catture o agenti.
  let personalizza = null;
  if (!inGroup) {
    personalizza = await readNoteDi(PERSONALIZZA_NOTE_KIND).then(parsePersonalizzaDaNote).catch(() => null);
    const rapido = abbinaComandoRapido(text, personalizza?.comandi);
    if (rapido) {
      await sendMessage(chatId, rapido.risposta.slice(0, 4000));
      return;
    }
  }

  if (!inGroup && eRichiestaDisponibilita(text)) {
    const [ical, propri] = await Promise.all([
      getCalendarEvents().catch(() => ({ events: [] })),
      readAppointmentsLight().catch(() => []),
    ]);
    const giorni = calcolaDisponibilita([...(ical.events || []), ...(propri || [])], {
      giorni: giorniRichiestiDaTesto(text),
      timeZone: process.env.USER_TIMEZONE || "Europe/Rome",
    });
    await sendMessage(chatId, formattaDisponibilita(giorni).replace(/\*/g, "").slice(0, 4000));
    return;
  }

  if (!inGroup && eRichiestaSpeseMese(text)) {
    const oggiKey = getTodayKey();
    const inizioMese = `${oggiKey.slice(0, 8)}01T00:00:00.000Z`;
    const [expenses, profilo] = await Promise.all([
      readExpensesSince(inizioMese).catch(() => []),
      readProfile({ light: true }).catch(() => ({})),
    ]);
    await sendMessage(chatId, formattaRiepilogoSpese(calcolaRiepilogoSpeseMese(expenses, { oggiKey, budgets: profilo.expenseBudgets || {} })).replace(/\*/g, "").slice(0, 4000));
    return;
  }

  if (!inGroup && eRichiestaEsami(text)) {
    const profilo = await readProfile().catch(() => ({}));
    const esami = preparaProssimiEsami(profilo.university?.exams || [], { oggiKey: getTodayKey(), timeZone: process.env.USER_TIMEZONE || "Europe/Rome" });
    await sendMessage(chatId, formattaEsami(esami).replace(/\*/g, "").slice(0, 4000));
    return;
  }

  if (!inGroup && eRichiestaSera(text)) {
    const oggiKey = getTodayKey();
    const da2g = new Date(Date.now() - 2 * 86400000).toISOString();
    const [tasks, dailyLog, expenses, ical, propri, profilo] = await Promise.all([
      readTasksForList().catch(() => []),
      readDailyLog(oggiKey).catch(() => null),
      readExpensesSince(da2g).catch(() => []),
      getCalendarEvents().catch(() => ({ events: [] })),
      readAppointmentsLight().catch(() => []),
      readProfile({ light: true }).catch(() => ({})),
    ]);
    await sendMessage(chatId, componiRiepilogoSera({
      oggiKey,
      tasks,
      dailyLog,
      expenses,
      events: [...(ical.events || []), ...(propri || [])],
      calorieGoal: profilo.calorieGoal || null,
      timeZone: process.env.USER_TIMEZONE || "Europe/Rome",
    }).replace(/\*/g, "").slice(0, 4000));
    return;
  }

  if (!inGroup && eRichiestaDebiti(text)) {
    const debts = await readDebts().catch(() => []);
    await sendMessage(chatId, formattaRiepilogoDebiti(preparaRiepilogoDebiti(debts)).replace(/\*/g, "").slice(0, 4000));
    return;
  }

  if (!inGroup && eRichiestaNutrizioneOggi(text)) {
    const oggiKey = getTodayKey();
    const [dailyLog, profilo] = await Promise.all([
      readDailyLog(oggiKey).catch(() => null),
      readProfile({ light: true }).catch(() => ({})),
    ]);
    await sendMessage(chatId, componiRiepilogoNutrizione({ dailyLog, calorieGoal: profilo.calorieGoal || null }).replace(/\*/g, "").slice(0, 4000));
    return;
  }

  // Una domanda ("quanto ho speso questo mese?") vuole una risposta, non
  // un archivio: stessa regola e stessa memoria della barra di cattura
  // (isQuestion, streamAnswer). Prima finiva archiviata come una cattura.
  if (isQuestion(text)) {
    // La risposta porta il nome dell'agente che l'ha data: in un gruppo si
    // vede chi ha risposto.
    const agent = pickAgent(text.trim());
    if (inGroup && !agent.gratis) {
      await sendMessage(chatId, notForGroup);
      return;
    }
    const rispondiVoce = vuoleRispostaVocale({ daVocale, testo: text });
    let answer = "";
    for await (const chunk of streamAgentAnswer(text.trim(), { agentId: agent.id, voce: rispondiVoce, personalizza })) answer += chunk;
    const pulita = answer.trim();
    // Telegram accetta al massimo 4096 caratteri per messaggio.
    await sendMessage(chatId, `${agent.icona} ${agent.nome}\n\n${pulita.slice(0, 3900) || "Non ho una risposta."}`);
    if (rispondiVoce && pulita && voceNeuraleConfigurata()) {
      const testoAudio = preparaTestoAudioTelegram(pulita);
      if (testoAudio) {
        const audio = await sintetizzaVoce(testoAudio, { maxChars: 900 }).catch(() => null);
        if (audio?.buffer) {
          const ext = estensioneDaMime(audio.mime);
          await sendAudio(chatId, audio.buffer, { filename: `jarvis.${ext}`, mimeType: audio.mime, title: `${APP.nome} · ${agent.nome}` }).catch(() => {});
        }
      }
    }
    return;
  }

  // Una nota vocale lunga può contenere più cose ("richiamare Marco per il
  // progetto e anche comprare il latte, e sabato ho la palestra"): stessa
  // soglia e stesso divisore della barra di cattura, e come lì si chiede
  // prima di registrare separate (Parte 6). I frammenti aspettano il sì in
  // pending_captures (migration 033); se la tabella non c'è ancora si va
  // avanti come prima, una cattura sola.
  if (text.trim().length >= MULTI_CAPTURE_MIN_LENGTH) {
    const fragments = await splitVoiceNote(text.trim()).catch(() => null);
    if (Array.isArray(fragments) && fragments.length > 1) {
      let pendingId = null;
      try {
        pendingId = await createPendingCapture({
          original: text.trim(),
          fragments,
          telegramChatId: chatId,
          expiresAt: new Date(Date.now() + PENDING_CAPTURE_TTL_MS).toISOString(),
        });
      } catch (error) {
        console.error("catture multiple: pending_captures non disponibile, cattura singola:", error.message);
      }
      if (pendingId) {
        const list = fragments.map((f, i) => `${i + 1}. ${f}`).join("\n");
        await sendMessage(chatId, `Ci ho sentito ${fragments.length} cose diverse:\n\n${list}\n\nLe registro separate?`, {
          inline_keyboard: [[
            { text: `✅ Sì, ${fragments.length} separate`, callback_data: `multi:sep:${pendingId}` },
            { text: "Una sola", callback_data: `multi:one:${pendingId}` },
            { text: "🗑 Annulla", callback_data: `multi:no:${pendingId}` },
          ]],
        });
        return;
      }
    }
  }

  await replyForCapture(chatId, await runCapture(text.trim()));
}

// Stessa soglia di components/CaptureBar.js: caratteri, non parole — una
// frase come "gelato 15 euro" resta ben sotto, una nota dettata di getto
// la supera quasi sempre.
const MULTI_CAPTURE_MIN_LENGTH = 60;
const PENDING_CAPTURE_TTL_MS = 30 * 60 * 1000;

// La risposta a una cattura andata a buon fine — conferma, pulsanti per
// correggere l'urgenza o cancellare, link utili. Usata sia per il
// messaggio singolo sia per ogni frammento di una nota divisa.
async function replyForCapture(chatId, result) {
  // "Elimina l'appuntamento del 15" non ha creato niente — ha tolto
  // qualcosa che c'era già. Conferma diversa, niente pulsanti.
  if (result.azione === "elimina") {
    if (result.trovato) {
      const when = new Date(result.dataOra).toLocaleString("it-IT", {
        timeZone: process.env.USER_TIMEZONE || "Europe/Rome",
        weekday: "short",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
      await sendMessage(chatId, `🗑 Eliminato: "${result.titolo}" — ${when}`);
    } else if (result.ambiguo) {
      const lines = result.opzioni
        .map((o) => {
          const when = new Date(o.dataOra).toLocaleString("it-IT", {
            timeZone: process.env.USER_TIMEZONE || "Europe/Rome",
            weekday: "short",
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          });
          return `• "${o.titolo}" — ${when}`;
        })
        .join("\n");
      await sendMessage(chatId, `Ho trovato più di un appuntamento — quale intendi?\n${lines}\n\nRiprova specificando meglio l'orario o il titolo.`);
    } else {
      await sendMessage(chatId, "Non ho trovato nessun appuntamento che corrisponda.");
    }
    return;
  }

  // "Manda una mail a..." non scrive né manda niente da sola — la bozza
  // aspetta un sì esplicito dal pulsante qui sotto (Parte 6, e la regola
  // di sicurezza generale: mandare un messaggio per conto dell'utente
  // vuole un sì esplicito, ogni volta).
  if (result.destinazione === "email") {
    if (!result.trovato) {
      await sendMessage(chatId, "Non sono riuscito a scrivere la mail — riprova specificando meglio.");
      return;
    }
    const draftId = await createEmailDraft({ to: result.destinatario, subject: result.oggetto, body: result.corpo });
    await sendMessage(
      chatId,
      `✉️ Bozza per ${result.destinatario}\n\nOggetto: ${result.oggetto}\n\n${result.corpo}`,
      {
        inline_keyboard: [[
          { text: "✅ Manda", callback_data: `email:send:${draftId}` },
          { text: "🗑 Annulla", callback_data: `email:discard:${draftId}` },
        ]],
      }
    );
    return;
  }

  const label = DESTINATION_LABELS[result.destinazione] || result.destinazione;

  // I pulsanti per correggere l'urgenza hanno senso solo per gli elementi
  // che sono finiti nel CRM — è lì che l'urgenza decide la fascia. Il
  // pulsante Elimina compare ogni volta che la cattura ha scritto un
  // record cancellabile (recordId non nullo) — così un errore di battitura
  // o di interpretazione si corregge subito, dalla stessa conversazione.
  const rows = [];
  if (result.taskId) {
    rows.push([
      { text: "Oggi", callback_data: `urg:${result.taskId}:oggi` },
      { text: "Settimana", callback_data: `urg:${result.taskId}:settimana` },
      { text: "Più avanti", callback_data: `urg:${result.taskId}:più avanti` },
    ]);
  }
  if (result.recordId) {
    rows.push([{ text: "🗑 Elimina", callback_data: `del:${result.destinazione}:${result.recordId}` }]);
  }
  // Stessi due link della barra di cattura sul pannello (vedi lib/booking.js)
  // — da telefono, via Telegram, è probabilmente dove arriva per primo
  // "prenota da Nobu venerdì per 4": senza questi, chi cattura da qui non
  // vedeva nessun link, solo la conferma testuale. Maps per primo — vedi
  // il commento in lib/booking.js sul perché.
  if (result.destinazione === "calendario" && result.richiedePrenotazione) {
    rows.push([{ text: "📍 Apri su Google Maps", url: buildMapsUrl(result.locale, result.titolo) }]);
    rows.push([
      { text: "🍽 Cerca su OpenTable", url: buildOpenTableUrl({ locale: result.locale, title: result.titolo, dataOra: result.dataOra, numeroPersone: result.numeroPersone }) },
    ]);
  }
  if (result.destinazione === "calendario" && result.origineVolo && result.destinazioneVolo) {
    rows.push([
      { text: "✈️ Cerca voli su Google", url: buildFlightSearchUrl({ origine: result.origineVolo, destinazione: result.destinazioneVolo, dataOra: result.dataOra }) },
    ]);
  }
  if (result.destinazione === "calendario" && result.viaggioDestinazione) {
    rows.push([
      { text: "✈️ Voli", url: buildFlightSearchUrl({ destinazione: result.viaggioDestinazione, dataOra: result.dataOra }) },
      { text: "🏨 Hotel", url: buildHotelSearchUrl({ destinazione: result.viaggioDestinazione, dataOra: result.dataOra, viaggioFine: result.viaggioFine }) },
    ]);
    rows.push([{ text: "🗺️ Cose da fare", url: buildActivitiesSearchUrl(result.viaggioDestinazione) }]);
  }
  const replyMarkup = rows.length ? { inline_keyboard: rows } : undefined;

  // Per un appuntamento la conferma dice anche quando — "salvato" e basta
  // non dice se ha capito il giorno giusto.
  const when =
    result.destinazione === "calendario" && result.dataOra
      ? " — " +
        new Date(result.dataOra).toLocaleString("it-IT", {
          timeZone: process.env.USER_TIMEZONE || "Europe/Rome",
          weekday: "short",
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "";

  // Il caricamento vero del biglietto (una foto) resta solo sul pannello
  // web — richiede uno stato in sospeso tra due messaggi separati, non
  // qualcosa da improvvisare qui. Ma da qui a non dire NIENTE (com'era
  // prima) c'è di mezzo almeno avvisare che serve, così non si scopre la
  // sera dell'evento.
  const documentHint =
    result.destinazione === "calendario" && result.richiedeDocumento
      ? "\n\n🎫 Di solito serve un biglietto per questo — carica la foto dal pannello quando puoi."
      : "";

  await sendMessage(chatId, `→ ${label}: "${result.titolo}"${when}${documentHint}`, replyMarkup);
}

const callbackInCorso = new Set();

async function handleCallbackQuery(callbackQuery) {
  // Nei callback_query il mittente sta in callback_query.from, non in
  // message.from — è un'insidia facile da sbagliare (Parte 4, A12).
  const senderId = String(callbackQuery.from?.id ?? "");
  if (senderId !== process.env.TELEGRAM_USER_ID) {
    await answerCallbackQuery(callbackQuery.id);
    return;
  }

  const [action, param1, param2] = (callbackQuery.data || "").split(":");

  if (action === "urg" && param1 && param2) {
    const taskId = param1;
    const urgenza = param2;
    const fascia = fasciaFromUrgenza(urgenza);
    await updateTaskById(taskId, { fascia });
    await answerCallbackQuery(callbackQuery.id, `Spostato a: ${URGENCY_LABELS[urgenza] || urgenza}`);
    return;
  }

  // Nota vocale divisa in più cose (vedi handleMessage): sì → una
  // cattura per frammento, ognuna con la sua conferma e i suoi pulsanti;
  // "una sola" → il testo originale intero; annulla → niente. In ogni
  // caso i pulsanti spariscono dal messaggio, così un secondo tocco non
  // registra due volte.
  if (action === "multi" && param1 && param2) {
    const lockKey = `multi:${param2}`;
    if (callbackInCorso.has(lockKey)) {
      await answerCallbackQuery(callbackQuery.id, "Già in corso…");
      return;
    }
    callbackInCorso.add(lockKey);
    try {
      const pending = await readPendingCapture(param2).catch(() => null);
      const message = callbackQuery.message;
      if (!pending || new Date(pending.expiresAt) < new Date()) {
        await answerCallbackQuery(callbackQuery.id, "Non più valida");
        if (message) await editMessageText(message.chat.id, message.message_id, `${message.text || ""}\n\n⏱ Scaduta — rimanda la nota.`);
        return;
      }
      await deletePendingCapture(pending.id).catch(() => {});
      if (param1 === "no") {
        await answerCallbackQuery(callbackQuery.id, "Annullata");
        if (message) await editMessageText(message.chat.id, message.message_id, `${message.text || ""}\n\n🗑 Annullata.`);
        return;
      }
      await answerCallbackQuery(callbackQuery.id, param1 === "sep" ? "Registro…" : "Registro una sola…");
      const chatId = message?.chat?.id ?? pending.telegramChatId;
      if (message) {
        await editMessageText(message.chat.id, message.message_id, `${message.text || ""}\n\n${param1 === "sep" ? `✅ Registrate ${pending.fragments.length} separate:` : "✅ Registrata come una sola:"}`);
      }
      const texts = param1 === "sep" ? pending.fragments : [pending.original];
      for (const fragment of texts) {
        await replyForCapture(chatId, await runCapture(fragment));
      }
      return;
    } finally {
      callbackInCorso.delete(lockKey);
    }
  }

  if (action === "email" && param1 && param2) {
    const draftId = param2;
    const message = callbackQuery.message;
    const lockKey = `email:${draftId}`;
    if (callbackInCorso.has(lockKey)) {
      await answerCallbackQuery(callbackQuery.id, "Già in corso…");
      return;
    }
    callbackInCorso.add(lockKey);
    try {
      const draft = await readEmailDraft(draftId);

      if (!draft) {
        await answerCallbackQuery(callbackQuery.id, "Bozza non più disponibile");
        return;
      }

      if (param1 === "discard") {
        await deleteEmailDraft(draftId);
        await answerCallbackQuery(callbackQuery.id, "Annullata");
        if (message) await editMessageText(message.chat.id, message.message_id, `${message.text || ""}\n\n🗑 Annullata`);
        return;
      }

      if (param1 === "send") {
        // Elimina la bozza PRIMA di inviare per impedire doppi invii da doppio tocco o retry Telegram.
        await deleteEmailDraft(draftId);
        try {
          await sendEmail({ to: draft.to, subject: draft.subject, body: draft.body });
          await answerCallbackQuery(callbackQuery.id, "Mandata");
          if (message) await editMessageText(message.chat.id, message.message_id, `${message.text || ""}\n\n✅ Mandata a ${draft.to}`);
        } catch (e) {
          await answerCallbackQuery(callbackQuery.id, "Invio fallito");
          if (message) await editMessageText(message.chat.id, message.message_id, `${message.text || ""}\n\n⚠️ Invio fallito: ${e.message}. Richiedi una nuova bozza per riprovare.`);
        }
        return;
      }
    } finally {
      callbackInCorso.delete(lockKey);
    }
  }

  if (action === "mood" && param1) {
    const mood = Number(param1);
    if (mood >= 1 && mood <= 5) {
      const date = getTodayKey();
      await updateDailyLog(date, (log) => ({ ...log, health: { ...log.health, mood } }));
      const face = MOODS.find((m) => m.value === mood);
      await answerCallbackQuery(callbackQuery.id, `Segnato: ${face.label}`);
      const message = callbackQuery.message;
      if (message) await editMessageText(message.chat.id, message.message_id, `Com'è andata oggi? ${face.emoji} ${face.label}`);
      return;
    }
  }

  if (action === "del" && param1 && param2) {
    const destinazione = param1;
    const recordId = param2;
    await deleteRecord(destinazione, recordId);
    await answerCallbackQuery(callbackQuery.id, "Eliminato");
    const message = callbackQuery.message;
    if (message) {
      const originalText = message.text || "";
      await editMessageText(message.chat.id, message.message_id, `${originalText}\n\n🗑 Eliminato`);
    }
    return;
  }

  // Si risponde sempre, anche quando non c'è niente da fare — altrimenti il
  // pulsante resta a girare sul telefono.
  await answerCallbackQuery(callbackQuery.id);
}

// Cancella il record creato da una cattura. La stessa cancellazione di "Annulla" nell'app (lib/captureUndo.js):
// la copia che stava qui non conosceva le entrate e, cancellandone una, aggiungeva i soldi un'altra volta.
// I debiti hanno il loro storno (va corretto anche il saldo della persona).
async function deleteRecord(destinazione, recordId) {
  if (destinazione === "debiti") await reverseDebtMovement(recordId);
  else if (UNDOABLE.includes(destinazione)) await removeCaptureRecord(destinazione, recordId, { motivo: "rimossa" });
}
