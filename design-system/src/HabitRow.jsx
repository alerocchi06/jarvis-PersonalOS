import React from "react";

/** Riga di un'abitudine: bordo verde quando fatta, contatore opzionale («3/8»), pallini degli ultimi giorni. */
export function HabitRow({ name, done = false, counter, history = [], onClick }) {
  return (
    <div className={`jv-habit-row${done ? " done" : ""}`} onClick={onClick}>
      <span className="jv-habit-name">{name}</span>
      {counter && <span className="jv-habit-counter">{counter}</span>}
      {history.length > 0 && (
        <span className="jv-hdots" aria-hidden="true">
          {history.map((d, i) => <span key={i} className={`jv-hdot${d ? " on" : ""}`} />)}
        </span>
      )}
    </div>
  );
}
