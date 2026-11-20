// L'app aperta (o ripresa dallo sfondo) su una versione vecchia chiede,
// al primo tocco su una schermata non ancora caricata, un pezzo di codice
// che dopo un deploy non esiste più (404). app/error.js riconosce il caso
// da qui e ricarica la pagina; la bandierina evita di ricaricare
// all'infinito se la rete fosse davvero giù, e page.js la azzera a ogni
// apertura riuscita così il prossimo aggiornamento può ricaricare di
// nuovo.
export const STALE_BUILD_RELOAD_FLAG = "jarvis:reloaded-for-stale-build";

export function isStaleBuildError(error) {
  const text = `${error?.name || ""} ${error?.message || ""}`;
  return /ChunkLoadError|Failed to load chunk|Loading chunk|Loading CSS chunk/i.test(text);
}

export function clearStaleBuildReloadFlag() {
  try {
    sessionStorage.removeItem(STALE_BUILD_RELOAD_FLAG);
  } catch {
    // sessionStorage assente o bloccato: niente da azzerare.
  }
}
