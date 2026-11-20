// "Fatta oggi?" per un'abitudine — un solo punto per tutti quelli che
// leggono i log giornalieri delle abitudini (la scheda stessa, Chiudi
// giornata, il Calendario, le statistiche a 14 giorni). Prima ognuno
// aveva la sua copia, scritta prima che esistesse il tipo "duration": un
// minuto solo di meditazione segnata bastava a farla contare come fatta
// ovunque tranne che nella scheda Abitudini stessa, che è stata
// aggiornata e le altre no.

// "counter" (tocchi che contano un numero) e "duration" (tocchi che
// aggiungono minuti) condividono la stessa logica di obiettivo — solo
// l'unità mostrata cambia.
export function isNumericHabit(type) {
  return type === "counter" || type === "duration";
}

export function isHabitDone(habit, value) {
  if (isNumericHabit(habit.type)) return (value || 0) >= habit.goal;
  return Boolean(value);
}
