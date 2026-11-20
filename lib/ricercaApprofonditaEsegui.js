// Fa avanzare una ricerca approfondita di UN passo (lib/ricercaApprofondita.js): cerca la prossima domanda sul web oppure,
// quando i passi sono finiti, scrive il rapporto. Lo chiama la rotta /api/ricerche/[id]/avanza, richiamata dalla pagina e, a pagina chiusa,
// da /api/cron/ricerche (il database di Supabase la sveglia ogni minuto: il piano Hobby di Vercel permette lavori programmati solo una volta
// al giorno).
// Un solo passo per richiesta: dura al massimo qualche decina di secondi; un segno "in corso" evita passi doppi.
import { readAssignments, updateAssignment } from "@/lib/store";
import { notifica } from "@/lib/notifica";
import { prossimoPasso, conPasso } from "@/lib/ricercaApprofondita";
import { eseguiPasso, scriviRapporto } from "@/lib/ricercaApprofonditaAI";

const OCCUPATA_PER_MS = 90_000;

export const ricercheAttive = async () => (await readAssignments({ status: ["active"] })).filter((a) => a.kind === "research" && a.params?.approfondita);

export async function avanzaRicerca(id) {
  const a = (await ricercheAttive()).find((x) => x.id === id);
  if (!a) return { errore: "ricerca non trovata o già finita" };
  let r = a.params.approfondita;
  if (r.inCorso && Date.now() - Date.parse(r.inCorso) < OCCUPATA_PER_MS) return { ricerca: r, occupata: true };

  await updateAssignment(id, { params: { ...a.params, approfondita: { ...r, inCorso: new Date().toISOString() } } });
  try {
    const passo = prossimoPasso(r);
    if (passo) {
      const risultato = await eseguiPasso(r.obiettivo, passo.domanda).catch((e) => { console.error("ricerca approfondita: passo fallito:", e.message); return null; });
      r = { ...conPasso(r, passo.id, risultato), inCorso: null };
      await updateAssignment(id, { params: { ...a.params, approfondita: r }, lastCheckedAt: new Date().toISOString() });
      return { ricerca: r, stato: "active" };
    }
    const rapporto = await scriviRapporto(r.obiettivo, r.passi).catch((e) => { console.error("ricerca approfondita: rapporto fallito:", e.message); return null; });
    r = { ...r, inCorso: null, rapporto: rapporto || { sintesi: "Non sono riuscito a scrivere il rapporto: guarda i risultati dei singoli passi.", consigli: [] } };
    await updateAssignment(id, { params: { ...a.params, approfondita: r }, status: "done", completedAt: new Date().toISOString(), result: r.rapporto.sintesi || null });
    // Prima una ricerca a pagina chiusa finiva in silenzio: ora salva il rapporto nella pagina Notifiche e avvisa con una riga.
    const consigli = (r.rapporto.consigli || []).map((c) => (typeof c === "string" ? c : c?.titolo || c?.testo || "")).filter(Boolean).map((c) => `• ${c}`);
    await notifica({ tipo: "ricerca", titolo: r.obiettivo, testo: [r.rapporto.sintesi, ...consigli].filter(Boolean).join("\n"), breve: r.obiettivo }).catch(() => {});
    return { ricerca: r, stato: "done" };
  } catch (errore) {
    await updateAssignment(id, { params: { ...a.params, approfondita: { ...r, inCorso: null } } }).catch(() => {});
    throw errore;
  }
}
