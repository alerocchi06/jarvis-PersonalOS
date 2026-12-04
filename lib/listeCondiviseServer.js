// Liste condivise, la parte che tocca il database e i Jarvis collegati (la parte pura sta in lib/listeCondivise.js).
// Le MIE liste: profile.university.listeCondivise, scritte con updateState spargendo lo stato letto (regola di casa).
// Quelle dei Jarvis collegati: chieste a loro con POST /api/link/liste-sync e il segreto del collegamento (lib/link.js).
import { client, USER_ID } from "@/lib/storeParts/db";
import { updateState, readLinks } from "@/lib/store";
import { applica, pulisci } from "@/lib/listeCondivise";
import { getTodayKey } from "@/lib/date";

export async function leggiListe() {
  const { data, error } = await client().from("profile").select("liste:university->listeCondivise").eq("user_id", USER_ID).maybeSingle();
  if (error) throw new Error(`lettura fallita su profile: ${error.message}`);
  return pulisci(data?.liste);
}

/** Applica un'operazione alle MIE liste. `chi`: il nome del Jarvis collegato che la chiede, o null se sono io. */
export async function applicaOp(op, chi = null) {
  let dopo = null;
  await updateState((state) => {
    const u = state.profile?.university || {};
    dopo = applica(u.listeCondivise, op, { chi, adesso: getTodayKey() });
    return { ...state, profile: { ...state.profile, university: { ...u, listeCondivise: dopo } } };
  });
  return dopo;
}

const collegati = async () => (await readLinks()).filter((l) => l.status === "collegato" && l.peerUrl && l.outgoingSecret);

async function chiediA(peer, op) {
  const r = await fetch(`${peer.peerUrl}/api/link/liste-sync`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Link-Secret": peer.outgoingSecret },
    body: JSON.stringify({ op }),
    signal: AbortSignal.timeout(6000),
  });
  if (!r.ok) throw new Error(`${peer.peerName || "collegato"}: ${r.status}`);
  return pulisci((await r.json()).liste);
}

/** Le liste di ogni Jarvis collegato: [{ peerId, nome, liste, errore }]. Uno che non risponde non ferma gli altri. */
export async function listeDeiCollegati() {
  const peers = await collegati();
  return Promise.all(peers.map(async (p) => {
    try { return { peerId: p.id, nome: p.peerName || "Jarvis collegato", liste: await chiediA(p, { tipo: "leggi" }) }; }
    catch (e) { return { peerId: p.id, nome: p.peerName || "Jarvis collegato", liste: [], errore: "non raggiungibile" }; }
  }));
}

/** Un'operazione su una lista di un Jarvis collegato: la fa lui, qui torna la sua lista aggiornata. */
export async function opSuCollegato(peerId, op) {
  const peer = (await collegati()).find((p) => p.id === peerId);
  if (!peer) throw new Error("collegamento non trovato");
  return chiediA(peer, op);
}
