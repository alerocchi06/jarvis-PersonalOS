// Il giro di un messaggio WhatsApp, uguale per le due strade (dic 2026):
//  - Meta (WhatsApp Cloud API): app/api/whatsapp/webhook/route.js
//  - Twilio (sandbox WhatsApp, scelto il 5 dic 2026 perché Meta non mandava l'SMS di verifica): app/api/whatsapp/webhook/twilio/route.js
// Chi chiama passa come si manda un testo (`invia`) e come si scarica un vocale (`scaricaAudio`): il resto non sa da dove arriva.
// Le stesse cose di Telegram, in solo testo: catture, domande agli agenti, vocali, «oggi», «spesa», «peso», «aiuto».
import { comandoDi, rispostaCattura, accorcia, AIUTO } from "@/lib/whatsappTesti";
import { eRichiestaLetturaDiretta, eCatturaChiara, trovaSezioneJarvis, analizzaAmbiguita, interpretaRispostaChiarimento } from "@/lib/whatsappChiarimento";
import { transcribeAudio } from "@/lib/transcribe";
import { runCapture } from "@/lib/capture";
import { isQuestion } from "@/lib/question";
import { streamAgentAnswer, pickAgent } from "@/lib/agent";
import { getCalendarEvents } from "@/lib/calendar";
import {
  readTasksForList, readAppointmentsLight, readProfile, readTrips, readMausbotStato,
  readNotifiche, readExpensesSince, readDebts, readGoals, readPeople, readMemory,
  readAssignments, readRestaurants, readLinks, completeTaskById,
  readTicketWatchlist, addTicketWatchlistItem, readNoteDi, readDailyLog,
  updateDailyLog, addShoppingListItem, enqueueMacCommand,
  salvaChiarimentoWhatsApp, leggiChiarimentoWhatsApp, cancellaChiarimentoWhatsApp,
} from "@/lib/store";
import { PERSONALIZZA_NOTE_KIND, parsePersonalizzaDaNote, abbinaComandoRapido } from "@/lib/personalizzaUtente";
import { normalizeWatchState } from "@/lib/ticketWatch";
import { readWeekReview, formatWeekReview } from "@/lib/weekReview";
import { getTodayKey, getDateKey, formatLocal } from "@/lib/date";
import { codificaRichiestaBot, estraiRichiestaBot, statoMacLive } from "@/lib/mausbotPonte";
import { formattaIndiceDocs } from "@/lib/macDocsSicuri";
import { analizzaFotoWhatsApp } from "@/lib/siriScreenshot";
import { fraseCatturaPiatto, formattaRispostaFoto, testoVocaleFoto } from "@/lib/fotoOcchiali";
import { buildPodcastBriefing } from "@/lib/briefing";
import { sintetizzaVoce, voceNeuraleConfigurata } from "@/lib/voceServer";
import { vuoleRispostaVocale, preparaTestoAudioTelegram } from "@/lib/telegramVoce";
import { elencaVoliDaViaggi, voliDaEventiCalendario, unisciVoliNeiViaggi, calcolaCheckin, formattaTratta } from "@/lib/voli";
import { salvaPromemoriaDaTesto } from "@/lib/promemoriaServer";
import { eRichiestaDisponibilita, giorniRichiestiDaTesto, calcolaDisponibilita, formattaDisponibilita } from "@/lib/disponibilita";
import { eRichiestaSpeseMese, calcolaRiepilogoSpeseMese, formattaRiepilogoSpese } from "@/lib/riepilogoSpese";
import { eRichiestaEsami, preparaProssimiEsami, formattaEsami } from "@/lib/riepilogoEsami";
import { eRichiestaSera, componiRiepilogoSera } from "@/lib/riepilogoSera";
import { eRichiestaDebiti, preparaRiepilogoDebiti, formattaRiepilogoDebiti } from "@/lib/riepilogoDebiti";
import { eRichiestaNutrizioneOggi, componiRiepilogoNutrizione } from "@/lib/riepilogoNutrizione";

const TIPI_IMMAGINE = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_IMG_BYTE = 5 * 1024 * 1024;

/** m: { da, tipo: "testo"|"audio"|"immagine"|"altro", testo, inoltrato?, ... }; invia(testo); scaricaAudio(m) → Buffer; scaricaImmagine(m) → { buffer, tipo }. */
export async function gestisciMessaggio(m, { invia, inviaAudio = null, scaricaAudio, scaricaImmagine }) {
  if (m.tipo === "immagine") {
    if (!scaricaImmagine) return invia("Non riesco a scaricare questa foto — riprova dall'app.");
    const file = await scaricaImmagine(m);
    const buf = file?.buffer;
    if (!buf?.length) return invia("⚠️ Non sono riuscito a scaricare l'immagine — riprova.");
    if (buf.length > MAX_IMG_BYTE) return invia("🖼️ Questa foto è troppo pesante: mandami uno screenshot normale.");
    const grezzo = String(file?.tipo || m.mimeType || "image/jpeg").split(";")[0].trim().toLowerCase();
    const mediaType = TIPI_IMMAGINE.has(grezzo) ? grezzo : "image/jpeg";
    const letto = await analizzaFotoWhatsApp({ base64Image: buf.toString("base64"), mediaType, nota: m.testo || "" });
    if (!letto) return invia("⚠️ Non sono riuscito a leggere l'immagine — riprova tra un attimo.");
    if (letto.tipo === "scontrino") return invia(formattaRispostaFoto(letto));
    if (letto.tipo === "piatto") {
      await runCapture(fraseCatturaPiatto(letto), "nutrizione").catch(() => {});
      await invia(accorcia(formattaRispostaFoto(letto)));
      if (inviaAudio && voceNeuraleConfigurata()) {
        const audio = await sintetizzaVoce(testoVocaleFoto(letto), { maxChars: 400 }).catch(() => null);
        if (audio?.buffer?.length) await inviaAudio(audio.buffer, audio.mime || "audio/mpeg").catch(() => {});
      }
      return;
    }
    if (letto.tipo === "appunto") {
      await runCapture(`Ricordati: ${letto.titolo} — ${letto.testo}`, "memoria").catch(() => {});
      await invia(accorcia(formattaRispostaFoto(letto)));
      return;
    }
    if (letto.tipo === "scena") {
      await invia(accorcia(formattaRispostaFoto(letto)));
      if (inviaAudio && voceNeuraleConfigurata()) {
        const audio = await sintetizzaVoce(testoVocaleFoto(letto), { maxChars: 900 }).catch(() => null);
        if (audio?.buffer?.length) await inviaAudio(audio.buffer, audio.mime || "audio/mpeg").catch(() => {});
      }
      return;
    }
    if (!letto.frasi?.length) return invia("🖼️ Ho guardato la foto ma non ci ho trovato appuntamenti, piatti, appunti o cose da spiegare.");
    const esiti = [];
    for (const frase of letto.frasi) {
      esiti.push(rispostaCattura(await runCapture(frase)));
    }
    return invia(accorcia(`🖼️ Letto dall'immagine:\n${esiti.join("\n")}`));
  }

  let testo = m.testo;
  if (m.tipo === "audio") testo = await transcribeAudio(await scaricaAudio(m), "voice.ogg");
  if (m.tipo === "altro") return invia("Per ora capisco testi, vocali e foto/screenshot. I documenti li leggo dall'app.");
  testo = String(testo || "").trim();
  if (!testo) return invia("Non ho capito — riprova.");

  // Se avevamo chiesto un chiarimento (es. "mail": leggere le email o creare un task?), proviamo a risolvere la scelta.
  if (!m.inoltrato) {
    const pendente = await leggiChiarimentoWhatsApp(m.da).catch(() => null);
    if (pendente) {
      const scelta = interpretaRispostaChiarimento(testo, pendente);
      await cancellaChiarimentoWhatsApp(m.da).catch(() => {});
      if (scelta.esito === "annulla") return invia("👌 Ok, lasciato perdere.");
      if (scelta.esito === "opzione") return eseguiOpzioneChiarimento(scelta.opzione, invia);
      // "altro": l'utente ha scritto tutt'altro → pendente già cancellato, continuiamo col nuovo messaggio.
    }
  }

  const cmd = comandoDi(testo);
  if (cmd?.tipo === "aiuto") return invia(AIUTO);
  if (cmd?.tipo === "oggi") return invia(await testoOggi());
  if (cmd?.tipo === "podcast") return mandaPodcast({ invia, inviaAudio });
  if (cmd?.tipo === "agenti") return invia(await testoAgenti());
  if (cmd?.tipo === "docs") return invia(await testoDocs());
  if (cmd?.tipo === "voli") return invia(await testoVoli());
  if (cmd?.tipo === "mail") return rispondiConAgente("Mostrami le email recenti più importanti", "posta", invia, { inviaAudio, daVocale: m.tipo === "audio" });
  if (cmd?.tipo === "incarichi") return invia(await testoIncarichi());
  if (cmd?.tipo === "tieni_docchio") {
    const res = await addTicketWatchlistItem(cmd.cosa);
    return invia(
      res.added
        ? `👀 Aggiunto a *Incarichi → Tieni d'occhio*: ${res.item}\nLo controllo in automatico e ti avviso qui appena ci sono novità vere su tour, biglietti o notizie.`
        : `👀 Stavo già tenendo d'occhio *${res.item}*! Scrivi «/incarichi» per vedere tutto quello che sto seguendo.`,
    );
  }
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

  // Comandi rapidi personalizzati dall'utente (0 ms, zero AI) prima di catture o agenti.
  let personalizza = null;
  if (!m.inoltrato) {
    personalizza = await readNoteDi(PERSONALIZZA_NOTE_KIND).then(parsePersonalizzaDaNote).catch(() => null);
    const rapido = abbinaComandoRapido(testo, personalizza?.comandi);
    if (rapido) return invia(accorcia(rapido.risposta));
  }

  if (!m.inoltrato && eRichiestaDisponibilita(testo)) {
    const [ical, propri] = await Promise.all([
      getCalendarEvents().catch(() => ({ events: [] })),
      readAppointmentsLight().catch(() => []),
    ]);
    const giorni = calcolaDisponibilita([...(ical.events || []), ...(propri || [])], {
      giorni: giorniRichiestiDaTesto(testo),
      timeZone: process.env.USER_TIMEZONE || "Europe/Rome",
    });
    return invia(accorcia(formattaDisponibilita(giorni)));
  }

  if (!m.inoltrato && eRichiestaSpeseMese(testo)) {
    const oggiKey = getTodayKey();
    const inizioMese = `${oggiKey.slice(0, 8)}01T00:00:00.000Z`;
    const [expenses, profilo] = await Promise.all([
      readExpensesSince(inizioMese).catch(() => []),
      readProfile({ light: true }).catch(() => ({})),
    ]);
    return invia(accorcia(formattaRiepilogoSpese(calcolaRiepilogoSpeseMese(expenses, { oggiKey, budgets: profilo.expenseBudgets || {} }))));
  }

  if (!m.inoltrato && eRichiestaEsami(testo)) {
    const profilo = await readProfile().catch(() => ({}));
    const esami = preparaProssimiEsami(profilo.university?.exams || [], { oggiKey: getTodayKey(), timeZone: process.env.USER_TIMEZONE || "Europe/Rome" });
    return invia(accorcia(formattaEsami(esami)));
  }

  if (!m.inoltrato && eRichiestaSera(testo)) {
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
    return invia(accorcia(componiRiepilogoSera({
      oggiKey,
      tasks,
      dailyLog,
      expenses,
      events: [...(ical.events || []), ...(propri || [])],
      calorieGoal: profilo.calorieGoal || null,
      timeZone: process.env.USER_TIMEZONE || "Europe/Rome",
    })));
  }

  if (!m.inoltrato && eRichiestaDebiti(testo)) {
    const debts = await readDebts().catch(() => []);
    return invia(accorcia(formattaRiepilogoDebiti(preparaRiepilogoDebiti(debts))));
  }

  if (!m.inoltrato && eRichiestaNutrizioneOggi(testo)) {
    const oggiKey = getTodayKey();
    const [dailyLog, profilo] = await Promise.all([
      readDailyLog(oggiKey).catch(() => null),
      readProfile({ light: true }).catch(() => ({})),
    ]);
    return invia(accorcia(componiRiepilogoNutrizione({ dailyLog, calorieGoal: profilo.calorieGoal || null })));
  }

  // Richiesta diretta a un bot di OpenMausBot sul Mac (es. "Ivy cercami un volo...", "Archimede spiegami...")
  const botReq = estraiRichiestaBot(testo);
  if (botReq) {
    if (botReq.sensibile) {
      return invia("🔒 Per privacy soldi e salute restano dentro Jarvis (non vanno ai bot sul Mac). Chiedilo direttamente a Jarvis senza nominare il bot!");
    }
    const profilo = await readProfile().catch(() => ({}));
    const live = statoMacLive(profilo.university?.mausbotStato || null);
    await enqueueMacCommand({
      comando: "mausbot",
      argomento: codificaRichiestaBot({ bot: botReq.bot, testo: botReq.testo, fonte: "whatsapp" }),
    });
    return invia(
      live.macAcceso
        ? `🤖 Ho passato la richiesta a *${botReq.bot}* sul tuo Mac — ti scrivo qui appena finisce!`
        : `💤 Il tuo Mac al momento è spento: ho messo la richiesta in coda per *${botReq.bot}*. Appena apri il Mac ci pensa lui e ti avviso qui!`,
    );
  }

  // una domanda (o una richiesta di lettura esplicita come "leggi le mail" / "mostrami le spese") vuole una risposta dagli agenti.
  // Se il messaggio è INOLTRATO da un'altra chat (es. "Allora confermato giovedì alle 20?"), lo catturiamo subito come impegno!
  if (!m.inoltrato && (isQuestion(testo) || eRichiestaLetturaDiretta(testo))) {
    return rispondiConAgente(testo, null, invia, { inviaAudio, daVocale: m.tipo === "audio", personalizza });
  }

  // Prima di creare un task alla cieca su un testo breve/ambiguo (es. "mail", "esami", "Analisi", "Netflix", "targa", "amazon"),
  // verifica in TUTTO Jarvis (sezioni + tutte le 15 fonti di dati) e chiedi cosa voleva fare!
  if (!m.inoltrato && !eCatturaChiara(testo)) {
    // Se è già una sezione nota (es. "mail", "spese", "notifiche"), basta leggere i task aperti (1 query veloce)
    // per segnalare se esiste già un task uguale; altrimenti scansiona tutte le 14 fonti in parallelo.
    const dati = trovaSezioneJarvis(testo)
      ? { tasks: await readTasksForList().catch(() => []), timeZone: process.env.USER_TIMEZONE || "Europe/Rome" }
      : await caricaDatiJarvisPerChiarimento();
    const ambiguo = analizzaAmbiguita(testo, dati);
    if (ambiguo) {
      await salvaChiarimentoWhatsApp({ da: m.da, testo: ambiguo.testo, opzioni: ambiguo.opzioni }).catch(() => {});
      return invia(accorcia(ambiguo.messaggio));
    }
  }

  // Promemoria a orario o relativi a un evento in calendario (es. "ricordami 1 ora prima della prossima lezione della patente di pagare le lezioni")
  if (!m.inoltrato) {
    const prom = await salvaPromemoriaDaTesto(testo).catch(() => ({ riconosciuto: false }));
    if (prom?.riconosciuto) {
      return invia(accorcia(prom.ok ? prom.conferma : prom.messaggio));
    }
  }

  return invia(rispostaCattura(await runCapture(testo)));
}

async function caricaDatiJarvisPerChiarimento() {
  const da90g = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const [
    tasks, apps, cal, profile, notifs,
    expenses, debts, goals, people, memory,
    assignments, restaurants, mausbotStato, links,
  ] = await Promise.all([
    readTasksForList().catch(() => []),
    readAppointmentsLight().catch(() => []),
    getCalendarEvents().catch(() => ({ events: [] })),
    readProfile().catch(() => ({})),
    readNotifiche({ limit: 40 }).catch(() => ({ notifiche: [] })),
    readExpensesSince(da90g).catch(() => []),
    readDebts().catch(() => []),
    readGoals().catch(() => ({ week: [], month: [] })),
    readPeople().catch(() => []),
    readMemory(200).catch(() => []),
    readAssignments().catch(() => []),
    readRestaurants().catch(() => []),
    readMausbotStato().catch(() => null),
    readLinks().catch(() => []),
  ]);
  const live = statoMacLive(mausbotStato);
  return {
    timeZone: process.env.USER_TIMEZONE || "Europe/Rome",
    tasks,
    events: [...(cal.events || []), ...(apps || [])],
    profile,
    notifiche: notifs?.notifiche || [],
    expenses,
    debts,
    goals,
    people,
    memory,
    assignments,
    restaurants,
    macDocs: live.docs || [],
    links,
  };
}

async function rispondiConAgente(domanda, agentIdForzato, invia, { inviaAudio = null, daVocale = false, personalizza = null } = {}) {
  const agente = agentIdForzato ? pickAgent(domanda, agentIdForzato) : pickAgent(domanda);
  const id = agentIdForzato || agente.id;
  const rispondiVoce = vuoleRispostaVocale({ daVocale, testo: domanda });
  let risposta = "";
  for await (const pezzo of streamAgentAnswer(domanda, { agentId: id, voce: rispondiVoce, personalizza })) risposta += pezzo;
  const pulita = risposta.trim();
  await invia(accorcia(`${agente.icona} ${agente.nome}\n\n${pulita || "Non ho una risposta."}`));
  if (rispondiVoce && pulita && inviaAudio && voceNeuraleConfigurata()) {
    const testoAudio = preparaTestoAudioTelegram(pulita);
    if (testoAudio) {
      const audio = await sintetizzaVoce(testoAudio, { maxChars: 900 }).catch(() => null);
      if (audio?.buffer?.length) {
        await inviaAudio(audio.buffer, audio.mime || "audio/mpeg").catch(() => {});
      }
    }
  }
}

async function eseguiOpzioneChiarimento(opzione, invia) {
  if (opzione.tipo === "cattura") return invia(rispostaCattura(await runCapture(opzione.testo)));
  if (opzione.tipo === "completa_task" && opzione.taskId) {
    const fatto = await completeTaskById(opzione.taskId).catch(() => null);
    return invia(fatto ? `✅ Fatto: «${fatto.title || opzione.titolo}»` : `ℹ️ Il task «${opzione.titolo}» era già stato completato o eliminato.`);
  }
  if (opzione.tipo === "azione" && opzione.azione === "notifiche") return invia(await testoNotifiche());
  if (opzione.tipo === "azione" && opzione.azione === "incarichi") return invia(await testoIncarichi());
  if (opzione.tipo === "azione" && opzione.azione === "lista_spesa") return invia(await testoListaSpesa());
  if (opzione.tipo === "azione" && opzione.azione === "review") return invia(accorcia(formatWeekReview(await readWeekReview())));
  return rispondiConAgente(opzione.domanda, opzione.agentId || null, invia);
}

async function testoListaSpesa() {
  const profilo = await readProfile().catch(() => ({}));
  const manca = (profilo.shoppingList || []).filter((i) => !i.inactive && !i.bought && !i.inStock);
  return manca.length
    ? accorcia(`🛒 Lista della spesa (${manca.length})\n${manca.map((i) => `• ${i.name}${i.quantity ? ` — ${i.quantity}` : ""}`).join("\n")}`)
    : "🛒 Lista della spesa: niente da comprare.";
}

async function testoNotifiche() {
  const res = await readNotifiche({ limit: 8 }).catch(() => ({ notifiche: [], daLeggere: 0 }));
  const lista = res?.notifiche || [];
  if (!lista.length) return "🔔 Nessuna notifica recente.";
  const righe = [`🔔 Ultime notifiche${res.daLeggere ? ` (${res.daLeggere} da leggere)` : ""}`, ""];
  for (const n of lista.slice(0, 8)) {
    const punto = n.letta ? "•" : "🟠";
    const anteprima = String(n.testo || "").replace(/\s+/g, " ").trim().slice(0, 120);
    righe.push(`${punto} *${n.titolo}*${anteprima ? `\n  ${anteprima}` : ""}`);
  }
  return accorcia(righe.join("\n"));
}

async function testoIncarichi() {
  const [watch, assignments] = await Promise.all([
    readTicketWatchlist().catch(() => ({ items: [], state: {} })),
    readAssignments({ status: ["active", "waiting_approval", "done"] }).catch(() => []),
  ]);
  const items = watch?.items || [];
  const state = watch?.state || {};
  const righe = ["🎯 *Incarichi*"];
  if (items.length) {
    righe.push("", "👀 *Tieni d'occhio:*");
    for (const item of items) {
      const summary = normalizeWatchState(state[item]).summary;
      righe.push(`• *${item}*${summary ? `\n  ${summary}` : " (in attesa del prossimo controllo)"}`);
    }
  } else {
    righe.push("", "👀 *Tieni d'occhio:* nessuna voce attiva. Scrivi «tieni d'occhio Coldplay» per aggiungerne una.");
  }
  const attivi = (assignments || []).filter((a) => a.status === "active" || a.status === "waiting_approval");
  if (attivi.length) {
    righe.push("", "📋 *Ricerche e azioni in corso:*");
    for (const a of attivi.slice(0, 6)) {
      const stato = a.status === "waiting_approval" ? "⏳ da approvare" : "🔄 in corso";
      righe.push(`• ${a.title} (${stato})`);
    }
  }
  return accorcia(righe.join("\n"));
}

async function mandaPodcast({ invia, inviaAudio }) {
  const [tasks, apps, cal, profilo] = await Promise.all([
    readTasksForList().catch(() => []),
    readAppointmentsLight().catch(() => []),
    getCalendarEvents().catch(() => ({ events: [] })),
    readProfile().catch(() => ({})),
  ]);
  const script = buildPodcastBriefing({
    name: profilo.name || "",
    events: [...(cal.events || []), ...apps],
    tasks,
    exams: profilo.university?.exams || [],
    flights: elencaVoliDaViaggi(profilo.trips || []).map((x) => x.volo),
  });
  if (inviaAudio) {
    const audio = await sintetizzaVoce(script, { maxChars: 1100 }).catch(() => null);
    if (audio?.buffer?.length) {
      try {
        await inviaAudio(audio.buffer, audio.mime || "audio/mpeg");
        return;
      } catch (err) {
        console.error("WhatsApp podcast audio fallito, ripiego su testo:", err?.message || err);
      }
    }
  }
  return invia(`🎙️ ${script}`);
}

async function testoDocs() {
  const statoRaw = await readMausbotStato().catch(() => null);
  const live = statoMacLive(statoRaw);
  return accorcia(formattaIndiceDocs(live.docs || [], { macAcceso: live.macAcceso }));
}

async function testoVoli() {
  const [tripsRaw, apps, cal] = await Promise.all([
    readTrips().catch(() => []),
    readAppointmentsLight().catch(() => []),
    getCalendarEvents().catch(() => ({ events: [] })),
  ]);
  const adesso = Date.now();
  const daCal = voliDaEventiCalendario([...(cal.events || []), ...apps], adesso);
  const trips = daCal.length ? unisciVoliNeiViaggi(tripsRaw, daCal).trips : tripsRaw;
  const prossimi = elencaVoliDaViaggi(trips)
    .map((x) => ({ ...x, calc: calcolaCheckin(x.volo, adesso) }))
    .filter((x) => x.calc.stato !== "passato")
    .sort((a, b) => (a.calc.partenzaMs || 0) - (b.calc.partenzaMs || 0));

  if (!prossimi.length) return "✈️ Nessun volo in programma.";
  const blocchi = prossimi.slice(0, 5).map(({ volo: v, calc }) => {
    const nome = [v.compagnia, v.numeroVolo].filter(Boolean).join(" ") || "Volo";
    const tratta = formattaTratta(v);
    const partenza = v.partenzaAt ? formatLocal(v.partenzaAt) : (v.data || "data da confermare");
    const statoCheckin = calc.stato === "aperto"
      ? "✅ Check-in APERTO ora"
      : calc.checkinApreAt
        ? `🕒 Check-in apre ${formatLocal(calc.checkinApreAt)}`
        : "🕒 Check-in da calcolare";
    return [
      `✈️ *${nome}*${tratta ? ` · ${tratta}` : ""}`,
      `  Partenza: ${partenza}${v.terminal ? ` · ${v.terminal}` : ""}`,
      v.codice ? `  PNR: \`${v.codice}\`` : null,
      `  ${statoCheckin} (${calc.spiegazione})`,
      calc.checkinUrl ? `  ${calc.checkinUrl}` : null,
    ].filter(Boolean).join("\n");
  });
  return accorcia(blocchi.join("\n\n"));
}

async function testoAgenti() {
  const statoRaw = await readMausbotStato().catch(() => null);
  const live = statoMacLive(statoRaw);
  const stato = live.occupato ? `⚡ ${live.occupato} al lavoro` : live.macAcceso ? "🟢 Mac pronto" : "💤 Mac spento";
  const righe = [
    `🤖 I tuoi bot sul Mac (${stato})`,
    "",
    ...live.bots.map((b) => `${b.icona || "🤖"} *${b.nome}*${b.ruolo ? ` — ${b.ruolo}` : ""}`),
    "",
    "Per chiamarne uno inizia il messaggio col suo nome:",
    "es. «Ivy cercami idee per un weekend»",
  ];
  return accorcia(righe.join("\n"));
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
