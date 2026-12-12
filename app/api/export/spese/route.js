import { readExpensesSince } from "@/lib/store";
import { categoryOf } from "@/lib/expenseCategories";
import { getTodayKey, getDateKey, getTimezone } from "@/lib/date";
import { csvCell } from "@/lib/csv";

// Le spese di un mese in un foglio (CSV) per il commercialista o per
// ripassarle: una riga per spesa, separatore ";" e virgola decimale (così
// Excel e Numbers italiani lo aprono in colonne senza fare nulla), con il
// BOM all'inizio perché gli accenti non si rovinino. Solo lettura.
// ?mese=corrente | scorso | AAAA-MM (default: corrente).
function monthKey(param) {
  const thisMonth = getTodayKey().slice(0, 7);
  if (!param || param === "corrente") return thisMonth;
  if (param === "scorso") {
    const [y, m] = thisMonth.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 2, 1, 12));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  }
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(param) ? param : thisMonth;
}

const SOURCES = { banca: "Banca", cattura: "Cattura", scontrino: "Scontrino", manuale: "Manuale" };
const PAYMENTS = { carta: "Carta", contanti: "Contanti" };

const money = (n) => (n == null ? "" : n.toFixed(2).replace(".", ","));

export async function GET(request) {
  const month = monthKey(new URL(request.url).searchParams.get("mese"));
  // Un mese prima del primo del mese chiesto, per non perdere righe a
  // cavallo del cambio di fuso; poi si filtra per data locale.
  const from = new Date(`${month}-01T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 2);
  const all = await readExpensesSince(from.toISOString());

  const timeFmt = new Intl.DateTimeFormat("it-IT", { timeZone: getTimezone(), hour: "2-digit", minute: "2-digit" });
  const rows = all
    .filter((e) => getDateKey(new Date(e.createdAt)).slice(0, 7) === month)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  const header = ["Data", "Ora", "Descrizione", "Importo (€)", "Categoria", "Pagamento", "Origine"];
  const lines = rows.map((e) => {
    const key = getDateKey(new Date(e.createdAt));
    const [y, m, d] = key.split("-");
    return [
      `${d}/${m}/${y}`,
      timeFmt.format(new Date(e.createdAt)),
      e.kind === "entrata" ? `Entrata: ${e.description}` : e.description,
      money(e.amount),
      categoryOf(e.description).replace(/^[^\p{L}]+/u, ""),
      PAYMENTS[e.paymentMethod] || "",
      SOURCES[e.source] || e.source || "",
    ].map(csvCell).join(";");
  });
  const total = rows.filter((e) => e.kind !== "entrata").reduce((s, e) => s + (e.amount || 0), 0);
  lines.push(["", "", "TOTALE", money(total), "", "", ""].join(";"));

  const csv = "﻿" + [header.join(";"), ...lines].join("\r\n") + "\r\n";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="spese-${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
