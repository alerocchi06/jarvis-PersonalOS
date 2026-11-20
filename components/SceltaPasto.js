"use client";

import { partiPasto } from "@/lib/dietaScelte";

// Le alternative di un pasto della dieta ("A oppure B"): un tocco sceglie quella mangiata davvero; se l'alternativa ne contiene altre
// (piccole scelte "o") compaiono dopo. scelte: { [chiave]: opzione }, onScegli(chiave, opzione). Senza alternative non disegna nulla.
function Gruppi({ parti, scelte, onScegli, prefisso }) {
  return parti.map((p, i) => {
    if (!p.opzioni) return null;
    const k = `${prefisso}${i}`;
    const j = scelte[k];
    return (
      <div key={k} className="scelta-blocco">
        <div className="scelta-gruppo" role="radiogroup" aria-label="Cosa mangi?">
          {p.opzioni.map((o, n) => (
            <button key={n} type="button" role="radio" aria-checked={j === n} className={`scelta-opz${j === n ? " on" : ""}`} onClick={() => onScegli(k, n)}>{p.etichette?.[n] || o}</button>
          ))}
        </div>
        {p.dentro && Number.isInteger(j) && <Gruppi parti={p.dentro[j]} scelte={scelte} onScegli={onScegli} prefisso={`${k}.${j}.`} />}
      </div>
    );
  });
}

export default function SceltaPasto({ testo, chiave = "", scelte = {}, onScegli }) {
  const parti = partiPasto(testo, chiave);
  if (!parti.some((p) => p.opzioni)) return null;
  return <div className="scelta-pasto"><Gruppi parti={parti} scelte={scelte} onScegli={onScegli} prefisso="" /></div>;
}
