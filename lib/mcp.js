// Solo server. Jarvis come server MCP ("collegamento" standard): Claude,
// ChatGPT e le altre app di AI che lo supportano possono leggere i tuoi dati
// e scrivere con una cattura, senza che tu copi niente a mano.
// Protocollo: JSON-RPC su HTTP, senza sessione (ogni richiesta è a sé).
import crypto from "crypto";
import { readTasksForList } from "@/lib/store";
import { getCalendarEvents } from "@/lib/calendar";
import { formatLocal } from "@/lib/date";
import { readAppointmentsLight } from "@/lib/store";
import { runCapture } from "@/lib/capture";
import { buildWidgetData } from "@/lib/widgetData";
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
        .map((e) => ({ titolo: e.title, inizio: e.start, fine: e.end || null, inizio_locale: e.allDay ? null : formatLocal(e.start), fine_locale: e.allDay || !e.end ? null : formatLocal(e.end), tutto_il_giorno: e.allDay === true, calendario: e.calendar || "Jarvis" }));
      return text(events);
    },
  },
  {
    name: "spese",
    description: "Le spese registrate di recente (ultimi giorni), con totale. Importi in euro.",
    inputSchema: { type: "object", properties: { limite: { type: "number", description: "Quante voci al massimo (default 50)" } }, additionalProperties: false },
    run: async ({ limite }) => {
      const data = await json(expensesGET);
      const list = Array.isArray(data) ? data : data.expenses || [];
      const items = list.slice(0, Math.min(Number(limite) || 50, 200)).map((e) => ({ descrizione: e.description, importo: e.amount, data: e.createdAt, pagamento: e.paymentMethod || null }));
      const totale = Math.round(list.reduce((s, e) => s + (Number(e.amount) || 0), 0) * 100) / 100;
      return text({ totale, voci: items });
    },
  },
  {
    name: "patrimonio",
    description: "Il patrimonio più recente con le categorie (liquidità, investito, debiti) e la variazione rispetto alla volta prima.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const data = await json(financeGET);
      const snaps = (data.snapshots || data || []).slice().sort((a, b) => (a.extractedAt || "").localeCompare(b.extractedAt || ""));
      const last = snaps[snaps.length - 1];
      const prev = snaps[snaps.length - 2];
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

const publicTools = () => TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));

async function handleOne(msg) {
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
        serverInfo: { name: "jarvis", version: "1.0.0" },
        instructions: "Jarvis è l'assistente personale dell'utente: agenda, task, spese, salute e patrimonio. Usa 'oggi' per un quadro rapido e 'registra' per aggiungere qualcosa.",
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: publicTools() });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === params?.name);
      if (!tool) return err(-32602, `Strumento sconosciuto: ${params?.name}`);
      try {
        return ok(await tool.run(params?.arguments || {}));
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

export async function handleMcp(body) {
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(handleOne))).filter(Boolean);
    return out.length ? out : null;
  }
  return handleOne(body);
}
