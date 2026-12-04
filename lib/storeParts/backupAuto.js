// Backup automatico della domenica (27 nov 2026): una copia completa dei dati (lib/backup.js) in un contenitore PRIVATO
// di Supabase Storage, una per settimana, le ultime 8. Niente tabelle nuove né migrazioni: il contenitore si crea da
// solo la prima volta. Staccato da lib/store.js (che lo ri-esporta).
import { client, USER_ID } from "@/lib/storeParts/db";

const BUCKET = "backup-automatici";
export const BACKUP_DA_TENERE = 8;

async function assicuraContenitore(supabase) {
  const { data } = await supabase.storage.getBucket(BUCKET);
  if (data) return;
  const { error } = await supabase.storage.createBucket(BUCKET, { public: false });
  // "already exists": creato nel frattempo da un altro giro, va bene lo stesso
  if (error && !/exist/i.test(error.message)) throw new Error(`contenitore dei backup non creato: ${error.message}`);
}

/** Salva la copia di oggi (nome "AAAA-MM-GG.json") e toglie le più vecchie oltre le ultime 8. */
export async function salvaBackupAutomatico(nome, testo) {
  const supabase = client();
  await assicuraContenitore(supabase);
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(`${USER_ID}/${nome}`, new Blob([testo], { type: "application/json" }), { upsert: true, contentType: "application/json" });
  if (error) throw new Error(`backup non salvato: ${error.message}`);
  const elenco = await elencaBackupAutomatici();
  const vecchi = elenco.slice(BACKUP_DA_TENERE).map((b) => `${USER_ID}/${b.nome}`);
  if (vecchi.length) await supabase.storage.from(BUCKET).remove(vecchi);
}

/** Le copie salvate, dalla più recente: [{ nome, creato, kb }]. Vuoto se il contenitore non c'è ancora. */
export async function elencaBackupAutomatici() {
  const supabase = client();
  const { data, error } = await supabase.storage.from(BUCKET).list(USER_ID, { limit: 100, sortBy: { column: "name", order: "desc" } });
  if (error) {
    if (/not found/i.test(error.message)) return [];
    throw new Error(`elenco dei backup non letto: ${error.message}`);
  }
  return (data || [])
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f.name))
    .sort((a, b) => b.name.localeCompare(a.name))
    .map((f) => ({ nome: f.name, creato: f.created_at || f.updated_at || null, kb: f.metadata?.size ? Math.round(f.metadata.size / 1024) : null }));
}

/** Un collegamento per scaricare una copia, valido un minuto (il contenitore è privato). */
export async function linkBackupAutomatico(nome) {
  if (!/^\d{4}-\d{2}-\d{2}\.json$/.test(nome)) throw new Error("nome non valido");
  const supabase = client();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(`${USER_ID}/${nome}`, 60, { download: `jarvis-backup-${nome}` });
  if (error) throw new Error(`collegamento non creato: ${error.message}`);
  return data.signedUrl;
}
