// Le regole "se… allora…" che scrivi tu (anche in italiano naturale con AI):
// es. "quando spendo sopra 50 €, avvisami su WhatsApp", "ogni domenica sera fai preparare il piano a Clover",
// "se arriva una mail del Ateneo, crea un task e avvisami".
// Pura: valida le regole e dice quali azioni scattano per un evento; chi le esegue è lib/automazioniEsegui.js.
import { BOT_MAC_PREDEFINITI, eDatoPrivatoPerBotMac } from "./mausbotPonte.js";

export const EVENTI_PRIVATI_PER_BOT = new Set(["spesa", "peso", "sonno", "email_ricevuta"]);

export const FASCE_PROGRAMMA = [
  ["mattina", "Ogni mattina"],
  ["sera", "Ogni sera"],
  ["domenica_sera", "Domenica sera"],
  ["lunedi_mattina", "Lunedì mattina"],
];
const FASCE_VALIDE = new Set(FASCE_PROGRAMMA.map(([k]) => k));
export const BOT_AUTOMAZIONI = BOT_MAC_PREDEFINITI.map((b) => b.nome);

export const EVENTI = {
  spesa: { etichetta: "Registro una spesa", condizioni: ["importo_sopra", "categoria", "testo_contiene"] },
  task_chiuso: { etichetta: "Chiudo un task", condizioni: ["testo_contiene", "progetto"] },
  abitudine_fatta: { etichetta: "Completo un'abitudine", condizioni: ["testo_contiene"] },
  peso: { etichetta: "Registro il peso", condizioni: ["valore_sopra", "valore_sotto"] },
  sonno: { etichetta: "Registro il sonno", condizioni: ["valore_sotto", "valore_sopra"] },
  email_ricevuta: { etichetta: "Arriva un'email importante", condizioni: ["mittente_contiene", "testo_contiene"] },
  appuntamento: { etichetta: "Segno un appuntamento", condizioni: ["testo_contiene"] },
  programma: { etichetta: "A un orario fisso", condizioni: ["fascia"] },
};

export const CONDIZIONI = {
  qualsiasi: { etichetta: "sempre", conValore: false },
  importo_sopra: { etichetta: "l'importo è sopra (€)", conValore: true, numerico: true },
  categoria: { etichetta: "la categoria è", conValore: true },
  testo_contiene: { etichetta: "il testo contiene", conValore: true },
  mittente_contiene: { etichetta: "il mittente contiene", conValore: true },
  progetto: { etichetta: "il progetto è", conValore: true },
  valore_sopra: { etichetta: "il valore è sopra", conValore: true, numerico: true },
  valore_sotto: { etichetta: "il valore è sotto", conValore: true, numerico: true },
  fascia: { etichetta: "nel momento", conValore: true, scelte: FASCE_PROGRAMMA },
};

export const AZIONI = {
  crea_task: { etichetta: "Crea un task per oggi" },
  nota: { etichetta: "Salva una nota in memoria" },
  avvisa_whatsapp: { etichetta: "Avvisami su WhatsApp e Notifiche" },
  chiedi_bot_mac: { etichetta: "Fai lavorare un bot sul Mac", conBot: true },
  crea_evento: { etichetta: "Segna un promemoria in calendario" },
};

export const RICETTE_AUTOMAZIONI = [
  {
    nome: "Piano settimana con Clover",
    quando: "programma",
    se: { tipo: "fascia", valore: "domenica_sera" },
    allora: { azione: "chiedi_bot_mac", bot: "Clover", testo: "Guarda calendario, task aperti e piano di studio della settimana che inizia e preparami il piano con i 3 giorni più pieni e i buchi liberi." },
  },
  {
    nome: "Avviso spesa grossa",
    quando: "spesa",
    se: { tipo: "importo_sopra", valore: 50 },
    allora: { azione: "avvisa_whatsapp", testo: "Spesa sopra 50€: {testo} ({importo})" },
  },
  {
    nome: "Email importanti Ateneo",
    quando: "email_ricevuta",
    se: { tipo: "testo_contiene", valore: "poli" },
    allora: { azione: "avvisa_whatsapp", testo: "Email Ateneo da {mittente}: {testo}" },
  },
  {
    nome: "Recupero se dormo poco",
    quando: "sonno",
    se: { tipo: "valore_sotto", valore: 6 },
    allora: { azione: "crea_task", testo: "Vai a letto presto stasera (stanotte {valore}h)" },
  },
];

export const MAX_REGOLE = 20;
export const MAX_AZIONI_PER_EVENTO = 5;

const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

function botCanonico(nome) {
  const n = String(nome || "").trim().toLowerCase();
  return BOT_AUTOMAZIONI.find((b) => b.toLowerCase() === n) || "Clover";
}

// Controlla e ripulisce UNA regola. Ritorna { ok, regola } oppure { ok: false, errore }.
export function validaRegola(r) {
  if (!r || typeof r !== "object") return { ok: false, errore: "regola vuota" };
  const nome = String(r.nome ?? "").trim().slice(0, 60);
  if (!nome) return { ok: false, errore: "dai un nome alla regola" };
  if (!EVENTI[r.quando]) return { ok: false, errore: "scegli quando deve scattare" };
  const tipo = r.se?.tipo || (r.quando === "programma" ? "fascia" : "qualsiasi");
  const cond = CONDIZIONI[tipo];
  if (!cond || (tipo !== "qualsiasi" && !EVENTI[r.quando].condizioni.includes(tipo))) return { ok: false, errore: "questa condizione non vale per questo evento" };
  let valore = r.se?.valore ?? null;
  if (cond.conValore) {
    if (valore === null || String(valore).trim() === "") return { ok: false, errore: "manca il valore della condizione" };
    if (cond.numerico) {
      valore = Number(String(valore).replace(",", "."));
      if (!Number.isFinite(valore) || valore < 0) return { ok: false, errore: "il valore deve essere un numero" };
    } else if (tipo === "fascia") {
      valore = String(valore).trim().toLowerCase();
      if (!FASCE_VALIDE.has(valore)) return { ok: false, errore: "scegli un momento valido (mattina, sera, domenica sera o lunedì mattina)" };
    } else {
      valore = String(valore).trim().slice(0, 60);
    }
  } else valore = null;
  const azione = r.allora?.azione;
  if (!AZIONI[azione]) return { ok: false, errore: "scegli cosa deve succedere" };
  const testo = String(r.allora?.testo ?? "").trim().slice(0, 260);
  if (!testo) return { ok: false, errore: "scrivi cosa deve fare la regola" };
  if (azione === "chiedi_bot_mac" && (EVENTI_PRIVATI_PER_BOT.has(r.quando) || eDatoPrivatoPerBotMac(testo))) {
    return { ok: false, errore: "per privacy soldi, salute ed email restano dentro Jarvis e non vanno ai bot del Mac" };
  }
  const allora = AZIONI[azione].conBot
    ? { azione, bot: botCanonico(r.allora?.bot), testo }
    : { azione, testo };
  return { ok: true, regola: { id: String(r.id || ""), nome, quando: r.quando, se: { tipo, valore }, allora, attiva: r.attiva !== false } };
}

// Controlla l'elenco intero (massimo 20 regole, id unici).
export function validaElenco(lista) {
  if (!Array.isArray(lista)) return { ok: false, errore: "elenco non valido" };
  if (lista.length > MAX_REGOLE) return { ok: false, errore: `al massimo ${MAX_REGOLE} regole` };
  const viste = new Set(); const out = [];
  for (const r of lista) {
    const v = validaRegola(r);
    if (!v.ok) return v;
    if (!v.regola.id || viste.has(v.regola.id)) return { ok: false, errore: "id delle regole non valido" };
    viste.add(v.regola.id); out.push(v.regola);
  }
  return { ok: true, lista: out };
}

// evento: { tipo, importo?, categoria?, testo?, mittente?, progetto?, valore?, fascia? }
export function corrisponde(regola, evento) {
  if (!regola || regola.attiva === false || regola.quando !== evento?.tipo) return false;
  const { tipo, valore } = regola.se || { tipo: "qualsiasi" };
  switch (tipo) {
    case "qualsiasi": return true;
    case "importo_sopra": return Number(evento.importo) > Number(valore);
    case "categoria": return norm(evento.categoria) === norm(valore) || norm(evento.categoria).includes(norm(valore));
    case "testo_contiene": return norm(evento.testo).includes(norm(valore));
    case "mittente_contiene": return norm(evento.mittente).includes(norm(valore));
    case "progetto": return norm(evento.progetto) === norm(valore);
    case "valore_sopra": return Number(evento.valore) > Number(valore);
    case "valore_sotto": return Number(evento.valore) < Number(valore);
    case "fascia": return String(evento.fascia || "").toLowerCase() === String(valore || "").toLowerCase();
    default: return false;
  }
}

const SEGNAPOSTO = {
  "{testo}": (e) => e.testo,
  "{mittente}": (e) => e.mittente,
  "{importo}": (e) => (e.importo != null ? `€ ${Number(e.importo).toLocaleString("it-IT", { maximumFractionDigits: 2 })}` : ""),
  "{categoria}": (e) => e.categoria,
  "{valore}": (e) => e.valore,
  "{progetto}": (e) => e.progetto,
};

export function riempi(testo, evento) {
  let out = String(testo);
  for (const [k, f] of Object.entries(SEGNAPOSTO)) out = out.split(k).join(f(evento) ?? "");
  return out.replace(/\s+/g, " ").trim().slice(0, 260);
}

// Le azioni che scattano per un evento (al massimo 5), nell'ordine delle regole.
export function azioniDa(regole = [], evento) {
  const out = [];
  for (const r of regole) {
    if (out.length >= MAX_AZIONI_PER_EVENTO) break;
    if (!corrisponde(r, evento)) continue;
    out.push({
      regolaId: r.id,
      nome: r.nome,
      azione: r.allora.azione,
      ...(r.allora.bot ? { bot: r.allora.bot } : {}),
      testo: riempi(r.allora.testo, evento),
    });
  }
  return out;
}
