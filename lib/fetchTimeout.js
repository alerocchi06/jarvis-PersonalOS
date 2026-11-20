// fetch con un tempo massimo: un servizio esterno che non risponde non deve
// tenere appesa per sempre una rotta (o un cron) — dopo `ms` la chiamata
// fallisce con un errore normale, che chi chiama già gestisce come ogni
// altro errore di rete. Se chi chiama passa già un suo `signal`, vince il suo.
export function fetchT(input, init = {}, ms = 15000) {
  return fetch(input, init.signal ? init : { ...init, signal: AbortSignal.timeout(ms) });
}
