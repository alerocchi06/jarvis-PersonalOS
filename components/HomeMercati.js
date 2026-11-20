"use client";

import { useCallback, useState } from "react";
import { cachedFetch } from "@/lib/fetchCache";
import { useAutoRefresh } from "@/lib/useAutoRefresh";

// I prezzi che contano, in Home (solo Profilo3: oro, argento, dollaro). Stessa lista della scheda Soldi → Mercati, letta ogni 5 minuti
// finché la Home è aperta (il piano gratuito dei prezzi ha un tetto giornaliero di chiamate).
const fmt = (n, cifre = 2) => new Intl.NumberFormat("it-IT", { minimumFractionDigits: cifre, maximumFractionDigits: cifre }).format(n);

export default function HomeMercati({ active, onChangeScreen }) {
  const [voci, setVoci] = useState(null);
  const carica = useCallback(async () => {
    const d = await cachedFetch("/api/markets", { ttlMs: 120000 }).catch(() => null);
    setVoci(d?.items ? d.items.filter((i) => i.ok && Number.isFinite(i.price)) : []);
  }, []);
  useAutoRefresh(carica, 300000, active);
  if (voci === null || !voci.length) return null;
  return (
    <section className="hm" aria-label="Mercati">
      <button type="button" className="hm-titolo" onClick={() => onChangeScreen?.("finanze")}>Mercati <span aria-hidden="true">›</span></button>
      <ul className="hm-lista">
        {voci.map((v) => {
          const su = (v.percentChange || 0) >= 0;
          return (
            <li key={v.symbol} className="hm-voce">
              <span className="hm-nome">{v.label || v.symbol}</span>
              <b className="hm-prezzo">{fmt(v.price, v.price < 10 ? 4 : 2)}</b>
              <span className={`hm-var ${su ? "su" : "giu"}`}>{su ? "▲" : "▼"} {fmt(Math.abs(v.percentChange || 0))}%</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
