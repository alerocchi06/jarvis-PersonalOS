import { haFunzione } from "@/lib/app";
import { getCalendarEvents } from "@/lib/calendar";
import { readAppointmentsLight, readUniversitaCalendario, addAppointment, annullaSessioneStudio, spostaSessioneStudio } from "@/lib/store";
import { USER_ID } from "@/lib/storeParts/user";
import { signAction, verifyAction, consumaTokenAzione } from "@/lib/actionToken";
import { pianoAppello, spostamentoValido } from "@/lib/anticipoAppello";
import { anteprimaStudio, appuntamentoStudio, verificaAppello } from "@/lib/sessioniStudio";

const errore = (error, status = 409) => Response.json({ error }, { status });

async function agenda(aggiorna) {
  const [cal, propri, uni] = await Promise.all([
    getCalendarEvents({ aggiorna }), readAppointmentsLight(), readUniversitaCalendario(),
  ]);
  return { cal, propri, uni, adesso: Date.now() };
}

export async function POST(request) {
  if (!haFunzione("universita")) return errore("Funzione non disponibile", 404);
  const body = await request.json().catch(() => null);
  const secret = process.env.AUTH_SECRET;
  try {
    if (body?.operazione === "anticipo") {
      const { materia, anticipoGiorni, domenicaLibera = true, dataOriginale } = body;
      if (typeof materia !== "string" || materia.length > 90 || !materia.trim()) return errore("Indica la materia.", 400);
      const { quadro, modifiche } = pianoAppello(await agenda(true), { materia, anticipoGiorni, domenicaLibera, dataOriginale });
      const { originale, nuova } = quadro;
      const azioni = [];
      for (const [i, modifica] of modifiche.entries()) {
        const { prima, dopo, collegata } = modifica;
        if (collegata) return errore("Una sessione è collegata ad Apple. Controlla il calendario prima di spostarla.");
        const { da, a, minuti } = quadro.spostamenti[i];
        const args = { prima, dopo, materia, originale, nuova };
        const token = await signAction(secret, { kind: "sposta_studio", args }, { userId: USER_ID });
        const giornoStudio = new Intl.DateTimeFormat("it-IT", { weekday: "long", timeZone: "Europe/Rome" }).format(new Date(dopo.start));
        azioni.push({ token, giornoStudio, spostamento: true, testo: materia + " · " + da + " → " + a + " · " + minuti + " min" });
      }
      return Response.json({ quadro, azioni });
    }
    if (body?.operazione === "anteprima") {
      const materia = typeof body.materia === "string" ? body.materia.trim() : "";
      if (!materia || materia.length > 90 || /[\r\n]/.test(materia)) return errore("Indica la materia.", 400);
      const dati = await agenda(false);
      const esame = verificaAppello(dati, materia, body.dateExcel, body.dataScelta);
      if (esame.errore) return errore(esame.errore);
      if (esame.opzioni) return Response.json({ azioni: [], opzioni: esame.opzioni });
      const { limite, universita } = esame;
      const { sessioni } = anteprimaStudio(dati, limite);
      const azioni = await Promise.all(sessioni.map(async s => {
        const args = { ...s, materia, limite, universita, id: crypto.randomUUID() };
        const token = await signAction(secret, { kind: "sessione_studio", args }, { userId: USER_ID });
        const testo = materia + " · " + s.giorno + " " + s.data.split("-").reverse().join("/") + " · " + s.dalle + "–" + s.alle + " · Calendario Jarvis";
        return { token, testo, giornoStudio: s.giorno };
      }));
      return Response.json({ azioni, limite });
    }
    const azione = await verifyAction(secret, body?.token, { userId: USER_ID });
    if (!azione) return errore("Proposta scaduta. Chiedi nuovi orari.", 400);
    const ripristina = body.operazione === "annulla" && azione.kind === "ripristina_studio";
    if (ripristina || (body.operazione === "conferma" && azione.kind === "sposta_studio")) {
      if (!consumaTokenAzione(body.token, azione.exp)) return errore("Proposta già usata.");
      const dati = await agenda(true);
      if (dati.adesso > azione.exp || !spostamentoValido(dati, azione.args, ripristina)) {
        return errore("La sessione, l’appello o la disponibilità sono cambiati. Ricalcola il piano.");
      }
      const { prima, dopo } = azione.args;
      const undo = ripristina ? null : { operazione: "annulla", token: await signAction(secret, {
        kind: "ripristina_studio", args: { prima: { ...prima, ...dopo }, dopo: { start: prima.start, end: prima.end } },
      }, { userId: USER_ID }) };
      if (!await spostaSessioneStudio(prima, dopo)) return errore("Sessione modificata nel frattempo. Ricalcola il piano.");
      return Response.json({ ok: true, esito: ripristina ? "Orario originale ripristinato." : "Sessione spostata nel Calendario Jarvis.", undo });
    }
    if (body.operazione === "annulla" && azione.kind === "annulla_studio") {
      if (!await annullaSessioneStudio(azione.args)) return errore("Sessione modificata o già rimossa. Controlla il calendario.");
      return Response.json({ ok: true });
    }
    if (body.operazione !== "conferma" || azione.kind !== "sessione_studio") return errore("Azione non valida.", 400);
    if (!consumaTokenAzione(body.token, azione.exp)) return errore("Proposta già usata. Controlla il calendario.");
    const dati = await agenda(true);
    const evento = appuntamentoStudio(azione.args, dati);
    if (!evento || dati.adesso > azione.exp) return errore("Orario non più disponibile o appello cambiato. Chiedi nuovi orari.");
    const token = await signAction(secret, { kind: "annulla_studio", args: evento }, { userId: USER_ID });
    // Lo stesso gettone porta sempre lo stesso UUID, anche su due istanze del server.
    await addAppointment(evento);
    return Response.json({ esito: "Sessione salvata nel Calendario Jarvis.", undo: { operazione: "annulla", token } });
  } catch (error) {
    if (error?.code === "STUDIO_OCCUPATO") {
      return errore("La fascia è stata occupata nel frattempo. Controlla il calendario e ricalcola gli orari.");
    }
    return errore("Verifica non riuscita. Controlla il calendario prima di riprovare.", 503);
  }
}
