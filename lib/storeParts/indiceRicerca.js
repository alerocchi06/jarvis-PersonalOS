// L'indice dei vettori per la ricerca per significato (migration_061). Una tabella sola, letture e scritture mirate.
import { client, USER_ID } from "@/lib/storeParts/db";
import { leggiTutto } from "@/lib/storeParts/letture";

const vettore = (v) => `[${v.join(",")}]`;   // pgvector accetta il vettore come testo "[0.1,0.2,…]"

export async function readIndiceHash() {
  const { data, error } = await leggiTutto(() => client().from("ricerca_indice").select("ref,hash").eq("user_id", USER_ID).order("ref"));
  if (error) throw new Error(`lettura fallita su ricerca_indice: ${error.message}`);
  return data || [];
}

export async function upsertIndice(righe) {
  if (!righe.length) return;
  const { error } = await client().from("ricerca_indice").upsert(
    righe.map((r) => ({ ref: r.ref, user_id: USER_ID, kind: r.kind, hash: r.hash, vec: vettore(r.vec), aggiornato: new Date().toISOString() })),
    { onConflict: "ref" }
  );
  if (error) throw new Error(`scrittura fallita su ricerca_indice: ${error.message}`);
}

export async function deleteIndice(refs) {
  if (!refs.length) return;
  const { error } = await client().from("ricerca_indice").delete().eq("user_id", USER_ID).in("ref", refs);
  if (error) throw new Error(`cancellazione fallita su ricerca_indice: ${error.message}`);
}

export async function cercaIndice(vec, k = 30) {
  const { data, error } = await client().rpc("cerca_indice", { qvec: vettore(vec), k, uid: USER_ID });
  if (error) throw new Error(`ricerca fallita su ricerca_indice: ${error.message}`);
  return data || [];
}
