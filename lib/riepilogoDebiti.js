// Riepilogo debiti e crediti a 0 token e 100% locale sul server (mai verso AI esterne).
// Modulo puro: zero rete, zero DB.

export function eRichiestaDebiti(testo) {
  const s = String(testo || "").trim().toLowerCase().replace(/[?!.,]+$/g, "").trim();
  if (!s) return false;
  if (/^\/(debiti|crediti)$/.test(s)) return true;
  return /^(?:chi\s+mi\s+deve\s+soldi|a\s+chi\s+devo\s+soldi|debiti\s+e\s+crediti|saldo\s+debiti|i\s+miei\s+(?:debiti|crediti))$/.test(s);
}

function fmtEuro(n) {
  return `${Math.abs(Number(n || 0)).toLocaleString("it-IT", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`;
}

export function preparaRiepilogoDebiti(debts = []) {
  const tiDevono = [];
  const devi = [];
  let totCrediti = 0;
  let totDebiti = 0;

  for (const d of Array.isArray(debts) ? debts : []) {
    if (!d) continue;
    const nome = String(d.person || d.persona || d.name || "").trim();
    const saldo = Number(d.balance ?? d.saldo ?? d.amount ?? 0);
    if (!nome || !Number.isFinite(saldo) || Math.abs(saldo) < 0.01) continue;
    const arrotondato = Math.round(saldo * 100) / 100;
    if (arrotondato > 0) {
      tiDevono.push({ nome, importo: arrotondato });
      totCrediti += arrotondato;
    } else {
      devi.push({ nome, importo: Math.abs(arrotondato) });
      totDebiti += Math.abs(arrotondato);
    }
  }

  tiDevono.sort((a, b) => b.importo - a.importo);
  devi.sort((a, b) => b.importo - a.importo);

  return {
    tiDevono,
    devi,
    totCrediti: Math.round(totCrediti * 100) / 100,
    totDebiti: Math.round(totDebiti * 100) / 100,
    netto: Math.round((totCrediti - totDebiti) * 100) / 100,
  };
}

export function formattaRiepilogoDebiti(r) {
  if (!r || (!r.tiDevono.length && !r.devi.length)) {
    return "🤝 *Debiti e crediti:* sei in pari con tutti!";
  }
  const righe = ["🤝 *Debiti e crediti*"];
  if (r.tiDevono.length) {
    righe.push("", `🟢 *Ti devono* (${fmtEuro(r.totCrediti)}):`);
    for (const x of r.tiDevono.slice(0, 10)) righe.push(`• ${x.nome}: +${fmtEuro(x.importo)}`);
  }
  if (r.devi.length) {
    righe.push("", `🔴 *Devi dare* (${fmtEuro(r.totDebiti)}):`);
    for (const x of r.devi.slice(0, 10)) righe.push(`• ${x.nome}: -${fmtEuro(x.importo)}`);
  }
  const segno = r.netto >= 0 ? "+" : "-";
  righe.push("", `Bilancio netto: *${segno}${fmtEuro(r.netto)}*`);
  return righe.join("\n");
}
