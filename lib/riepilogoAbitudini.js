// Riepilogo abitudini di oggi (/abitudini) e prestiti aperti (/prestiti) a 0 token, 100% locale sul server.
// Modulo puro: zero rete, zero DB.

export function eRichiestaAbitudiniOggi(testo) {
  const s = String(testo || "").trim().toLowerCase().replace(/[?!.,]+$/g, "").trim();
  if (!s) return false;
  if (/^\/(abitudini|acqua)$/.test(s)) return true;
  return /^(?:abitudini\s+di\s+oggi|come\s+(?:sto|vado)\s+con\s+le\s+abitudini|quanta\s+acqua\s+ho\s+bevuto(?:\s+oggi)?|che\s+abitudini\s+mi\s+mancano)$/.test(s);
}

export function eRichiestaPrestiti(testo) {
  const s = String(testo || "").trim().toLowerCase().replace(/[?!.,]+$/g, "").trim();
  if (!s) return false;
  if (/^\/prestiti$/.test(s)) return true;
  return /^(?:chi\s+ha\s+le\s+mie\s+cose|cosa\s+ho\s+prestato|cosa\s+devo\s+restituire|i\s+miei\s+prestiti|prestiti\s+aperti)$/.test(s);
}

export function componiRiepilogoAbitudini({ habits = [], dailyLog = null } = {}) {
  const lista = Array.isArray(habits) ? habits.filter((h) => h && h.id) : [];
  if (!lista.length) return "🌱 Nessuna abitudine configurata.";

  const logHabits = dailyLog?.habits && typeof dailyLog.habits === "object" ? dailyLog.habits : {};
  let fatte = 0;
  const righe = [];

  for (const h of lista) {
    const val = logHabits[h.id];
    const nome = String(h.label || h.name || h.id).trim();
    if (h.type === "counter") {
      const n = Number(val) || 0;
      const goal = Math.max(1, Number(h.goal) || 1);
      const ok = n >= goal;
      if (ok) fatte++;
      righe.push(`${ok ? "✅" : "💧"} ${nome}: *${n}/${goal}*`);
    } else {
      const ok = Boolean(val);
      if (ok) fatte++;
      righe.push(`${ok ? "✅" : "⬜"} ${nome}`);
    }
  }

  const perc = Math.round((fatte / lista.length) * 100);
  return [
    `🌱 *Abitudini di oggi* (${fatte}/${lista.length} · ${perc}%)`,
    "",
    ...righe,
  ].join("\n");
}

export function formattaPrestiti(prestiti = []) {
  const lista = Array.isArray(prestiti) ? prestiti : [];
  if (!lista.length) return "📦 Nessun prestito aperto: nessuno ha tue cose e non devi restituire nulla.";
  const dati = lista.filter((p) => p.tipo === "dato");
  const ricevuti = lista.filter((p) => p.tipo !== "dato");
  const righe = ["📦 *Chi ha le mie cose*"];
  if (dati.length) {
    righe.push("", "➡️ *Hai prestato:*");
    for (const p of dati) righe.push(`• ${p.cosa} → *${p.chi}*`);
  }
  if (ricevuti.length) {
    righe.push("", "⬅️ *Da restituire:*");
    for (const p of ricevuti) righe.push(`• ${p.cosa} (di *${p.chi}*)`);
  }
  return righe.join("\n");
}
