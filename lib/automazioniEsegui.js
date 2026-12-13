// Esegue le regole "se… allora…" (lib/automazioni.js) lato SERVER, dopo che l'evento è avvenuto:
// spesa, task chiuso, abitudine, peso, sonno, email importante, appuntamento o orario fisso.
// Supporta 5 azioni: crea_task, nota, avvisa_whatsapp, chiedi_bot_mac (con blocco privacy!) e crea_evento.
// Non blocca mai il flusso chiamante: se qualcosa va storto registra nel log e continua.
import { readProfile, readTasks, addTask, addAppointment, addMemoryEntry, enqueueMacCommand } from "@/lib/store";
import { azioniDa, EVENTI_PRIVATI_PER_BOT } from "@/lib/automazioni";
import { categoryOf } from "@/lib/expenseCategories";
import { notifica } from "@/lib/notifica";
import { codificaRichiestaBot, eDatoPrivatoPerBotMac } from "@/lib/mausbotPonte";
import { pushGoogleCalendarEvent } from "@/lib/googleCalendar";

export async function eseguiAzioneSingola(a, { tipoEvento = "" } = {}) {
  const adesso = new Date().toISOString();
  if (a.azione === "crea_task") {
    const aperti = await readTasks();
    if (aperti.some((t) => !t.completedAt && t.title === a.testo)) return { fatto: false, motivo: "già aperto" };
    await addTask({ id: crypto.randomUUID(), title: a.testo, note: `Creato dalla regola «${a.nome}»`, fascia: "oggi", recurrence: null, createdAt: adesso });
    return { fatto: true, esito: `Task creato: ${a.testo}` };
  }
  if (a.azione === "nota") {
    await addMemoryEntry(a.testo, "memoria");
    return { fatto: true, esito: `Nota salvata: ${a.testo}` };
  }
  if (a.azione === "avvisa_whatsapp") {
    await notifica({ tipo: "automazione", titolo: `⚡ ${a.nome}`, testo: a.testo, breve: a.testo, push: true });
    return { fatto: true, esito: "Avviso mandato su Notifiche e WhatsApp" };
  }
  if (a.azione === "chiedi_bot_mac") {
    if (EVENTI_PRIVATI_PER_BOT.has(tipoEvento) || eDatoPrivatoPerBotMac(a.testo)) {
      return { fatto: false, motivo: "bloccato per privacy (soldi/salute/email non vanno ai bot del Mac)" };
    }
    const bot = a.bot || "Clover";
    await enqueueMacCommand({
      comando: "mausbot",
      argomento: codificaRichiestaBot({ bot, testo: a.testo, fonte: "whatsapp" }),
    });
    return { fatto: true, esito: `Richiesta passata a ${bot} sul Mac` };
  }
  if (a.azione === "crea_evento") {
    const inizio = new Date(Date.now() + 60 * 60 * 1000);
    inizio.setMinutes(0, 0, 0);
    const fine = new Date(inizio.getTime() + 60 * 60 * 1000);
    const id = crypto.randomUUID();
    await addAppointment({ id, title: a.testo, start: inizio.toISOString(), end: fine.toISOString(), outdoor: false });
    await pushGoogleCalendarEvent({ title: a.testo, start: inizio.toISOString(), end: fine.toISOString() }).catch(() => {});
    return { fatto: true, esito: `Segnato in calendario: ${a.testo}` };
  }
  return { fatto: false, motivo: "azione sconosciuta" };
}

export async function eseguiAutomazioni(evento) {
  try {
    const profilo = await readProfile();
    const regole = profilo.automationRules || [];
    if (!regole.length) return 0;
    const ev = evento.tipo === "spesa" && !evento.categoria ? { ...evento, categoria: categoryOf(evento.testo, profilo.expenseRules || []) } : evento;
    const azioni = azioniDa(regole, ev);
    if (!azioni.length) return 0;
    const avvisi = azioni.filter((a) => a.azione === "avvisa_whatsapp");
    const altre = azioni.filter((a) => a.azione !== "avvisa_whatsapp");
    let fatte = 0;
    for (const a of altre) {
      const r = await eseguiAzioneSingola(a, { tipoEvento: ev.tipo });
      if (r.fatto) fatte++;
    }
    // Se più regole scattano insieme (es. due promemoria della mattina), accorpa gli avvisi in UN solo messaggio.
    if (avvisi.length === 1) {
      const r = await eseguiAzioneSingola(avvisi[0], { tipoEvento: ev.tipo });
      if (r.fatto) fatte++;
    } else if (avvisi.length > 1) {
      await notifica({
        tipo: "automazione",
        titolo: `${avvisi.length} promemoria`,
        testo: avvisi.map((a) => `• *${a.nome}* — ${a.testo}`).join("\n"),
        breve: avvisi.map((a) => a.nome).slice(0, 3).join(", "),
        push: true,
      });
      fatte += avvisi.length;
    }
    return fatte;
  } catch (error) {
    console.error("automazioni fallite (non bloccante):", error);
    return 0;
  }
}
