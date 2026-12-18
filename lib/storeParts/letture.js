// Due guardie per le letture dal database. Senza dipendenze, per poterle provare (tests/lettureSicure.test.mjs).

// Supabase restituisce al massimo 1000 righe per domanda, anche chiedendone 100.000: chi vuole TUTTO deve leggere
// a pagine, altrimenti il resto sparisce in silenzio (nel backup voleva dire perderlo al ripristino).
// `creaQuery` costruisce una domanda nuova (ordinata) a ogni pagina.
// `maxPagine`: tetto di sicurezza contro cicli infiniti (di default 200 pagine = 200.000 righe).
export async function leggiTutto(creaQuery, passo = 1000, maxPagine = 200) {
  if (!Number.isInteger(passo) || passo <= 0) {
    return { data: null, error: new Error("leggiTutto: passo non valido") };
  }
  const data = [];
  for (let paginaIdx = 0; paginaIdx < maxPagine; paginaIdx++) {
    const da = paginaIdx * passo;
    const pagina = await creaQuery().range(da, da + passo - 1);
    if (pagina.error) return { data: null, error: pagina.error };
    const righe = pagina.data || [];
    data.push(...righe);
    if (righe.length < passo) return { data, error: null };
  }
  return { data: null, error: new Error(`leggiTutto: limite massimo di ${maxPagine} pagine superato`) };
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
