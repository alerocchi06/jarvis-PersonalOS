import { readAssignments, updateAssignment } from "@/lib/store";
import { scaricaCanale } from "@/lib/canaleTelegram";
import { cercaOfferte, descriviOfferta } from "@/lib/offerte";
import { notifica } from "@/lib/notifica";

export const CANALE_OFFERTE = "offertedale";
export const MAX_ATTIVE = 5;

export const offerteAttive = async () => (await readAssignments({ status: ["active"] })).filter((a) => a.kind === "watch" && a.params?.tipo === "offerta");

// Controlla UNA richiesta sui post già scaricati. La ricerca RESTA APERTA finché l'utente non la annulla: ogni offerta nuova che combacia
// si aggiunge all'elenco della richiesta (le ultime 8) e, se `avvisa`, manda UNA notifica per quel giro. Si ricorda fin dove si è guardato,
// così al giro dopo si valutano solo i post nuovi. Restituisce le offerte nuove (anche vuoto).
export async function controllaRichiesta(a, post, { avvisa = true } = {}) {
  const nuove = cercaOfferte(post, { parole: a.params.parole, maxPrezzo: a.params.maxPrezzo ?? null }, { dopoId: a.params.ultimoId || 0 });
  const piuRecente = post.reduce((m, p) => Math.max(m, Number(p.id) || 0), a.params.ultimoId || 0);
  const adesso = new Date().toISOString();
  if (!nuove.length) {
    await updateAssignment(a.id, { params: { ...a.params, ultimoId: piuRecente }, lastCheckedAt: adesso });
    return [];
  }
  const dati = nuove.map((t) => ({ nome: t.voce.nome, prezzo: t.voce.prezzo, vecchio: t.voce.vecchio, link: t.post.link, telegram: t.post.telegram, miniatura: t.post.miniatura || null, data: t.post.data }));
  const vecchie = Array.isArray(a.params.trovate) ? a.params.trovate : [];
  await updateAssignment(a.id, { params: { ...a.params, ultimoId: piuRecente, trovate: [...dati, ...vecchie].slice(0, 8) }, lastCheckedAt: adesso });
  if (avvisa) {
    const migliore = nuove[0];
    await notifica({ tipo: "incarico", titolo: `Offerta trovata: ${a.title}`, testo: `${descriviOfferta(migliore)}${nuove.length > 1 ? `\n(+${nuove.length - 1} altre)` : ""}\n\n${dati[0].link}`, breve: `Trovata: ${descriviOfferta(migliore)}` }).catch((e) => console.error("offerta: avviso non partito:", e));
  }
  return dati;
}

// Il giro del controllo: scarica il canale una volta e controlla tutte le richieste ancora aperte.
export async function giroOfferte() {
  const attive = await offerteAttive();
  if (!attive.length) return { controllate: 0, trovate: 0 };
  // si legge indietro fino all'ultimo post già visto dalla richiesta rimasta più indietro (al massimo 12 pagine, circa 240 post):
  // con il controllo ogni 15 minuti basta una pagina, con quello di una volta al giorno servono tutte
  const piuIndietro = Math.min(...attive.map((a) => Number(a.params?.ultimoId) || 0));
  const post = await scaricaCanale(CANALE_OFFERTE, 12, piuIndietro);
  let trovate = 0;
  for (const a of attive) {
    try { if ((await controllaRichiesta(a, post)).length) trovate++; } catch (e) { console.error(`offerta "${a.title}": controllo fallito, riprovo al prossimo giro:`, e); }
  }
  return { controllate: attive.length, trovate };
}
