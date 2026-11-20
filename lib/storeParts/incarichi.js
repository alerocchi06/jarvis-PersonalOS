// Incarichi (watch / research / action).
// Staccato da lib/store.js (che lo ri-esporta): le rotte continuano a
// importare tutto da "@/lib/store".
import { client, USER_ID } from "@/lib/storeParts/db";

// ---------- incarichi (migration 036) ----------
// Vedi il commento della migrazione: tre "kind" (watch/research/action)
// in una tabella sola, invece di un sistema a parte per ogni tipo di
// richiesta. Le stesse letture/scritture mirate del resto di questo
// file — mai il giro read-modify-write completo per una singola voce.
const mapAssignment = (row) => ({
  id: row.id,
  kind: row.kind,
  title: row.title,
  params: row.params || {},
  status: row.status,
  result: row.result || null,
  createdAt: row.created_at,
  lastCheckedAt: row.last_checked_at,
  completedAt: row.completed_at,
});

export async function createAssignment({ kind, title, params = {}, status = "active" }) {
  const supabase = client();
  const row = { id: crypto.randomUUID(), user_id: USER_ID, kind, title, params, status };
  const { data, error } = await supabase.from("assignments").insert(row).select().single();
  if (error) throw new Error(`creazione fallita su assignments: ${error.message}`);
  return mapAssignment(data);
}

// `status`: una singola stringa, o un array di stringhe accettate — lo
// schermo Home vuole "active" da soli, la lista intera in Impostazioni
// li vuole quasi tutti insieme.
export async function readAssignments({ status } = {}) {
  const supabase = client();
  let query = supabase.from("assignments").select("*").eq("user_id", USER_ID).order("created_at", { ascending: false });
  if (Array.isArray(status)) query = query.in("status", status);
  else if (status) query = query.eq("status", status);
  const { data, error } = await query;
  if (error) throw new Error(`lettura fallita su assignments: ${error.message}`);
  return (data || []).map(mapAssignment);
}

export async function updateAssignment(id, patch) {
  const supabase = client();
  const row = {};
  if ("status" in patch) row.status = patch.status;
  if ("result" in patch) row.result = patch.result;
  if ("params" in patch) row.params = patch.params;
  if ("lastCheckedAt" in patch) row.last_checked_at = patch.lastCheckedAt;
  if ("completedAt" in patch) row.completed_at = patch.completedAt;
  const { data, error } = await supabase.from("assignments").update(row).eq("id", id).eq("user_id", USER_ID).select().single();
  if (error) throw new Error(`aggiornamento fallito su assignments: ${error.message}`);
  return mapAssignment(data);
}

export async function deleteAssignment(id) {
  const supabase = client();
  const { error } = await supabase.from("assignments").delete().eq("id", id).eq("user_id", USER_ID);
  if (error) throw new Error(`cancellazione fallita su assignments: ${error.message}`);
}
