// Riepilogo spese del mese a 0 token e 100% locale sul server (mai verso AI esterne).
// Modulo puro: zero rete, zero DB.
import { categoryOf } from "./expenseCategories.js";
import { getDateKey } from "./date.js";

export function eRichiestaSpeseMese(testo) {
  const s = String(testo || "").trim().toLowerCase().replace(/[?!.,]+$/g, "").trim();
  if (!s) return false;
  if (/^\/spese(?:\s+mese)?$/.test(s)) return true;
  return /^(?:quanto\s+ho\s+speso(?:\s+(?:questo\s+mese|nel\s+mese|finora))?|spese\s+(?:del\s+mese|di\s+questo\s+mese)|riepilogo\s+spese|budget\s+(?:del\s+mese|spese))$/.test(s);
}

function fmtEuro(n) {
  return `${Number(n || 0).toLocaleString("it-IT", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`;
}

export function calcolaRiepilogoSpeseMese(expenses = [], {
  oggiKey = getDateKey(new Date()),
  budgets = {},
  regole = [],
} = {}) {
  const mese = String(oggiKey || "").slice(0, 7); // YYYY-MM
  let totaleUscite = 0;
  let totaleEntrate = 0;
  let conteggioUscite = 0;
  const perCategoria = new Map();

  for (const e of Array.isArray(expenses) ? expenses : []) {
    if (!e || e.amount == null) continue;
    const dataKey = e.date || (e.createdAt ? getDateKey(new Date(e.createdAt)) : "");
    if (!dataKey.startsWith(mese)) continue;
    const imp = Math.abs(Number(e.amount));
    if (!Number.isFinite(imp) || imp <= 0) continue;

    if (e.kind === "entrata") {
      totaleEntrate += imp;
    } else {
      totaleUscite += imp;
      conteggioUscite++;
      const cat = String(e.category || "").trim() || categoryOf(e.description, regole);
      perCategoria.set(cat, (perCategoria.get(cat) || 0) + imp);
    }
  }

  const categorie = [...perCategoria.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([nome, importo]) => {
      const limite = Number(budgets?.[nome]);
      return {
        nome,
        importo: Math.round(importo * 100) / 100,
        perc: totaleUscite > 0 ? Math.round((importo / totaleUscite) * 100) : 0,
        budget: Number.isFinite(limite) && limite > 0 ? limite : null,
      };
    });

  return {
    mese,
    totaleUscite: Math.round(totaleUscite * 100) / 100,
    totaleEntrate: Math.round(totaleEntrate * 100) / 100,
    conteggioUscite,
    categorie,
  };
}

export function formattaRiepilogoSpese(r) {
  if (!r || r.conteggioUscite === 0) {
    return `💶 *Spese del mese (${r?.mese || "corrente"})*\nNessuna spesa registrata finora.${r?.totaleEntrate > 0 ? `\nEntrate: +${fmtEuro(r.totaleEntrate)}` : ""}`;
  }
  const righe = [
    `💶 *Spese del mese (${r.mese})*`,
    `Totale uscite: *${fmtEuro(r.totaleUscite)}* (${r.conteggioUscite} movimenti)`,
  ];
  if (r.totaleEntrate > 0) righe.push(`Entrate: *+${fmtEuro(r.totaleEntrate)}*`);
  if (r.categorie.length) {
    righe.push("", "Categorie principali:");
    // Conserva tutte le categorie con limite anche quando non sono fra le prime cinque.
    for (const c of r.categorie.filter((voce, i) => i < 5 || voce.budget)) {
      const statoBudget = c.budget
        ? ` · budget ${fmtEuro(c.budget)}${c.importo > c.budget ? " ⚠️" : ""}`
        : "";
      righe.push(`• ${c.nome}: ${fmtEuro(c.importo)} (${c.perc}%)${statoBudget}`);
    }
  }
  return righe.join("\n");
}
