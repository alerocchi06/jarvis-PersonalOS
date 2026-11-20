import { Honcho } from "@honcho-ai/sdk";
import { readHonchoSpendUsd, addHonchoSpendUsd, HONCHO_LIFETIME_USD_CAP } from "@/lib/store";

// Memoria a lungo termine (Honcho), solo server — legge HONCHO_API_KEY da
// sola (vedi node_modules/@honcho-ai/sdk). Un solo workspace/sessione per
// tutta l'app: non serve isolare per giorno o per destinazione, Honcho
// costruisce da solo la rappresentazione dell'utente nel tempo.
const USER_PEER_ID = "user";
const ASSISTANT_PEER_ID = "jarvis";
const SESSION_ID = "capture-stream";

let honchoClient;
function client() {
  if (!honchoClient) honchoClient = new Honcho({ workspaceId: "jarvis" });
  return honchoClient;
}

// peer() e session() sono "prendi o crea" — chiamarli ad ogni cattura (una
// ogni pochi secondi, alcune al giorno) rifaceva da zero lo stesso giro di
// rete ogni volta: 4-5 chiamate a Honcho per ogni singola cattura, quando
// ne serve una sola vera (addMessages). Su un'istanza calda del server
// (la normalità, tra un deploy e l'altro) questa cache dura finché
// l'istanza resta viva — un raffreddamento la svuota, si ricostruisce da
// sola al giro dopo, nessun danno.
let cached = null;
async function getPeersAndSession(honcho) {
  if (cached) return cached;
  const user = await honcho.peer(USER_PEER_ID);
  const assistant = await honcho.peer(ASSISTANT_PEER_ID);
  const session = await honcho.session(SESSION_ID);
  await session.addPeers([user, assistant]);
  cached = { user, assistant, session };
  return cached;
}

// 2$ ogni milione di token (~4 caratteri/token), minimo 0.001$ a chiamata —
// prezzo pubblicato da Honcho per l'ingestione. Solo una stima: usata per
// non superare mai il tetto deciso con l'utente, non per fatturare nessuno.
function estimateCostUsd(text) {
  const tokens = text.length / 4;
  return Math.max(0.001, (tokens / 1_000_000) * 2);
}

// Scrittura silenziosa e mai bloccante — chiamata da app/api/capture/route.js
// dentro after(), a risposta già inviata: un intoppo qui non deve mai
// rallentare né far fallire la cattura vera. Salta da sola, senza avvisare,
// se il credito a vita (20$, mai rinnovato) è già esaurito.
export async function rememberCapture(userText, summary) {
  try {
    const spent = await readHonchoSpendUsd();
    const cost = estimateCostUsd(userText) + (summary ? estimateCostUsd(summary) : 0);
    if (spent + cost > HONCHO_LIFETIME_USD_CAP) return;

    const { user, assistant, session } = await getPeersAndSession(client());
    const messages = [user.message(userText)];
    if (summary) messages.push(assistant.message(summary));
    await session.addMessages(messages);

    await addHonchoSpendUsd(cost);
  } catch (error) {
    console.error("scrittura memoria (Honcho) fallita:", error);
  }
}
