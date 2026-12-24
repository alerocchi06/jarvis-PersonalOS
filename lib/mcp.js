// Solo server. Jarvis come server MCP ("collegamento" standard): Claude,
// ChatGPT e le altre app di AI che lo supportano possono leggere i tuoi dati
// e scrivere con una cattura, senza che tu copi niente a mano.
// Protocollo: JSON-RPC su HTTP, senza sessione (ogni richiesta è a sé).
import crypto from "crypto";
import { anticipoAppello } from "./anticipoAppello.js";
import { anteprimaStudio } from "./sessioniStudio.js";
import { haFunzione } from "./app.js";
import { readUniversitaCalendario, readTasksForList, readAppointmentsLight, readProfile, updateState } from "@/lib/store";
import { getCalendarEvents } from "@/lib/calendar";
import { formatLocal, getTodayKey } from "@/lib/date";
import { runCapture } from "@/lib/capture";
import { buildWidgetData } from "@/lib/widgetData";
import { pianoDaUniversita, studioDelGiorno } from "@/lib/pianoStudio";
import { nuovaCarta } from "@/lib/fsrs";
import { filtraToolsSicuri, toolConsentitoSicuro, testoConsentitoSicuro, pulisciRisultatoSicuro } from "@/lib/mcpSicuro";
import { GET as expensesGET } from "@/app/api/expenses/route";
import { GET as financeGET } from "@/app/api/finance/route";
import { GET as healthGET } from "@/app/api/health/route";
import { GET as nutritionGET } from "@/app/api/nutrition/route";

const SUPPORTED_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

export function mcpAllowed(request) {
  const expected = process.env.MCP_TOKEN;
  if (!expected) return false;
  const bearer = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const given = bearer || new URL(request.url).searchParams.get("t") || "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const json = async (handler) => (await handler()).json();
const text = (value) => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }] });

const TOOLS = [
  ...(haFunzione("universita") ? [{
    name: "anticipo_appello",
    description: "Simula un appello anticipato per le sessioni già salvate con Studio di Jarvis. Riporta fonte, date, spostamenti, tempo mancante e chiarimenti. Non salvare nulla.",
    inputSchema: { type: "object", properties: {
      materia: { type: "string", minLength: 1, maxLength: 90 },
      anticipoGiorni: { type: "integer", minimum: 1, maximum: 60 },
      domenicaLibera: { type: "boolean", description: "Vero salvo diversa richiesta" },
      dataOriginale: { type: "string", description: "AAAA-MM-GG solo se indicata dall’utente per distinguere più appelli" },
    }, required: ["materia", "anticipoGiorni"], additionalProperties: false },
    run: async args => {
      if (typeof args?.materia !== "string" || args.materia.length > 90 || !testoConsentitoSicuro(args.materia)) {
        return { ...text("Indica solo la materia."), isError: true };
      }
      try {
        const [cal, propri, uni] = await Promise.all([getCalendarEvents({ aggiorna: true }), readAppointmentsLight(), readUniversitaCalendario()]);
        return text(anticipoAppello({ cal, propri, uni, adesso: Date.now() }, args));
      } catch {
        return { ...text("Calendario incompleto. Impossibile simulare l’anticipo."), isError: true };
      }
    },
  }, {
    name: "anteprima_studio",
    description: "Per proporre due sessioni di studio questa settimana usa solo questi orari di Roma. Mostra materia, giorno, orario e destinazione. Se mancano posti segnalalo. Non registrare nulla.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      try {
        const [cal, propri, uni] = await Promise.all([getCalendarEvents(), readAppointmentsLight(), readUniversitaCalendario()]);
        return text(anteprimaStudio({ cal, propri, uni, adesso: Date.now() }));
      } catch {
        return { ...text("Non riesco a verificare tutti gli impegni. Nessun orario proposto."), isError: true };
      }
    },
  }] : []),
  {
    name: "oggi",
    description: "Riepilogo di oggi: prossimo impegno, task aperti, calorie, abitudini fatte, spese di oggi, prossima partita e prossima gara F1.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => text(await buildWidgetData({ money: true })),
  },
  {
    name: "task_aperti",
    description: "I task ancora da fare, con scadenza (fascia), persona e progetto. Utile per 'cosa devo fare oggi?'.",
    inputSchema: { type: "object", properties: { limite: { type: "number", description: "Quanti al massimo (default 30)" } }, additionalProperties: false },
    run: async ({ limite }) => {
      const tasks = (await readTasksForList()).filter((t) => !t.completedAt).slice(0, Math.min(Number(limite) || 30, 100));
      return text(tasks.map((t) => ({ id: t.id, titolo: t.title, fascia: t.fascia, persona: t.persona || null, progetto: t.progetto || null })));
    },
  },
  {
    name: "calendario",
    description: "I prossimi impegni di calendario (tutti i calendari collegati più gli appuntamenti di Jarvis). Gli orari 'inizio' e 'fine' sono in UTC: per dirli all'utente usa SEMPRE 'inizio_locale' e 'fine_locale' (ora di Roma). Per sapere QUANDO l'utente è libero non fare i conti da qui: usa tempo_libero, se c'è.",
    inputSchema: { type: "object", properties: { giorni: { type: "number", description: "Quanti giorni avanti (default 14)" } }, additionalProperties: false },
    run: async ({ giorni }) => {
      const limit = Date.now() + (Number(giorni) || 14) * 86400000;
      const [cal, own] = await Promise.all([getCalendarEvents().catch(() => ({ events: [] })), readAppointmentsLight().catch(() => [])]);
      const events = [...(cal.events || []), ...own]
        .filter((e) => new Date(e.end || e.start).getTime() >= Date.now() && new Date(e.start).getTime() <= limit)
        .sort((a, b) => a.start.localeCompare(b.start))
        .slice(0, 60)
        .map((e) => ({ ...(e.calendar ? {} : { id: e.id }), titolo: e.title, inizio: e.start, fine: e.end || null, inizio_locale: e.allDay ? null : formatLocal(e.start), fine_locale: e.allDay || !e.end ? null : formatLocal(e.end), tutto_il_giorno: e.allDay === true, calendario: e.calendar || "Jarvis" }));
      return text(events);
    },
  },
  {
    name: "spese",
    description: "Le spese degli ultimi 60 giorni. I totali sono GIÀ calcolati (oggi, ultimi 7 giorni, questo mese, stesso tratto del mese scorso): per 'quanto ho speso…?' usa quelli, non sommare le voci. Importi in euro.",
    inputSchema: { type: "object", properties: { limite: { type: "number", description: "Quante voci al massimo (default 50)" } }, additionalProperties: false },
    run: async ({ limite }) => {
      const data = await json(expensesGET);
      const list = Array.isArray(data) ? data : data.expenses || [];
      // le entrate (dove sono attive) sono marcate: sommate alle spese davano un totale senza senso
      const items = list.slice(0, Math.min(Number(limite) || 50, 200)).map((e) => ({ descrizione: e.description, importo: e.amount, data: formatLocal(e.createdAt), pagamento: e.paymentMethod || null, ...(e.kind === "entrata" ? { entrata: true } : {}) }));
      const t = data.totals || {};
      return text({ totali: { oggi: t.today, ultimi_7_giorni: t.week, questo_mese: t.month, stesso_tratto_del_mese_scorso: t.lastMonthToDate }, voci: items });
    },
  },
  {
    name: "patrimonio",
    description: "Il patrimonio più recente con le categorie (liquidità, investito, debiti) e la variazione rispetto alla volta prima.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const data = await json(financeGET);
      const snaps = (data.snapshots || (Array.isArray(data) ? data : [])).slice().sort((a, b) => (a.extractedAt || "").localeCompare(b.extractedAt || ""));
      // /api/finance mette `categories` solo su `data.latest` (le toglie da `snapshots` per leggerezza)
      const last = data.latest || snaps[snaps.length - 1];
      const prev = data.previous || snaps[snaps.length - 2];
      if (!last) return text("Nessuna istantanea del patrimonio ancora.");
      return text({
        aggiornato: last.extractedAt,
        patrimonio: last.netWorth,
        variazione: prev ? Math.round((last.netWorth - prev.netWorth) * 100) / 100 : null,
        valuta: last.currency || "EUR",
        categorie: (last.categories || []).map((c) => ({ nome: c.name, tipo: c.type, valore: c.value })),
      });
    },
  },
  {
    name: "salute",
    description: "I dati di salute degli ultimi giorni: calorie, macro, peso, passi, sonno.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const data = await json(healthGET);
      const rows = (data.rows || []).slice(0, 7).map(({ meals, ...r }) => r);
      return text({ giorni: rows, medie: data.averages || null });
    },
  },
  {
    name: "pasti_oggi",
    description: "I pasti registrati oggi con calorie e macro, e gli obiettivi.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => text(await json(nutritionGET)),
  },
  {
    name: "piano_studio",
    description: "Il piano di studio dei prossimi giorni (default 5, massimo 14): cosa studiare giorno per giorno per materia.",
    inputSchema: { type: "object", properties: { giorni: { type: "number", description: "Quanti giorni da oggi (default 5, massimo 14)" } }, additionalProperties: false },
    run: async ({ giorni } = {}) => {
      const uni = (await readProfile()).university || {};
      const plan = uni.studyPlan;
      if (!plan?.da || !plan?.a || !plan.materie?.length) return text("Non c'è ancora un piano di studio.");
      const oggi = getTodayKey();
      const piano = pianoDaUniversita(plan, uni.exams, oggi);
      const n = Math.min(14, Math.max(1, Math.floor(Number(giorni)) || 5));
      const t0 = Date.parse(`${oggi}T12:00:00Z`);
      const out = [];
      for (let i = 0; i < n; i++) {
        const k = new Date(t0 + i * 86400000).toISOString().slice(0, 10);
        if (k < plan.da || !piano.giorni[k]) continue;
        out.push({ giorno: k, studio: studioDelGiorno(piano, k) });
      }
      return text({ periodo: `${plan.da} → ${piano.fine}`, giorni: out });
    },
  },
  {
    name: "universita",
    description: "Orario settimanale delle lezioni ed esami in programma all'università.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const u = (await readProfile()).university || {};
      return text({ schedule: u.schedule || [], exams: u.exams || [] });
    },
  },
  {
    name: "aggiungi_ripasso",
    description:
      "Crea flashcard / carte di ripasso FSRS dentro Università → Ripasso di Jarvis (massimo 20 per chiamata), anche con domanda e risposta già pronte (ideale partendo dalle slide o dagli appunti dello studente).",
    inputSchema: {
      type: "object",
      properties: {
        materia: { type: "string", description: "Nome della materia (es. 'Fisica 1', 'Analisi 1')" },
        carte: {
          type: "array",
          description: "Elenco di carte da aggiungere (massimo 20)",
          items: {
            type: "object",
            properties: {
              testo: { type: "string", description: "Titolo breve dell'argomento (max 160 caratteri)" },
              domanda: { type: "string", description: "Domanda da esame (facoltativa, max 300 caratteri)" },
              risposta: { type: "string", description: "Risposta modello breve (facoltativa, max 700 caratteri)" },
            },
            required: ["testo"],
          },
        },
      },
      required: ["materia", "carte"],
      additionalProperties: false,
    },
    run: async ({ materia, carte } = {}) => {
      const mat = typeof materia === "string" ? materia.trim().slice(0, 80) : "";
      const elenco = Array.isArray(carte) ? carte.slice(0, 20) : [];
      if (!mat || !elenco.length) return { ...text("Servono materia e almeno una carta."), isError: true };
      const oggi = getTodayKey();
      let aggiunte = 0;
      await updateState((state) => {
        const uni = state.profile?.university || {};
        const attuali = Array.isArray(uni.ripasso) ? uni.ripasso : [];
        const gia = new Set(attuali.map((c) => `${String(c.materia || "").toLowerCase()}|${String(c.testo || "").toLowerCase()}`));
        const nuove = [];
        for (const item of elenco) {
          const t = typeof item?.testo === "string" ? item.testo.trim().slice(0, 160) : "";
          if (!t) continue;
          const k = `${mat.toLowerCase()}|${t.toLowerCase()}`;
          if (gia.has(k)) continue;
          gia.add(k);
          const c = nuovaCarta({ id: crypto.randomUUID(), materia: mat, testo: t, oggi });
          const d = typeof item?.domanda === "string" ? item.domanda.trim().slice(0, 300) : "";
          const r = typeof item?.risposta === "string" ? item.risposta.trim().slice(0, 700) : "";
          if (d && r) c.qa = { d, r };
          nuove.push(c);
        }
        aggiunte = nuove.length;
        return {
          ...state,
          profile: {
            ...state.profile,
            university: { ...uni, ripasso: [...attuali, ...nuove].slice(0, 300) },
          },
        };
      });
      return text({ ok: true, materia: mat, aggiunte });
    },
  },
  {
    name: "registra",
    description:
      "Aggiunge qualcosa a Jarvis scrivendola come la scriveresti nella barra di cattura: 'ho speso 12 euro di caffè', 'ho mangiato pasta 300 kcal', 'ricordami di chiamare Marco domani', 'peso 82,4', 'glicemia 120'. Jarvis capisce da solo dove va (task, spesa, pasto, salute, debito, calendario...).",
    inputSchema: { type: "object", properties: { testo: { type: "string", description: "La frase da registrare, in italiano" } }, required: ["testo"], additionalProperties: false },
    run: async ({ testo }) => {
      const t = typeof testo === "string" ? testo.trim() : "";
      if (!t) return { ...text("Serve il testo da registrare."), isError: true };
      const result = await runCapture(t);
      return text({ registrato: true, destinazione: result.destinazione, titolo: result.titolo || null, importo: result.importo ?? null, dettagli: result });
    },
  },
];

// Gli stessi strumenti, per chi vuole usarli da dentro (l'agente delle domande).
export const MCP_TOOLS = TOOLS;

const publicTools = (sicuro = false) =>
  (sicuro ? filtraToolsSicuri(TOOLS) : TOOLS).map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));

async function handleOne(msg, { sicuro = false } = {}) {
  const { id, method, params } = msg || {};
  const isNotification = id === undefined || id === null;
  const ok = (result) => (isNotification ? null : { jsonrpc: "2.0", id, result });
  const err = (code, message) => (isNotification ? null : { jsonrpc: "2.0", id, error: { code, message } });

  switch (method) {
    case "initialize": {
      const asked = params?.protocolVersion;
      return ok({
        protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: sicuro ? "jarvis-sicuro" : "jarvis", version: "1.0.0" },
        instructions: sicuro
          ? "Jarvis (modalità sicura): agenda, task, università, piano di studio e registrazioni non sensibili. Soldi e salute restano riservati."
          : "Jarvis è l'assistente personale dell'utente: agenda, task, spese, salute e patrimonio. Usa 'oggi' per un quadro rapido e 'registra' per aggiungere qualcosa.",
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: publicTools(sicuro) });
    case "tools/call": {
      if (sicuro && !toolConsentitoSicuro(params?.name)) {
        return err(-32602, `Strumento non disponibile in modalità sicura: ${params?.name}`);
      }
      const tool = TOOLS.find((t) => t.name === params?.name);
      if (!tool) return err(-32602, `Strumento sconosciuto: ${params?.name}`);
      if (sicuro && tool.name === "registra" && !testoConsentitoSicuro(params?.arguments?.testo)) {
        return ok({ ...text("In modalità sicura non si possono registrare dati di soldi o salute."), isError: true });
      }
      try {
        const res = await tool.run(params?.arguments || {});
        return ok(sicuro ? pulisciRisultatoSicuro(res) : res);
      } catch (error) {
        console.error(`mcp: ${tool.name} fallito:`, error);
        return ok({ ...text(`Errore: ${error.message || "qualcosa è andato storto"}`), isError: true });
      }
    }
    default:
      if (typeof method === "string" && method.startsWith("notifications/")) return null;
      return err(-32601, `Metodo non supportato: ${method}`);
  }
}

export async function handleMcp(body, opts = {}) {
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handleOne(m, opts)))).filter(Boolean);
    return out.length ? out : null;
  }
  return handleOne(body, opts);
}
