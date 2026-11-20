// Le regole "se… allora…" che scrivi tu (nov 2026): "se registro una spesa sopra 100 €, crea un task per controllare il
// budget". Le regole agiscono DENTRO l'app (creano un task o salvano una nota): niente notifiche, niente messaggi,
// niente chiamate al modello. Pura: valida le regole e dice quali azioni scattano per un evento; chi le esegue è
// lib/automazioniEsegui.js.

export const EVENTI = {
  spesa: { etichetta: "Registro una spesa", condizioni: ["importo_sopra", "categoria", "testo_contiene"] },
  task_chiuso: { etichetta: "Chiudo un task", condizioni: ["testo_contiene", "progetto"] },
  abitudine_fatta: { etichetta: "Completo un'abitudine", condizioni: ["testo_contiene"] },
  peso: { etichetta: "Registro il peso", condizioni: ["valore_sopra", "valore_sotto"] },
  sonno: { etichetta: "Registro il sonno", condizioni: ["valore_sotto", "valore_sopra"] },
};

export const CONDIZIONI = {
  qualsiasi: { etichetta: "sempre", conValore: false },
  importo_sopra: { etichetta: "l'importo è sopra (€)", conValore: true, numerico: true },
  categoria: { etichetta: "la categoria è", conValore: true },
  testo_contiene: { etichetta: "il nome contiene", conValore: true },
  progetto: { etichetta: "il progetto è", conValore: true },
  valore_sopra: { etichetta: "il valore è sopra", conValore: true, numerico: true },
  valore_sotto: { etichetta: "il valore è sotto", conValore: true, numerico: true },
};

export const AZIONI = {
  crea_task: { etichetta: "Crea un task per oggi" },
  nota: { etichetta: "Salva una nota in memoria" },
};

export const MAX_REGOLE = 20;
export const MAX_AZIONI_PER_EVENTO = 5;

const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

// Controlla e ripulisce UNA regola. Ritorna { ok, regola } oppure { ok: false, errore }.
export function validaRegola(r) {
  if (!r || typeof r !== "object") return { ok: false, errore: "regola vuota" };
  const nome = String(r.nome ?? "").trim().slice(0, 60);
  if (!nome) return { ok: false, errore: "dai un nome alla regola" };
  if (!EVENTI[r.quando]) return { ok: false, errore: "scegli quando deve scattare" };
  const tipo = r.se?.tipo || "qualsiasi";
  const cond = CONDIZIONI[tipo];
  if (!cond || (tipo !== "qualsiasi" && !EVENTI[r.quando].condizioni.includes(tipo))) return { ok: false, errore: "questa condizione non vale per questo evento" };
  let valore = r.se?.valore ?? null;
  if (cond.conValore) {
    if (valore === null || String(valore).trim() === "") return { ok: false, errore: "manca il valore della condizione" };
    if (cond.numerico) { valore = Number(String(valore).replace(",", ".")); if (!Number.isFinite(valore) || valore < 0) return { ok: false, errore: "il valore deve essere un numero" }; }
    else valore = String(valore).trim().slice(0, 60);
  } else valore = null;
  const azione = r.allora?.azione;
  if (!AZIONI[azione]) return { ok: false, errore: "scegli cosa deve succedere" };
  const testo = String(r.allora?.testo ?? "").trim().slice(0, 200);
  if (!testo) return { ok: false, errore: "scrivi il testo del task o della nota" };
  return { ok: true, regola: { id: String(r.id || ""), nome, quando: r.quando, se: { tipo, valore }, allora: { azione, testo }, attiva: r.attiva !== false } };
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

// evento: { tipo, importo?, categoria?, testo?, progetto?, valore? } — vero se la regola scatta per questo evento.
export function corrisponde(regola, evento) {
  if (!regola || regola.attiva === false || regola.quando !== evento?.tipo) return false;
  const { tipo, valore } = regola.se || { tipo: "qualsiasi" };
  switch (tipo) {
    case "qualsiasi": return true;
    case "importo_sopra": return Number(evento.importo) > Number(valore);
    case "categoria": return norm(evento.categoria) === norm(valore) || norm(evento.categoria).includes(norm(valore));
    case "testo_contiene": return norm(evento.testo).includes(norm(valore));
    case "progetto": return norm(evento.progetto) === norm(valore);
    case "valore_sopra": return Number(evento.valore) > Number(valore);
    case "valore_sotto": return Number(evento.valore) < Number(valore);
    default: return false;
  }
}

const SEGNAPOSTO = { "{testo}": (e) => e.testo, "{importo}": (e) => (e.importo != null ? `€ ${Number(e.importo).toLocaleString("it-IT", { maximumFractionDigits: 2 })}` : ""), "{categoria}": (e) => e.categoria, "{valore}": (e) => e.valore, "{progetto}": (e) => e.progetto };
export function riempi(testo, evento) {
  let out = String(testo);
  for (const [k, f] of Object.entries(SEGNAPOSTO)) out = out.split(k).join(f(evento) ?? "");
  return out.replace(/\s+/g, " ").trim().slice(0, 200);
}

// Le azioni che scattano per un evento (al massimo 5), nell'ordine delle regole.
export function azioniDa(regole = [], evento) {
  const out = [];
  for (const r of regole) {
    if (out.length >= MAX_AZIONI_PER_EVENTO) break;
    if (!corrisponde(r, evento)) continue;
    out.push({ regolaId: r.id, nome: r.nome, azione: r.allora.azione, testo: riempi(r.allora.testo, evento) });
  }
  return out;
}
