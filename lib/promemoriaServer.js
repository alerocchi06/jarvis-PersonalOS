// Gestione server dei promemoria a orario e relativi a eventi in calendario (dic 2026).
// Usa la tabella `appointments` (source = "promemoria") e `notifica()` (Push + WhatsApp):
// nessuna migrazione database necessaria e deduplicazione garantita via `rif = promemoria:<id>`.
import { getCalendarEvents } from "@/lib/calendar";
import { addAppointment, readAppointmentsLight, readRifRecenti, readUniversitaCalendario } from "@/lib/store";
import { haFunzione } from "@/lib/app";
import { getTodayKey } from "@/lib/date";
import { eventiUniversita } from "@/lib/calendarioUni";
import { trovaDoppio } from "@/lib/appuntamentoDoppio";
import { notifica } from "@/lib/notifica";
import {
  estraiPromemoriaRelativo,
  estraiPromemoriaAssoluto,
  calcolaPromemoria,
  promemoriaDaInviare,
} from "@/lib/promemoriaTemporale";

export async function salvaPromemoriaDaTesto(testo) {
  const rel = estraiPromemoriaRelativo(testo);
  const ass = rel ? null : estraiPromemoriaAssoluto(testo);
  if (!rel && !ass) return { riconosciuto: false };

  const adessoMs = Date.now();
  const propri = await readAppointmentsLight().catch(() => []);
  let eventi = [...propri];

  if (rel) {
    const [cal, uni] = await Promise.all([
      getCalendarEvents().catch(() => ({ events: [] })),
      haFunzione("universita") ? readUniversitaCalendario().catch(() => null) : null,
    ]);
    if (Array.isArray(cal?.events)) eventi = [...eventi, ...cal.events];
    if (uni) {
      const oggi = getTodayKey();
      const tra30g = new Date(Date.parse(`${oggi}T12:00:00Z`) + 30 * 86400000).toISOString().slice(0, 10);
      const evUni = eventiUniversita(uni, { da: oggi, a: tra30g, oggi });
      if (Array.isArray(evUni)) eventi = [...eventi, ...evUni];
    }
  }

  const res = calcolaPromemoria(testo, { eventi, adessoMs });
  if (!res.riconosciuto) return { riconosciuto: false };
  if (!res.ok) return res;

  const doppio = trovaDoppio(propri, res.titolo, res.startIso);
  if (doppio) {
    return {
      ...res,
      giaPresente: true,
      conferma: `⏰ Questo promemoria era già impostato: *${res.cosa}* (${res.anticipoTesto ? `${res.anticipoTesto} di «${res.eventoCollegato}»` : "già in agenda"}).`,
    };
  }

  const appointment = {
    id: crypto.randomUUID(),
    title: res.titolo,
    start: res.startIso,
    end: res.endIso,
    source: res.source || "promemoria",
    createdAt: new Date().toISOString(),
    outdoor: false,
  };
  await addAppointment(appointment);
  return { ...res, appointment };
}

/**
 * Controlla i promemoria scaduti e invia notifica Push + WhatsApp una sola volta.
 * Con `prova: true` calcola senza mandare nulla.
 */
export async function processaPromemoriaScaduti({ prova = false } = {}) {
  const [appuntamenti, rifRecenti] = await Promise.all([
    readAppointmentsLight().catch(() => []),
    readRifRecenti(3).catch(() => new Set()),
  ]);
  const daInviare = promemoriaDaInviare(appuntamenti, rifRecenti, Date.now());
  if (prova || !daInviare.length) {
    return { promemoriaTrovati: daInviare.length, promemoriaInviati: 0 };
  }

  let inviati = 0;
  for (const a of daInviare) {
    const pulito = String(a.title || "").replace(/^⏰\s*Promemoria:\s*/i, "").trim() || "Promemoria";
    await notifica({
      tipo: "promemoria",
      titolo: `⏰ ${pulito}`,
      testo: `Promemoria che mi avevi chiesto: ${pulito}`,
      breve: pulito,
      rif: `promemoria:${a.id}`,
    });
    inviati += 1;
  }
  return { promemoriaTrovati: daInviare.length, promemoriaInviati: inviati };
}
