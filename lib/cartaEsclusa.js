// La carta "Escluso dal totale" porta con sé il mese in corso e lo storico dei mesi chiusi (applyExcludedCardDelta in lib/store.js).
// L'editor a mano del patrimonio manda solo nome, valore e tipo: senza rimetterli qui, ogni salvataggio cancellava lo storico.
const nome = (c) => String(c?.name || "").trim().toLowerCase();

export function conservaStoricoCarta(nuove, vecchie, meseOra) {
  const prima = (vecchie || []).filter((c) => c.type === "escluso");
  const dopo = (nuove || []).filter((c) => c.type === "escluso");
  return (nuove || []).map((c) => {
    if (c.type !== "escluso") return c;
    // stesso nome; oppure una sola carta prima e una sola dopo (è stata rinominata)
    const v = prima.find((x) => nome(x) === nome(c)) || (prima.length === 1 && dopo.length === 1 ? prima[0] : null);
    if (!v || (!v.monthKey && !v.history)) return c;
    // valore cambiato a mano in un mese nuovo: quello di prima si archivia, il numero scritto è quello di adesso
    const cambioMese = v.monthKey && v.monthKey !== meseOra && Number(v.value) !== Number(c.value);
    if (cambioMese) return { ...c, monthKey: meseOra, history: [{ month: v.monthKey, value: v.value }, ...(v.history || [])].slice(0, 12) };
    return { ...c, monthKey: v.monthKey, history: v.history || [] };
  });
}
