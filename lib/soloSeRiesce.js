// Ricorda il risultato di un'operazione asincrona solo se è andata bene: un errore o un risultato vuoto si ritentano
// la volta dopo. Chi arriva mentre è in corso aspetta la stessa. Usata da lib/appleCalendar.js.
export function soloSeRiesce(fn) {
  let inCorso = null;
  return (...args) => {
    if (!inCorso) {
      inCorso = Promise.resolve()
        .then(() => fn(...args))
        .then(
          (valore) => { if (!valore) inCorso = null; return valore; },
          (errore) => { inCorso = null; throw errore; }
        );
    }
    return inCorso;
  };
}
