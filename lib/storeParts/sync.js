// Le due scritture "per differenza" di updateState: toccano solo le righe
// davvero nuove, cambiate o sparite, mai l'intera tabella. Stanno in un file
// a parte, senza il client Supabase dentro, perché così si provano con un
// finto database (tests/sync.test.mjs) — è qui che si decide se due
// scritture quasi simultanee si pestano i piedi.
import { USER_ID } from "./user.js";

export async function insertOnlyNew(supabase, table, prevRows, nextRows, toRow) {
  const prevIds = new Set(prevRows.map((r) => r.id));
  const toInsert = nextRows.filter((r) => !prevIds.has(r.id)).map(toRow);
  if (toInsert.length === 0) return;
  const { error } = await supabase.from(table).insert(toInsert);
  if (error) throw new Error(`scrittura fallita su ${table}: ${error.message}`);
}

// Sostituisce sia il vecchio replaceAll (cancella tutta la tabella e la
// riscrive da capo — sotto due scritture quasi simultanee l'ultima a
// finire vinceva su TUTTA la tabella, cancellando anche righe toccate nel
// frattempo da un'altra chiamata che non c'entravano niente con quella
// scrittura) sia il vecchio syncRows (insert+delete soltanto, niente
// aggiornamenti). Qui si tocca solo quello che è davvero cambiato: un
// upsert per riga nuova o modificata (il confronto è per riferimento —
// gli handler delle rotte creano un oggetto nuovo solo per la riga che
// toccano, il resto dell'array resta lo stesso identico oggetto di
// prima), una delete solo per gli id spariti. Una riga che nessuno ha
// toccato in questa scrittura non viene nemmeno sfiorata.
export async function syncRows(supabase, table, prevRows, nextRows, toRow) {
  const prevById = new Map(prevRows.map((r) => [r.id, r]));
  const nextIds = new Set(nextRows.map((r) => r.id));
  const toDeleteIds = prevRows.filter((r) => !nextIds.has(r.id)).map((r) => r.id);
  const changedRows = nextRows.filter((r) => prevById.get(r.id) !== r);

  const jobs = [];
  if (changedRows.length > 0) {
    jobs.push(
      supabase
        .from(table)
        .upsert(changedRows.map(toRow))
        .then(({ error }) => {
          if (error) throw new Error(`scrittura fallita su ${table}: ${error.message}`);
        })
    );
  }
  if (toDeleteIds.length > 0) {
    jobs.push(
      supabase
        .from(table)
        .delete()
        .eq("user_id", USER_ID)
        .in("id", toDeleteIds)
        .then(({ error }) => {
          if (error) throw new Error(`cancellazione fallita su ${table}: ${error.message}`);
        })
    );
  }
  await Promise.all(jobs);
}
