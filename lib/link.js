import { readLinks } from "@/lib/store";

// Cerca fra TUTTI i collegamenti attivi quelli la cui persona coincide
// con il nome del peer — può essere più di uno (stesso nome configurato
// per errore su due collegamenti diversi), o nessuno (persona non è
// nessuno dei Jarvis collegati). Un tentativo per ciascuno, non una
// garanzia: se un Jarvis collegato non risponde (offline, URL cambiato),
// gli altri e la scrittura locale non ne risentono comunque.
async function matchingLinkedPeers(persona) {
  if (!persona) return [];
  const links = await readLinks();
  const needle = persona.trim().toLowerCase();
  return links.filter((l) => l.status === "collegato" && l.peerUrl && l.outgoingSecret && l.peerName && l.peerName.trim().toLowerCase() === needle);
}

// Sostituisce il nome della persona nel titolo con quello di chi scrive
// — "Appuntamento con Anna" scritto da l'utente diventa
// "Appuntamento con l'utente" visto da Anna, non lo stesso testo
// ripetuto identico. Se il nome non compare alla lettera nel titolo (il
// modello lo ha riformulato), il titolo resta quello originale — meglio
// che un testo scorretto.
function mirrorTitle(title, persona, senderName) {
  if (!senderName) return title;
  const escaped = persona.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return title.replace(new RegExp(escaped, "gi"), senderName);
}

// Toglie il nome della persona dal titolo di un task mirrorato, invece di
// sostituirlo come per gli appuntamenti — un task non è simmetrico: "prendere
// pane da Anna" scritto da l'utente non deve diventare "prendere pane da
// l'utente" per Anna (il nome sarebbe anche giusto, ma il senso resta
// capovolto), diventa solo "prendere pane" — a dire da chi arriva ci pensa
// già la nota (vedi task-sync). Se il nome non compare alla lettera nel
// titolo, il titolo resta quello originale.
function stripPersonaFromTitle(title, persona) {
  if (!persona) return title;
  const escaped = persona.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const withoutConnector = title.replace(new RegExp(`\\s*\\b(da|per|con|di|a)\\s+${escaped}\\b`, "gi"), "");
  const stripped = withoutConnector !== title
    ? withoutConnector.trim()
    : title.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "").replace(/\s{2,}/g, " ").trim();
  return stripped || title;
}

async function pushToPeer(peer, path, body) {
  try {
    const res = await fetch(`${peer.peerUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Link-Secret": peer.outgoingSecret },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    // Un 401 (segreto scaduto, collegamento rotto — successo già una volta
    // in questa sessione) non fa fallire fetch: non lanciare non vuol dire
    // che sia andato a buon fine. Senza questo controllo non ne restava
    // traccia da nessuna parte quando è successo. Non rilanciare comunque
    // — solo un log, mai un errore che risalga fino alla cattura.
    if (!res.ok) {
      console.error(`sync verso ${peer.peerName || "collegato"} (${path}) rifiutato: ${res.status}`);
    }
  } catch (error) {
    // Rete irraggiungibile o oltre i 5s di timeout — non deve mai far
    // fallire né rallentare la scrittura locale che ha innescato questo,
    // ma un log aiuta a distinguere "irraggiungibile" da "andato a buon
    // fine" la prossima volta che qualcosa smette di sincronizzarsi.
    console.error(`sync verso ${peer.peerName || "collegato"} (${path}) fallito: ${error.message}`);
  }
}

// Se la persona di un movimento di debito è proprio un Jarvis collegato,
// rispecchia lo stesso movimento sulla sua istanza — segno invertito: un
// credito per me (mi deve) è un debito per lui (deve a me), e viceversa.
export async function syncDebtToPeer({ persona, delta, testo }) {
  const peers = await matchingLinkedPeers(persona);
  await Promise.all(peers.map((peer) => pushToPeer(peer, "/api/link/debt-sync", { delta: -delta, testo })));
}

// Se la persona di un appuntamento è proprio un Jarvis collegato,
// rispecchia lo stesso appuntamento (stessa data/ora) sulla sua istanza
// — con il titolo che nomina lui che nomina invece me: "Appuntamento con
// Anna" scritto da l'utente diventa "Appuntamento con l'utente"
// sull'istanza di Anna, non lo stesso testo ripetuto identico.
export async function syncAppointmentToPeer({ persona, title, start, end, senderName }) {
  const peers = await matchingLinkedPeers(persona);
  if (peers.length === 0) return;
  const mirroredTitle = mirrorTitle(title, persona, senderName);
  await Promise.all(
    peers.map((peer) => pushToPeer(peer, "/api/link/appointment-sync", { title: mirroredTitle, start, end }))
  );
}

// Stessa idea per task e obiettivi (stessa tabella, vedi lib/capture.js):
// se la persona è un Jarvis collegato, rispecchia lo stesso task sulla
// sua istanza, con la fascia (oggi/questa settimana/più avanti) invariata
// — resta rilevante per lui negli stessi tempi.
export async function syncTaskToPeer({ persona, title, fascia }) {
  const peers = await matchingLinkedPeers(persona);
  if (peers.length === 0) return;
  const cleanTitle = stripPersonaFromTitle(title, persona);
  await Promise.all(peers.map((peer) => pushToPeer(peer, "/api/link/task-sync", { title: cleanTitle, fascia })));
}
