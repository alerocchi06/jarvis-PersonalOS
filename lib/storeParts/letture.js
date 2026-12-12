// Due guardie per le letture dal database. Senza dipendenze, per poterle provare (tests/lettureSicure.test.mjs).

// Supabase restituisce al massimo 1000 righe per domanda, anche chiedendone 100.000: chi vuole TUTTO deve leggere
// a pagine, altrimenti il resto sparisce in silenzio (nel backup voleva dire perderlo al ripristino).
// `creaQuery` costruisce una domanda nuova (ordinata) a ogni pagina.
export async function leggiTutto(creaQuery, passo = 1000) {
  const data = [];
  for (let da = 0; ; da += passo) {
    const pagina = await creaQuery().range(da, da + passo - 1);
    if (pagina.error) return { data: null, error: pagina.error };
    data.push(...(pagina.data || []));
    if ((pagina.data || []).length < passo) return { data, error: null };
  }
}

// Tabella o colonna di una migrazione non ancora lanciata su quel database.
const SCHEMA_ASSENTE = /^(42P01|42703|PGRST204|PGRST205)$/;

// Le righe di una risposta, oppure un errore. Un errore di rete NON è "nessuna riga": updateState riscriveva il log di
// oggi partendo dal vuoto, cancellando i pasti già registrati. Solo lo schema mancante resta una lista vuota.
export function esigi(risposta, tabella) {
  const { data, error } = risposta;
  if (!error) return data || [];
  if (SCHEMA_ASSENTE.test(error.code || "")) {
    console.error(`${tabella}: manca una migrazione (${error.message})`);
    return [];
  }
  throw new Error(`lettura fallita su ${tabella}: ${error.message}`);
}
