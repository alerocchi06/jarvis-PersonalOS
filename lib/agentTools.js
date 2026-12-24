// Gli strumenti (di SOLA LETTURA) che gli agenti possono usare, per nome.
// Un agente in lib/agenti/ ne elenca i nomi; qui sta cosa fanno davvero.
// "registra" non c'è e non deve esserci: una domanda non scrive niente.
import { MCP_TOOLS } from "@/lib/mcp";
import { readDebts, readGoals, readPeople, readMemory, readTasks, readProfile, readState, readDailyLogs, readExpensesSince, readTicketWatchlist, readAssignments, recordApiCall } from "@/lib/store";
import OpenAI from "openai";
import { freeLlmChain } from "@/lib/agents";
import { searchWithGroq } from "@/lib/groqSearch";
import { searchWithTavily } from "@/lib/tavilySearch";
import { cercaWebPubblica } from "@/lib/cercaWebAgente";
import { normalizeWatchState } from "@/lib/ticketWatchPure";
import { compilaDiario } from "@/lib/diario";
import { cercaInTutte, contenutoDa, leggiCaselle, metadatiRisposta } from "@/lib/caselle";
import { pulisciTestoEsterno } from "@/lib/scudoTesto";
import { searchEverywhere } from "@/lib/searchAll";
import { habitWeekdayPatterns } from "@/lib/habitPatterns";
import { getDateKey, getTodayKey, formatLocal, inizioGiorno } from "@/lib/date";
import { calcolaCheckin } from "@/lib/voli";
import { noteTrovate, completatiDal } from "@/lib/vistaModello";
import { prestitiDalleNote } from "@/lib/prestiti";
import { readNoteDi } from "@/lib/store";
import { GET as sportGET } from "@/app/api/sport/route";
import { GET as f1GET } from "@/app/api/f1/route";
import { withLocalTimes } from "@/lib/localTimes";
import { progresso as progressoMissione, riassunto as riassuntoMissione } from "@/lib/missione";
import { pianoDaUniversita, studioDelGiorno, esamiPerMateria } from "@/lib/pianoStudio";
import { validaModificaGiorno, descriviModificaGiorno } from "@/lib/modificaGiornoStudio";
import {
  validaSpostaTask, selezionaTaskDaSpostare, descriviSpostaTask,
  validaSpostaGiornoStudio, descriviSpostaGiornoStudio,
  validaDividiSpesa, descriviDividiSpesa, descriviCopiaPastiIeri,
} from "@/lib/azioniEsecutore";
import { preparaPastiCopiati } from "@/lib/codiceBarre";
import { validaEmailProposta, descriviPropostaEmail, oggettoRisposta } from "@/lib/gmailInvia";
import { validaCreaEvento, validaSpostaEvento, descriviAzioneCalendario } from "@/lib/azioniCalendario";
import { findGooglePrimaryEvents } from "@/lib/googleCalendar";
import { validatePiano, describePiano, MIN_PASSI, MAX_PASSI } from "@/lib/piano";
import { validateMacCommand, describeMacCommand, MAC_COMMANDS } from "@/lib/macCommands";
import { APP, haFunzione } from "./app.js";
import { getCalendarEvents } from "@/lib/calendar";
import { readAppointmentsLight, readUniversitaCalendario, readDailyLog, readTasksForList } from "@/lib/store";
import { goNoGo } from "@/lib/goNoGo";
import { lineaDelTempo } from "@/lib/scatolaNera";
import { extractAmount } from "@/lib/classifyRules";
import { eventiUniversita, senzaLezioniDoppie } from "@/lib/calendarioUni";
import { buchiLiberi, daGuardare } from "@/lib/tempoLibero";

const text = (value) => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }] });
const json = async (handler) => (await handler(new Request("http://localhost/"))).json();

// Senza parole di soldi: passa dal filtro dell'AI gratuita (lib/finanza.js), che altrimenti la sostituisce con "contenuto riservato".
const NIENTE_IN_GIRO = "Al momento non c'è niente da farsi ridare e niente da riportare.";

// Quelli che esistono già come strumenti del server MCP.
const FROM_MCP = ["oggi", "task_aperti", "calendario", "spese", "patrimonio", "salute", "pasti_oggi"];

// Permesso Google scaduto (lib/gmail.js, err.scaduto): una frase chiara invece dell'errore grezzo "Bad Request".
const GMAIL_SCADUTO = "Il collegamento a Gmail è scaduto: va ricollegato in Impostazioni → Collegamenti (Ricollega).";
async function conGmail(fn) {
  try { return await fn(); } catch (error) { if (error?.scaduto) return text(GMAIL_SCADUTO); throw error; }
}

const OWN_TOOLS = [
  {
    name: "debiti",
    description: "Debiti e crediti con ogni persona: saldo in euro (positivo = ti devono, negativo = devi).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => text((await readDebts()).map((d) => ({ persona: d.persona, saldo: d.saldo, aggiornato: d.updatedAt }))),
  },
  {
    name: "prestiti",
    description: "Gli OGGETTI prestati e non ancora tornati (caricatore, libro…): cosa, chi, da quando. 'dato' = l'ha l'altra persona, 'preso' = l'utente deve restituirlo. Per i soldi usa debiti.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const aperti = prestitiDalleNote(await readNoteDi("prestito"));
      return text(aperti.length ? aperti.map((p) => ({ cosa: p.cosa, chi: p.chi, tipo: p.tipo, da: p.da ? formatLocal(p.da) : null })) : NIENTE_IN_GIRO);
    },
  },
  {
    name: "obiettivi",
    description: "Gli obiettivi dell'utente, con avanzamento e (per quelli di risparmio) importo da raggiungere.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => text((await readGoals()).map((g) => ({ testo: g.text, fatto: g.done, avanzamento: g.progress, importo_obiettivo: g.targetAmount }))),
  },
  {
    name: "incarichi",
    description: "Gli incarichi di Jarvis: la lista 'Tieni d'occhio' (artisti, tour, biglietti, prezzi o notizie monitorati, con l'ultimo riassunto trovato) e le ricerche/azioni in corso o recenti.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const [watch, assignments] = await Promise.all([
        readTicketWatchlist().catch(() => ({ items: [], state: {} })),
        readAssignments().catch(() => []),
      ]);
      const tieniDocchio = (watch.items || []).map((item) => ({
        voce: item,
        riassunto: normalizeWatchState(watch.state?.[item]).summary || null,
      }));
      const lavori = (assignments || []).slice(0, 15).map((a) => ({
        tipo: a.kind,
        titolo: a.title,
        stato: a.status,
        aggiornato: a.lastCheckedAt || a.createdAt || null,
      }));
      return text({ tieni_docchio: tieniDocchio, incarichi: lavori });
    },
  },
  {
    name: "cerca_web",
    description: "Cerca sul web un'informazione PUBBLICA mancante in Jarvis (es. numero di telefono, orari di apertura, sito ufficiale di un posto/circuito di cui hai già nome o indirizzo, oppure notizie su tour/eventi). Passa SOLO parole pubbliche nella query, MAI dati personali, soldi, salute o documenti privati.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Ricerca pubblica breve (es. 'Circuito di Busca numero di telefono' o 'Coldplay tour 2027')" },
      },
      required: ["query"],
      additionalProperties: false,
    },
    run: async ({ query }) => {
      const servizi = [];
      const groqCfg = freeLlmChain(process.env).find((c) => c.provider === "groq");
      if (groqCfg) {
        servizi.push({
          nome: "groq",
          async cerca(q) {
            const client = new OpenAI({
              apiKey: groqCfg.apiKey,
              baseURL: groqCfg.baseURL,
              timeout: 12000,
              maxRetries: 0,
              ...(groqCfg.defaultHeaders ? { defaultHeaders: groqCfg.defaultHeaders } : {}),
            });
            return await searchWithGroq({
              client,
              model: groqCfg.model,
              system: "Cerca sul web l'informazione pubblica richiesta e rispondi in italiano in modo breve, preciso e verificabile, citando la fonte.",
              user: q,
              maxTokens: 600,
            });
          },
        });
      }
      if (process.env.TAVILY_API_KEY) {
        servizi.push({
          nome: "tavily",
          async cerca(q) {
            const tav = await searchWithTavily({ apiKey: process.env.TAVILY_API_KEY, query: q, appendSources: true });
            return { text: tav.text || "", urls: tav.urls || [], searches: tav.text ? 1 : 0, usage: {} };
          },
        });
      }
      const res = await cercaWebPubblica(query, { servizi, env: process.env });
      if (res.ok) {
        recordApiCall({
          kind: `agente-tool-web:${res.provider}`,
          inputTokens: res.usage?.inputTokens || 0,
          outputTokens: res.usage?.outputTokens || 0,
          webSearches: res.searches || 1,
          costUsd: 0,
        }).catch(() => {});
      }
      return text(res.testo);
    },
  },
  {
    name: "persone",
    description: "Le persone conosciute: nome, compleanno e telefono. Usalo per 'quando compie gli anni Anna?' o 'che numero ha Marco?'. Per le note scritte su qualcuno usa memoria.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => text((await readPeople()).map((p) => ({ nome: p.name, compleanno: p.birthday || null, telefono: p.phone || null }))),
  },
  {
    name: "memoria",
    description: "Le note e i pensieri salvati in memoria, dal più recente. Con 'cerca' restano solo quelli che contengono quelle parole.",
    inputSchema: {
      type: "object",
      properties: { cerca: { type: "string", description: "Parole da cercare (facoltativo)" }, limite: { type: "number", description: "Quante al massimo (default 30)" } },
      additionalProperties: false,
    },
    run: async ({ cerca, limite }) => {
      const rows = noteTrovate(await readMemory(500), { cerca, limite });
      return text(rows.map((m) => ({ testo: m.text, fonte: m.source, data: m.createdAt })));
    },
  },
  {
    name: "diario",
    description: "Cosa è successo in UN giorno passato: pasti, spese, task chiusi, abitudini, peso, passi, sonno, allenamenti. Usalo per 'cosa facevo il 12 ottobre?', 'come è andata ieri?', 'cosa ho mangiato lunedì?'. Serve la data in formato AAAA-MM-GG (calcolala tu dalla data di oggi). Se per quel giorno non c'è niente, lo dice: non inventare.",
    inputSchema: { type: "object", properties: { data: { type: "string", description: "Il giorno, AAAA-MM-GG" } }, required: ["data"], additionalProperties: false },
    run: async ({ data }) => {
      if (typeof data !== "string" || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(data)) return text("Serve una data nel formato AAAA-MM-GG.");
      const giornoPrima = new Date(Date.parse(`${data}T12:00:00Z`) - 86400000).toISOString();
      const [logs, spese, tasks, profilo] = await Promise.all([
        readDailyLogs(data, data, { columns: "date,meals,health,habits" }),
        readExpensesSince(giornoPrima),
        readTasks(),
        readProfile({ light: true }),
      ]);
      return text(compilaDiario({
        data,
        log: logs.find((l) => l.date === data) || null,
        spese: spese.filter((e) => getDateKey(new Date(e.createdAt)) === data).map((e) => ({ description: e.description, amount: e.amount })),
        tasks: tasks.filter((t) => t.completedAt && getDateKey(new Date(t.completedAt)) === data).map((t) => ({ title: t.title })),
        abitudini: profilo.habits || [],
      }));
    },
  },
  {
    name: "task_completati",
    description: "I task completati di recente (con la data di chiusura). Usalo per 'cosa ho fatto questa settimana?'. Per quelli ancora da fare usa task_aperti.",
    inputSchema: { type: "object", properties: { giorni: { type: "number", description: "Quanti giorni indietro (default 30)" } }, additionalProperties: false },
    run: async ({ giorni }) => {
      const from = new Date(Date.now() - (Number(giorni) || 30) * 86400000).toISOString();
      const done = completatiDal(await readTasks(), from);
      return text(done.map((t) => ({ titolo: t.title, persona: t.persona || null, progetto: t.progetto || null, completato: formatLocal(t.completedAt) })));
    },
  },
  {
    name: "scatola_nera",
    description: "La scatola nera: per 'perché ho sforato il budget?', 'cos'è andato storto questa settimana?', 'come mai sono così indietro?'. Mette in fila giorno per giorno i fatti di un periodo (spese con le voci, ore di sonno, pasti segnati, task chiusi e nuovi, impegni) e i segnali dei giorni fuori dal solito. Racconta la catena di cause con QUESTI fatti, in modo neutro e senza giudicare; non inventare cause che non compaiono.",
    inputSchema: { type: "object", properties: {
      giorni: { type: "number", description: "Quanti giorni guardare indietro, oggi compreso (default 7, max 31)" },
    }, additionalProperties: false },
    run: async ({ giorni }) => {
      const oggi = getTodayKey();
      const n = Math.max(1, Math.min(31, Number(giorni) || 7));
      const da = getDateKey(new Date(Date.parse(`${oggi}T12:00:00Z`) - (n - 1) * 86400000));
      const [spese, logs, tasks, cal] = await Promise.all([
        readExpensesSince(inizioGiorno(da)).catch(() => []),
        readDailyLogs(da, oggi, { columns: "date,health,meals" }).catch(() => []),
        readTasks().catch(() => []),
        getCalendarEvents().catch(() => ({ events: [] })),
      ]);
      return text(lineaDelTempo({ da, a: oggi, spese, logs, tasks, eventi: cal.events || [] }));
    },
  },
  {
    name: "go_no_go",
    description: "Per i dilemmi 'posso / dovrei / conviene…?' (es. 'esco stasera?', 'compro le scarpe da 90 euro?', 'vado alla partita sabato?'): dà un verdetto GO / VALUTA / NO-GO calcolato in codice dai dati dell'utente (budget del mese, sonno di stanotte, prossimo esame, primo impegno di domani, task in ritardo) con i motivi. Riporta l'esito e i 2-3 motivi principali in poche righe, senza prediche: la decisione resta dell'utente.",
    inputSchema: { type: "object", properties: {
      costo: { type: "number", description: "Quanto costa la cosa da decidere, in euro, se la domanda lo dice" },
      testo: { type: "string", description: "La domanda dell'utente così com'è" },
    }, additionalProperties: false },
    run: async ({ costo, testo }) => {
      const oggi = getTodayKey();
      const domani = getDateKey(new Date(Date.parse(`${oggi}T12:00:00Z`) + 86400000));
      const [profilo, spese, log, tasks, cal, propri, uni] = await Promise.all([
        readProfile(),
        readExpensesSince(inizioGiorno(`${oggi.slice(0, 7)}-01`)).catch(() => []),
        readDailyLog(oggi).catch(() => ({})),
        readTasksForList().catch(() => []),
        getCalendarEvents().catch(() => ({ events: [] })),
        readAppointmentsLight().catch(() => []),
        haFunzione("universita") ? readUniversitaCalendario().catch(() => null) : null,
      ]);
      const tetti = Object.values(profilo.expenseBudgets || {}).map(Number).filter((x) => Number.isFinite(x) && x > 0);
      const giornoRoma = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(iso));
      const oraRoma = (iso) => new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
      const altri = [...(cal.events || []), ...propri];
      const eventiDomani = [...altri, ...(uni ? senzaLezioniDoppie(eventiUniversita(uni, { da: domani, a: domani, oggi }), altri) : [])]
        .filter((e) => e?.start && !e.allDay && !daGuardare(e) && giornoRoma(e.start) === domani)
        .sort((a, b) => a.start.localeCompare(b.start));
      const esame = (uni?.exams || []).filter((x) => x.date >= oggi).sort((a, b) => a.date.localeCompare(b.date))[0];
      const giorni = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
      const c = Number(costo);
      return text(goNoGo({
        costo: Number.isFinite(c) && c > 0 ? c : (testo ? extractAmount(testo) : null),
        spesaMese: spese.filter((e) => e.kind !== "entrata").reduce((t, e) => t + (Number(e.amount) || 0), 0),
        budgetMese: tetti.length ? tetti.reduce((t, x) => t + x, 0) : null,
        oreSonno: Number(log?.health?.sleepHours) || null,
        esame: esame ? { materia: esame.subject, giorni: giorni(oggi, esame.date) } : null,
        primoDomani: eventiDomani[0] ? { ora: oraRoma(eventiDomani[0].start), titolo: eventiDomani[0].title } : null,
        taskInRitardo: tasks.filter((t) => !t.completedAt && t.fascia === "in-ritardo").length,
      }));
    },
  },
  {
    name: "tempo_libero",
    description: "Quando l'utente è LIBERO: i buchi senza impegni giorno per giorno (calendari collegati, appuntamenti di Jarvis, lezioni ed esami dell'università), già calcolati in ora di Roma. Usalo per 'quando sono libero?', 'quando ho 2 ore per studiare / andare in palestra?', 'trovami un momento per…'. Non inventare orari: proponi solo buchi che compaiono qui. Partite e gare (F1, calcio) non sono contate come impegni: se uno cade in un buco proposto, puoi dirlo.",
    inputSchema: { type: "object", properties: {
      giorni: { type: "number", description: "Quanti giorni guardare, da oggi (default 7, max 21)" },
      minuti: { type: "number", description: "Durata minima di un buco in minuti (default 60)" },
      dalle: { type: "string", description: "Inizio della fascia utile, HH:MM (default 08:00)" },
      alle: { type: "string", description: "Fine della fascia utile, HH:MM (default 22:00)" },
    }, additionalProperties: false },
    run: async ({ giorni, minuti, dalle, alle }) => {
      const oggi = getTodayKey();
      const n = Math.max(1, Math.min(21, Number(giorni) || 7));
      const a = getDateKey(new Date(Date.parse(`${oggi}T12:00:00Z`) + (n - 1) * 86400000));
      const [cal, propri, uni] = await Promise.all([
        getCalendarEvents().catch(() => ({ events: [] })),
        readAppointmentsLight().catch(() => []),
        haFunzione("universita") ? readUniversitaCalendario().catch(() => null) : null,
      ]);
      const altri = [...(cal.events || []), ...propri];
      const eventi = [...altri, ...(uni ? senzaLezioniDoppie(eventiUniversita(uni, { da: oggi, a, oggi }), altri) : [])];
      const ora = (x, d) => (/^\d\d:\d\d$/.test(x || "") ? x : d);
      // le partite e le gare non sono impegni: si contano a parte (se l'utente vuole vederle, lo dice lui)
      const guardare = eventi.filter((e) => !e.allDay && daGuardare(e)).map((e) => ({ titolo: e.title, quando: formatLocal(e.start) }));
      return text({ buchi: buchiLiberi({ eventi: eventi.filter((e) => !daGuardare(e)), da: oggi, giorni: n, dalle: ora(dalle, "08:00"), alle: ora(alle, "22:00"), minimoMin: Math.max(15, Math.min(600, Number(minuti) || 60)), adesso: Date.now() }), eventi_da_guardare_non_contati: guardare.slice(0, 20) });
    },
  },
  {
    name: "universita",
    description: "L'università dell'utente: orario settimanale delle lezioni, esami (con date e argomenti) e materie. Usalo per 'che lezioni ho domani?' o 'quando è l'esame?'. Per cosa studiare giorno per giorno usa piano_studio.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      // solo orario ed esami: nello stesso campo vivono anche piano di studio, ripasso, arredo e missioni, che qui non servono
      const u = (await readProfile()).university || {};
      return text({ schedule: u.schedule || [], scheduleFrom: u.scheduleFrom || null, scheduleTo: u.scheduleTo || null, exams: u.exams || [] });
    },
  },
  {
    name: "missioni",
    description: "Usalo per 'a che punto sono con la sessione d'esami / il trasloco?'. Le missioni dell'utente: obiettivi grandi (es. 'sessione d'esami') già trasformati in passi/task, con a che punto sono (passi fatti su totali, percentuale, prossimo passo).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const [profile, tasks] = await Promise.all([readProfile(), readTasks()]);
      const lista = (profile.university?.missioni || []).map((m) => progressoMissione(m, tasks));
      return text(lista.length ? lista.map((p) => ({ riassunto: riassuntoMissione(p), passi: p.passi })) : "Nessuna missione: si creano chiedendo un piano (es. 'preparami un piano per la sessione d'esami').");
    },
  },
  {
    name: "piano_studio",
    description: "Il piano di studio dell'utente (Università → Piano di studio): cosa studiare ogni giorno per ogni materia, con ripassi, simulazioni e temi d'esame completi. Restituisce oggi e i prossimi giorni (default 3, massimo 14), più gli arretrati se sei indietro. Usalo per 'cosa devo studiare oggi?'; per l'orario delle lezioni usa universita.",
    inputSchema: { type: "object", properties: { giorni: { type: "number", description: "Quanti giorni da oggi (default 3, massimo 14)" } }, additionalProperties: false },
    run: async ({ giorni } = {}) => {
      const uni = (await readProfile()).university || {};
      const plan = uni.studyPlan;
      if (!plan?.da || !plan?.a || !plan.materie?.length) return text("Non c'è ancora un piano di studio: si crea in Università → Piano di studio.");
      const piano = pianoDaUniversita(plan, uni.exams, getTodayKey());
      const n = Math.min(14, Math.max(1, Math.floor(Number(giorni)) || 3));
      const out = [];
      const t0 = new Date(`${getTodayKey()}T12:00:00Z`).getTime();
      for (let i = 0; i < n; i++) {
        const k = new Date(t0 + i * 86400000).toISOString().slice(0, 10);
        if (k < plan.da || !piano.giorni[k]) continue;
        out.push({ giorno: k, studio: studioDelGiorno(piano, k), lezioni: (piano.giorni[k] || []).filter((v) => v.tipo === "lezione").map((v) => `${v.materia} ${v.testo.replace("Lezione ", "")}`) });
      }
      return text({ periodo: `${plan.da} → ${piano.fine}`, studio_nuovo_fino_al: piano.fineStudio, in_ritardo: piano.indietro.length ? piano.indietro : "nessuno: sei in pari", giorni: out.length ? out : "Oggi è fuori dal periodo del piano." });
    },
  },
  {
    name: "letture",
    description: "I libri letti, in lettura o da leggere, con avanzamento e voto. Usalo per 'che libro sto leggendo?'.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => text((await readProfile()).reading || []),
  },
  {
    name: "viaggi",
    description: "I viaggi e i voli (passati e in programma): destinazione, date, compagnia, numero volo, terminal, PNR, posto scelto, orario apertura check-in già calcolato in ora italiana e link check-in. Usalo per 'quando parto?', 'da che terminal parto?', 'quando apre il check-in?'. Per prezzi o disponibilità di nuovi voli e hotel serve la ricerca sul web, non questo.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const trips = (await readProfile()).trips || [];
      const arricchiti = trips.map((t) => ({
        ...t,
        prenotazioni: (t.prenotazioni || []).map((p) => {
          if (p?.tipo !== "volo") return p;
          const calc = calcolaCheckin(p.volo || p);
          return {
            ...p,
            checkinStato: calc.stato,
            checkinApreLocale: calc.checkinApreAt ? formatLocal(calc.checkinApreAt) : null,
            checkinSpiegazione: calc.spiegazione,
            checkinUrl: calc.checkinUrl,
          };
        }),
      }));
      return text(arricchiti);
    },
  },
  {
    name: "cerca_ovunque",
    description: `Cerca una parola o una frase in TUTTO quello che ${APP.nome} sa: memoria, task (anche completati), catture, persone, spese, appuntamenti. Utile per 'dove avevo scritto di…?' o 'ritrova…'. Restituisce i risultati migliori con da dove vengono.`,
    inputSchema: { type: "object", properties: { cerca: { type: "string", description: "Le parole da cercare" } }, required: ["cerca"], additionalProperties: false },
    run: async ({ cerca }) => {
      const q = typeof cerca === "string" ? cerca.trim().slice(0, 120) : "";
      if (!q) return { ...text("Serve cosa cercare."), isError: true };
      const results = searchEverywhere(await readState({ recall: true }), q);
      return text(results.length ? results : "Non ho trovato niente con queste parole.");
    },
  },
  {
    name: "abitudini_andamento",
    description: "Come stai andando con le abitudini negli ultimi due mesi: percentuale per abitudine, giorno della settimana migliore e peggiore, e le percentuali di ogni giorno. Utile per 'in che giorni salto le abitudini?'.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const profile = await readProfile({ light: true });
      const today = getTodayKey();
      const from = getDateKey(new Date(Date.now() - 56 * 86400000));
      const logs = await readDailyLogs(from, today, { columns: "date,habits" });
      const byDate = Object.fromEntries(logs.map((l) => [l.date, l]));
      return text(habitWeekdayPatterns(profile.habits || [], byDate));
    },
  },
  {
    name: "cerca_email",
    description: "Cerca nella posta dell'utente, in TUTTE le caselle collegate (Gmail personale, università…) (sola lettura), con la sintassi di Gmail: 'from:marco', 'is:unread', 'subject:fattura', 'newer_than:7d'. Restituisce mittente, oggetto, data e anteprima. Non legge il testo intero.",
    inputSchema: { type: "object", properties: { cerca: { type: "string", description: "La ricerca, in sintassi Gmail" }, limite: { type: "number", description: "Quanti messaggi al massimo (default 8, massimo 10)" } }, required: ["cerca"], additionalProperties: false },
    run: async ({ cerca, limite }) => {
      const caselle = await leggiCaselle();
      if (!caselle.length) return text("Gmail non è collegato: va collegato in Impostazioni → Collegamenti.");
      const q = typeof cerca === "string" ? cerca.trim() : "";
      if (!q) return { ...text("Serve cosa cercare."), isError: true };
      return conGmail(async () => {
        // in tutte le caselle collegate (la principale e le altre, es. quella del Ateneo): ogni risultato dice da quale viene
        const mails = await cercaInTutte({ query: q, max: Number(limite) || 8, caselle });
        const pulite = mails.map((m) => ({
          ...m,
          da: pulisciTestoEsterno(m.da),
          oggetto: pulisciTestoEsterno(m.oggetto),
          anteprima: pulisciTestoEsterno(m.anteprima),
        }));
        return text(pulite.length ? pulite : "Nessun messaggio trovato.");
      });
    },
  },
  {
    name: "leggi_email",
    description: "Legge il testo di UNA email (sola lettura), dato il suo id (campo 'id' dei risultati di cerca_email o email_recenti). Usalo solo quando l'anteprima non basta a rispondere, per esempio 'cosa dice esattamente la mail di Marco'. Restituisce al massimo 2500 caratteri.",
    inputSchema: { type: "object", properties: { id: { type: "string", description: "L'id del messaggio" } }, required: ["id"], additionalProperties: false },
    run: async ({ id }) => {
      const caselle = await leggiCaselle();
      if (!caselle.length) return text("Gmail non è collegato: va collegato in Impostazioni → Collegamenti.");
      if (typeof id !== "string" || !/^(\d{1,2}~)?[0-9a-f]{8,32}$/i.test(id)) return { ...text("Serve l'id di un messaggio trovato prima con cerca_email."), isError: true };
      return conGmail(async () => {
        const { bodyText } = await contenutoDa(id, caselle);
        return text(bodyText ? pulisciTestoEsterno(bodyText).slice(0, 2500) : "Il messaggio non ha testo leggibile.");
      });
    },
  },
  {
    name: "email_recenti",
    description: "Le email arrivate di recente nella casella (sola lettura): id, mittente, oggetto, anteprima. Con solo_non_lette=true solo quelle non lette. Usalo per 'ho email nuove?'; per cercare per mittente o parola usa cerca_email.",
    inputSchema: { type: "object", properties: { solo_non_lette: { type: "boolean" }, giorni: { type: "number", description: "Quanti giorni indietro (default 3)" } }, additionalProperties: false },
    run: async ({ solo_non_lette, giorni }) => {
      const caselle = await leggiCaselle();
      if (!caselle.length) return text("Gmail non è collegato: va collegato in Impostazioni → Collegamenti.");
      const days = Math.min(Math.max(1, Number(giorni) || 3), 30);
      return conGmail(async () => {
        const mails = await cercaInTutte({ query: `newer_than:${days}d in:inbox${solo_non_lette ? " is:unread" : ""}`, max: 10, caselle });
        const pulite = mails.map((m) => ({
          ...m,
          da: pulisciTestoEsterno(m.da),
          oggetto: pulisciTestoEsterno(m.oggetto),
          anteprima: pulisciTestoEsterno(m.anteprima),
        }));
        return text(pulite.length ? pulite : "Nessuna email in questo periodo.");
      });
    },
  },
  {
    name: "sport",
    description: "Calcio: prossime partite e ultimi risultati della squadra del cuore, e la classifica. Per gli orari usa i campi *_locale (ora di Roma), non quelli in UTC.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => text(withLocalTimes(await json(sportGET))),
  },
  {
    name: "f1",
    description: "Formula 1: prossima gara, classifica piloti e costruttori. Per gli orari usa i campi *_locale (ora di Roma), non quelli in UTC.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => text(withLocalTimes(await json(f1GET))),
  },
];

// Gli strumenti che PREPARANO un'azione senza eseguirla: la mettono in
// ctx.proposals, e la Modalità Jarvis la mostra con un pulsante Conferma.
// Un tetto di tre proposte per richiesta: niente valanghe.
const MAX_PROPOSALS = 3;
function proposalTools(ctx) {
  const room = () => ctx.proposals.length < MAX_PROPOSALS;
  return [
    {
      name: "proponi_registrazione",
      description: "Prepara una registrazione (task, spesa, debito, appuntamento, nota, peso...) scritta come nella barra di cattura, per es. 'ho speso 12 euro di caffè' o 'ricordami di chiamare Marco domani'. NON la esegue: l'utente deve confermare con un tocco.",
      inputSchema: { type: "object", properties: { frase: { type: "string", description: "La frase da registrare, in italiano" } }, required: ["frase"], additionalProperties: false },
      run: async ({ frase }) => {
        const f = typeof frase === "string" ? frase.trim().slice(0, 400) : "";
        if (!f) return { ...text("Serve la frase da registrare."), isError: true };
        if (!room()) return { ...text("Troppe proposte in una volta: ne bastano poche."), isError: true };
        ctx.proposals.push({ kind: "registra", args: { frase: f }, testo: `Registra: ${f}` });
        return text("Proposta preparata. L'utente deve confermarla con un tocco: dillo, senza ripetere la richiesta.");
      },
    },
    {
      name: "proponi_piano",
      description: `Prepara un PIANO per un obiettivo grande (es. 'preparami la sessione d'esami', 'organizza il trasloco'): da ${MIN_PASSI} a ${MAX_PASSI} passi concreti, ognuno scritto come una frase della barra di cattura con la sua scadenza (es. 'studiare analisi 1 capitoli 1-3 entro lunedì 9 novembre'). Prima guarda task_aperti e tempo_libero e metti le scadenze nei giorni con un buco vero. NON registra niente: l'utente conferma con un solo tocco e i passi diventano task.`,
      inputSchema: { type: "object", properties: { titolo: { type: "string", description: "Il nome del piano" }, passi: { type: "array", items: { type: "string" }, description: "I passi, in ordine, come frasi di cattura" } }, required: ["titolo", "passi"], additionalProperties: false },
      run: async (args) => {
        const piano = validatePiano(args);
        if (!piano) return { ...text(`Serve un titolo e da ${MIN_PASSI} a ${MAX_PASSI} passi.`), isError: true };
        if (!room()) return { ...text("Troppe proposte in una volta: ne bastano poche."), isError: true };
        ctx.proposals.push({ kind: "piano", args: piano, testo: describePiano(piano) });
        return text("Piano preparato. L'utente deve confermarlo con un tocco: riassumilo in due righe, senza ripetere tutti i passi.");
      },
    },
    {
      name: "proponi_completamento",
      description: "Prepara il completamento di un task aperto (serve il suo id, che trovi con task_aperti). NON lo esegue: l'utente deve confermare con un tocco.",
      inputSchema: { type: "object", properties: { id: { type: "string", description: "L'id del task" }, titolo: { type: "string", description: "Il titolo del task, per mostrarlo" } }, required: ["id", "titolo"], additionalProperties: false },
      run: async ({ id, titolo }) => {
        if (typeof id !== "string" || !id.trim()) return { ...text("Serve l'id del task (usa task_aperti)."), isError: true };
        if (!room()) return { ...text("Troppe proposte in una volta: ne bastano poche."), isError: true };
        const t = typeof titolo === "string" ? titolo.trim().slice(0, 120) : "";
        ctx.proposals.push({ kind: "completa_task", args: { id: id.trim() }, testo: `Completa il task: ${t || id}` });
        return text("Proposta preparata. L'utente deve confermarla con un tocco: dillo, senza ripetere la richiesta.");
      },
    },
    {
      name: "proponi_modifica_giorno_studio",
      description: "Prepara la modifica di UNA giornata del piano di studio (Università → Piano di studio): riscrive cosa si studia in quel giorno con gli argomenti dati (es. 'modificami giovedì con Analisi: integrali e Fisica: esercizi'). Funziona solo se il piano è scritto a mano. Le materie devono essere quelle del piano (le vedi con piano_studio o universita). Le voci date SOSTITUISCONO quelle del giorno; voci vuote = giornata svuotata. NON la applica: l'utente deve confermare con un tocco.",
      inputSchema: {
        type: "object",
        properties: {
          giorno: { type: "string", description: "Il giorno, AAAA-MM-GG (calcolalo dalla data di oggi se l'utente dice 'giovedì' o 'domani')" },
          voci: { type: "array", description: "Cosa si studia quel giorno, in ordine", items: { type: "object", properties: { materia: { type: "string" }, testo: { type: "string", description: "L'argomento" }, fascia: { type: "string", enum: ["mattina", "pomeriggio"] } }, required: ["materia", "testo"], additionalProperties: false } },
        },
        required: ["giorno", "voci"],
        additionalProperties: false,
      },
      run: async (input) => {
        const uni = (await readProfile()).university || {};
        const v = validaModificaGiorno(input, uni.studyPlan, esamiPerMateria(uni.studyPlan?.materie || [], uni.exams, getTodayKey()));
        if (v.errore) return { ...text(v.errore), isError: true };
        if (!room()) return { ...text("Troppe proposte in una volta: ne bastano poche."), isError: true };
        ctx.proposals.push({ kind: "modifica_giorno_studio", args: v, testo: descriviModificaGiorno(v) });
        return text("Proposta preparata. L'utente deve confermarla con un tocco: riassumila in una riga, senza ripetere tutte le voci.");
      },
    },
    {
      name: "proponi_comando_mac",
      description: `Prepara un comando per il Mac dell'utente (funziona solo se il suo Mac è acceso con il programma di ${APP.nome}). Comandi possibili: ${Object.entries(MAC_COMMANDS).map(([k, v]) => `${k} (${v.descrizione}; argomento: ${v.argomento})`).join(" · ")}. NON lo esegue: l'utente deve confermare con un tocco.`,
      inputSchema: {
        type: "object",
        properties: { comando: { type: "string", enum: Object.keys(MAC_COMMANDS) }, argomento: { type: "string", description: "L'argomento del comando" } },
        required: ["comando", "argomento"],
        additionalProperties: false,
      },
      run: async (input) => {
        const v = validateMacCommand(input);
        if (!v) return { ...text("Comando non valido o non consentito: riprova con uno di quelli elencati."), isError: true };
        if (!room()) return { ...text("Troppe proposte in una volta: ne bastano poche."), isError: true };
        ctx.proposals.push({ kind: "mac", args: v, testo: describeMacCommand(v) });
        return text("Proposta preparata. L'utente deve confermarla con un tocco: dillo, senza ripetere la richiesta. Funziona solo se il suo Mac è acceso.");
      },
    },
    {
      name: "proponi_sposta_task",
      description: "Prepara lo spostamento (rimando) di uno o più task aperti a una data futura o a oggi (es. 'sposta a domani tutti i task scaduti', 'rimanda la bolletta a lunedì'). Usa gruppo='in-ritardo' per tutti i task scaduti, gruppo='oggi' per quelli di oggi, oppure ids (trovati con task_aperti) per task specifici. NON sposta niente da solo: l'utente deve confermare con un tocco.",
      inputSchema: {
        type: "object",
        properties: {
          giorno: { type: "string", description: "La data di arrivo, AAAA-MM-GG (calcolala da oggi)" },
          gruppo: { type: "string", enum: ["in-ritardo", "oggi"], description: "Un intero gruppo di task da spostare (in alternativa a ids)" },
          ids: { type: "array", items: { type: "string" }, description: "Gli id esatti dei task da spostare (trovati con task_aperti)" },
        },
        required: ["giorno"],
        additionalProperties: false,
      },
      run: async (input) => {
        const oggi = getTodayKey();
        const v = validaSpostaTask(input, oggi);
        if (v.errore) return { ...text(v.errore), isError: true };
        const trovati = selezionaTaskDaSpostare(await readTasksForList(), { ids: v.ids, gruppo: v.gruppo, oggi });
        if (!trovati.length) return text("Non ci sono task aperti corrispondenti da spostare.");
        if (!room()) return { ...text("Troppe proposte in una volta: ne bastano poche."), isError: true };
        const ids = trovati.map((t) => t.id);
        const titoli = trovati.map((t) => t.title);
        ctx.proposals.push({ kind: "sposta_task", args: { ids, giorno: v.giorno }, testo: descriviSpostaTask({ titoli, giorno: v.giorno }) });
        return text(`Proposta preparata per ${ids.length} ${ids.length === 1 ? "task" : "task"}. L'utente deve confermarla con un tocco: dillo brevemente.`);
      },
    },
    {
      name: "proponi_sposta_giorno_studio",
      description: "Prepara lo spostamento di UN'INTERA giornata del piano di studio scritto a mano (es. 'sposta lo studio di oggi a domani') senza muovere le altre giornate. Serve la data di partenza (da) e di arrivo (a) in formato AAAA-MM-GG. NON sposta niente da solo: l'utente deve confermare con un tocco.",
      inputSchema: {
        type: "object",
        properties: {
          da: { type: "string", description: "Giorno da spostare, AAAA-MM-GG" },
          a: { type: "string", description: "Nuovo giorno, AAAA-MM-GG" },
        },
        required: ["da", "a"],
        additionalProperties: false,
      },
      run: async (input) => {
        const oggi = getTodayKey();
        const uni = (await readProfile()).university || {};
        const esami = esamiPerMateria(uni.studyPlan?.materie || [], uni.exams, oggi);
        const v = validaSpostaGiornoStudio(input, uni.studyPlan, esami, oggi);
        if (v.errore) return { ...text(v.errore), isError: true };
        if (!room()) return { ...text("Troppe proposte in una volta: ne bastano poche."), isError: true };
        ctx.proposals.push({ kind: "sposta_giorno_studio", args: { da: v.da, a: v.a }, testo: descriviSpostaGiornoStudio(v) });
        return text("Proposta preparata. L'utente deve confermarla con un tocco: riassumila in una riga.");
      },
    },
    {
      name: "proponi_dividi_spesa",
      description: "Prepara la divisione di una spesa pagata con amici (es. 'ho speso 45 euro di pizza con Marco e Luca'): registra la tua quota tra le spese e segna nei debiti quanto ti deve ogni amico. NON salva niente da solo: l'utente deve confermare con un tocco.",
      inputSchema: {
        type: "object",
        properties: {
          descrizione: { type: "string", description: "Cosa è stato pagato (es. Pizza, Cena, Benzina)" },
          totale: { type: "number", description: "Importo totale pagato in euro" },
          persone: { type: "array", items: { type: "string" }, description: "Nomi degli amici con cui dividere la spesa (escluso l'utente)" },
          includi_me: { type: "boolean", description: "true se partecipi anche tu alla spesa (default true), false se hai anticipato tutto solo per gli altri" },
        },
        required: ["descrizione", "totale", "persone"],
        additionalProperties: false,
      },
      run: async (input) => {
        const v = validaDividiSpesa(input);
        if (v.errore) return { ...text(v.errore), isError: true };
        if (!room()) return { ...text("Troppe proposte in una volta: ne bastano poche."), isError: true };
        ctx.proposals.push({
          kind: "dividi_spesa",
          args: { descrizione: v.descrizione, totale: v.totale, persone: v.persone, includiMe: v.includiMe },
          testo: descriviDividiSpesa(v),
        });
        return text("Proposta preparata. L'utente deve confermarla con un tocco: riassumi in una riga la tua quota e i crediti.");
      },
    },
    {
      name: "proponi_copia_pasti_ieri",
      description: "Prepara la copia dei pasti mangiati ieri nella giornata di oggi (senza doppioni). Usalo per 'copia i pasti di ieri' o 'oggi ho mangiato come ieri'. NON salva niente da solo: l'utente deve confermare con un tocco.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      run: async () => {
        const oggi = getTodayKey();
        const ieri = getDateKey(new Date(Date.parse(`${oggi}T12:00:00Z`) - 86400000));
        const [logIeri, logOggi] = await Promise.all([readDailyLog(ieri), readDailyLog(oggi)]);
        const ieriMeals = Array.isArray(logIeri?.meals) ? logIeri.meals : [];
        if (!ieriMeals.length) return text("Ieri non risultano pasti registrati da copiare.");
        const daCopiare = preparaPastiCopiati(ieriMeals, Array.isArray(logOggi?.meals) ? logOggi.meals : []);
        if (!daCopiare.length) return text("I pasti di ieri sono già tutti segnati oggi.");
        if (!room()) return { ...text("Troppe proposte in una volta: ne bastano poche."), isError: true };
        ctx.proposals.push({ kind: "copia_pasti_ieri", args: {}, testo: descriviCopiaPastiIeri(daCopiare) });
        return text("Proposta preparata. L'utente deve confermarla con un tocco: dillo brevemente.");
      },
    },
    {
      name: "proponi_invia_email",
      description: "Prepara l'invio di una email (o il salvataggio come bozza su Gmail) dal tuo account Gmail collegato. Per rispondere a una mail ricevuta, cercala prima con cerca_email/email_recenti e passa il suo id in rispondi_a (così risponde nello stesso thread e compila destinatario e oggetto). Per una nuova email, se non hai l'indirizzo cercalo prima in cerca_email (mai inventarlo!). Usa modo='bozza' se l'utente chiede di salvarla come bozza. NON invia mai nulla da solo: l'utente vede destinatario, oggetto e testo e deve premere Conferma.",
      inputSchema: {
        type: "object",
        properties: {
          a: { type: "string", description: "Indirizzo email del destinatario (facoltativo se rispondi_a è compilato)" },
          oggetto: { type: "string", description: "Oggetto della mail (facoltativo se rispondi_a è compilato)" },
          testo: { type: "string", description: "Testo completo della mail, scritto bene in italiano (o nella lingua richiesta)" },
          rispondi_a: { type: "string", description: "Id del messaggio a cui rispondere (da cerca_email o email_recenti), facoltativo" },
          modo: { type: "string", enum: ["invia", "bozza"], description: "'invia' per spedire dopo conferma (default), 'bozza' per salvare nelle bozze di Gmail" },
        },
        required: ["testo"],
        additionalProperties: false,
      },
      run: async ({ a, oggetto, testo, rispondi_a, modo }) => {
        const caselle = await leggiCaselle();
        if (!caselle.length) return text("Gmail non è collegato: va collegato in Impostazioni → Collegamenti.");
        let to = a;
        let subj = oggetto;
        let threadId = null;
        let inReplyTo = null;
        let references = null;
        let daCasella = caselle[0].email;
        if (rispondi_a) {
          try {
            const meta = await metadatiRisposta(rispondi_a, caselle);
            if (!to) to = meta.replyTo || meta.from;
            if (!subj) subj = oggettoRisposta(meta.subject);
            threadId = meta.threadId || null;
            inReplyTo = meta.messageIdHeader || null;
            references = [meta.references, meta.messageIdHeader].filter(Boolean).join(" ").trim() || null;
            daCasella = meta.casella || daCasella;
          } catch (error) {
            if (error?.scaduto) return text(GMAIL_SCADUTO);
            return { ...text("Non sono riuscito a leggere la mail a cui rispondere — controlla l'id."), isError: true };
          }
        }
        const v = validaEmailProposta({ a: to, oggetto: subj, testo, modo, rispondiA: rispondi_a, threadId, inReplyTo, references, casella: daCasella });
        if (v.errore) return { ...text(v.errore), isError: true };
        if (!room()) return { ...text("Troppe proposte in una volta: ne bastano poche."), isError: true };
        ctx.proposals.push({
          kind: "invia_email",
          args: v,
          testo: descriviPropostaEmail({ ...v, daCasella }),
        });
        return text("Proposta email preparata. L'utente leggerà destinatario, oggetto e testo e dovrà toccare Conferma: dillo brevemente senza rileggere tutta la mail.");
      },
    },
    {
      name: "proponi_calendario",
      description: "Prepara la creazione, lo spostamento o la cancellazione di un appuntamento su Jarvis E Google Calendar (sincronizzato nei due sensi). Usa azione='crea' (servono titolo, data AAAA-MM-GG, ora HH:MM, durata_min facoltativa), azione='sposta' (servono id o cerca per trovare l'evento, più nuova data AAAA-MM-GG e ora HH:MM), oppure azione='cancella' (id o cerca). Funziona sia per gli appuntamenti di Jarvis sia per quelli creati direttamente su Google Calendar. NON modifica nulla da solo: l'utente deve confermare con un tocco.",
      inputSchema: {
        type: "object",
        properties: {
          azione: { type: "string", enum: ["crea", "sposta", "cancella"], description: "Cosa fare sull'evento" },
          titolo: { type: "string", description: "Titolo dell'appuntamento (obbligatorio per crea; facoltativo per rinominare in sposta)" },
          id: { type: "string", description: "Id dell'appuntamento di Jarvis (da calendario), facoltativo" },
          google_id: { type: "string", description: "Id dell'evento su Google Calendar, facoltativo" },
          cerca: { type: "string", description: "Parola del titolo dell'evento da trovare (per sposta o cancella quando non hai l'id)" },
          data: { type: "string", description: "Data (nuova data per sposta, data evento per crea), AAAA-MM-GG" },
          ora: { type: "string", description: "Ora italiana HH:MM (es. 16:00)" },
          durata_min: { type: "number", description: "Durata in minuti (default 60 per crea; per sposta tiene la durata originale)" },
        },
        required: ["azione"],
        additionalProperties: false,
      },
      run: async ({ azione, titolo, id, google_id, cerca, data, ora, durata_min }) => {
        if (!room()) return { ...text("Troppe proposte in una volta: ne bastano poche."), isError: true };
        if (azione === "crea") {
          const v = validaCreaEvento({ titolo, data, ora, durata_min });
          if (v.errore) return { ...text(v.errore), isError: true };
          ctx.proposals.push({ kind: "calendario_evento", args: v, testo: descriviAzioneCalendario(v) });
          return text("Proposta calendario preparata. L'utente deve confermarla con un tocco: dillo brevemente.");
        }
        // sposta o cancella: prima cerchiamo tra gli appuntamenti di Jarvis, poi su Google Calendar principale
        const own = await readAppointmentsLight().catch(() => []);
        let target = id ? own.find((a) => a.id === id) : null;
        let isGoogleOnly = false;
        const query = String(cerca || titolo || "").trim().toLowerCase();
        if (!target && !google_id && query) {
          const fromMs = Date.now() - 2 * 86400000;
          const matchesOwn = own.filter((a) => Date.parse(a.end || a.start) >= fromMs && String(a.title || "").toLowerCase().includes(query));
          if (matchesOwn.length === 1) target = matchesOwn[0];
          else if (matchesOwn.length > 1) {
            return text(`Ho trovato più appuntamenti corrispondenti: ${matchesOwn.slice(0, 5).map((a) => `${a.title} (${formatLocal(a.start)}, id: ${a.id})`).join(" · ")}. Specifica quale usando l'id.`);
          }
        }
        if (!target) {
          const now = Date.now();
          const gRes = await findGooglePrimaryEvents({
            q: google_id ? "" : (cerca || titolo || ""),
            timeMin: new Date(now - 2 * 86400000).toISOString(),
            timeMax: new Date(now + 60 * 86400000).toISOString(),
          });
          const items = (gRes.items || []).filter((e) => e?.id && e?.start?.dateTime);
          const found = google_id
            ? items.filter((e) => e.id === google_id)
            : (query ? items.filter((e) => String(e.summary || "").toLowerCase().includes(query)) : []);
          if (found.length === 1) {
            isGoogleOnly = true;
            target = { googleId: found[0].id, title: found[0].summary || "(senza titolo)", start: found[0].start.dateTime, end: found[0].end?.dateTime || null };
          } else if (found.length > 1) {
            return text(`Ho trovato più eventi su Google Calendar: ${found.slice(0, 5).map((e) => `${e.summary} (${formatLocal(e.start.dateTime)}, google_id: ${e.id})`).join(" · ")}. Specifica quale usando google_id.`);
          }
        }
        if (!target) return { ...text("Non ho trovato nessun evento corrispondente in calendario."), isError: true };

        if (azione === "cancella") {
          const args = {
            azione: "cancella",
            ...(isGoogleOnly ? { googleId: target.googleId } : { jarvisId: target.id }),
            titolo: target.title,
            start: target.start,
          };
          ctx.proposals.push({ kind: "calendario_evento", args, testo: descriviAzioneCalendario(args) });
          return text("Proposta di cancellazione preparata. L'utente deve confermarla con un tocco: dillo brevemente.");
        }
        const durataOriginaleMs = target.end && target.start ? Math.max(15 * 60000, Date.parse(target.end) - Date.parse(target.start)) : 60 * 60000;
        const v = validaSpostaEvento({ titolo: titolo && titolo.trim() !== target.title ? titolo : target.title, data, ora, durata_min, durataOriginaleMs });
        if (v.errore) return { ...text(v.errore), isError: true };
        const args = {
          azione: "sposta",
          ...(isGoogleOnly ? { googleId: target.googleId } : { jarvisId: target.id }),
          titolo: v.titolo || target.title,
          start: v.start,
          end: v.end,
        };
        ctx.proposals.push({ kind: "calendario_evento", args, testo: descriviAzioneCalendario(args) });
        return text("Proposta di spostamento preparata. L'utente deve confermarla con un tocco: dillo brevemente.");
      },
    },
  ];
}

export function allAgentTools(ctx = { proposals: [] }) {
  return [...MCP_TOOLS.filter((t) => FROM_MCP.includes(t.name)), ...OWN_TOOLS, ...proposalTools(ctx)];
}
