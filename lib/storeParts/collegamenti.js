// Jarvis collegati fra loro.
// Staccato da lib/store.js (che lo ri-esporta): le rotte continuano a
// importare tutto da "@/lib/store".
import { client, USER_ID } from "@/lib/storeParts/db";

// Base per "Jarvis collegati fra loro" — non un legame alla volta ma
// quanti se ne vuole insieme (un fratello, un amico, ognuno con il suo
// Jarvis) — una riga per collegamento. Vive in una tabella a sé (non nel
// grande stato letto/scritto insieme): leggerla non deve tirarsi dietro
// tutto il resto, e le rotte che la scrivono (ping, le sincronizzazioni)
// sono chiamate da un ALTRO Jarvis, non dall'app stessa.
const mapLinkedInstance = (row) => ({
  id: row.id,
  peerName: row.peer_name,
  peerUrl: row.peer_url,
  incomingSecret: row.incoming_secret,
  outgoingSecret: row.outgoing_secret,
  status: row.status,
  createdAt: row.created_at,
});

export async function readLinks() {
  const supabase = client();
  const { data, error } = await supabase
    .from("linked_instances")
    .select("*")
    .eq("user_id", USER_ID)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`lettura fallita su linked_instances: ${error.message}`);
  return (data || []).map(mapLinkedInstance);
}

// Trova, fra tutti i collegamenti di questa istanza, quello il cui
// incoming_secret combacia con quello appena arrivato in una richiesta —
// ping e le sincronizzazioni partono tutte da qui: è il segreto stesso a
// dire quale dei tanti collegamenti è, non serve che il chiamante lo
// dichiari (e non fidarsi di quel che dichiara è il punto).
export async function findLinkBySecret(secret) {
  if (!secret) return null;
  const supabase = client();
  const { data, error } = await supabase
    .from("linked_instances")
    .select("*")
    .eq("user_id", USER_ID)
    .eq("incoming_secret", secret)
    .maybeSingle();
  if (error) throw new Error(`lettura fallita su linked_instances: ${error.message}`);
  return data ? mapLinkedInstance(data) : null;
}

// Una riga nuova — sempre additiva, mai al posto di un collegamento che
// già esiste. Usata sia per un invito appena generato (solo
// incomingSecret e stato "invito-generato") sia per un accept riuscito
// (tutti i campi già pieni, stato "collegato" da subito).
export async function createLink(patch) {
  const supabase = client();
  const id = crypto.randomUUID();
  const row = {
    id,
    user_id: USER_ID,
    peer_name: patch.peerName ?? null,
    peer_url: patch.peerUrl ?? null,
    incoming_secret: patch.incomingSecret ?? null,
    outgoing_secret: patch.outgoingSecret ?? null,
    status: patch.status || "invito-generato",
  };
  const { error } = await supabase.from("linked_instances").insert(row);
  if (error) throw new Error(`scrittura fallita su linked_instances: ${error.message}`);
  return mapLinkedInstance(row);
}

export async function updateLink(id, patch) {
  const supabase = client();
  const row = {};
  if ("peerName" in patch) row.peer_name = patch.peerName;
  if ("peerUrl" in patch) row.peer_url = patch.peerUrl;
  if ("incomingSecret" in patch) row.incoming_secret = patch.incomingSecret;
  if ("outgoingSecret" in patch) row.outgoing_secret = patch.outgoingSecret;
  if ("status" in patch) row.status = patch.status;
  const { data, error } = await supabase
    .from("linked_instances")
    .update(row)
    .eq("id", id)
    .eq("user_id", USER_ID)
    .select()
    .maybeSingle();
  if (error) throw new Error(`scrittura fallita su linked_instances: ${error.message}`);
  return data ? mapLinkedInstance(data) : null;
}

export async function deleteLink(id) {
  const supabase = client();
  const { error } = await supabase.from("linked_instances").delete().eq("id", id).eq("user_id", USER_ID);
  if (error) throw new Error(`cancellazione fallita su linked_instances: ${error.message}`);
}
