"use client";

import { useEffect, useState } from "react";
import { useDueTocchi } from "@/lib/dueTocchi";
import { avvisaNonSalvato } from "@/lib/avviso";

// Più caselle di posta insieme (dic 2026): oltre alla Gmail principale, altre caselle Google (es. quella del Università).
// Riepilogo della posta, mail urgenti, biglietti e domande a Jarvis le leggono tutte (lib/caselle.js). Si aggiunge con il
// consenso di Google (scegliendo l'account), si scollega con due tocchi. Chi lo usa: components/ScreenSettings.js (Collegamenti).
export default function CardAltreCaselle({ attivo, esito }) {
  const [dati, setDati] = useState(null);
  const dueTocchi = useDueTocchi();

  useEffect(() => {
    if (!attivo) return;
    fetch("/api/caselle", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(setDati).catch(() => {});
  }, [attivo]);

  async function scollega(email) {
    if (!dueTocchi.chiedi(`casella-${email}`)) return;
    const prima = dati;
    setDati((d) => ({ ...d, altre: d.altre.filter((c) => c.email !== email) }));
    const r = await fetch("/api/caselle", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }).catch(() => null);
    if (!r?.ok) { setDati(prima); avvisaNonSalvato("lo scollegamento della casella"); }
  }

  return (
    <div className="card c6" id="card-altre-caselle">
      <div className="card-head"><h3 className="card-title">Altre caselle di posta</h3></div>
      <p className="settings-note-body" style={{ margin: "0 0 10px" }}>
        Jarvis legge insieme tutte le caselle collegate: riepilogo della posta, mail urgenti, biglietti e le domande che gli fai.
        {dati?.principale ? <> Principale: <b>{dati.principale}</b>.</> : " Collega prima la Gmail principale qui accanto."}
      </p>
      {esito === "aggiunta" && <span className="settings-error" style={{ color: "var(--accent)" }}>Casella aggiunta.</span>}
      {esito === "migrazione" && <span className="settings-error">Per aggiungere altre caselle manca un passo nel database: va lanciata la migrazione 070 (supabase/migration_070_altre_caselle.sql) nel SQL Editor di Supabase.</span>}
      {(dati?.altre || []).map((c) => (
        <div key={c.email} className="settings-note altre-caselle-riga">
          <span className="settings-note-label">{c.email}</span>
          <button type="button" className={`settings-backup-btn${dueTocchi.armato === `casella-${c.email}` ? " in-conferma" : ""}`} onClick={() => scollega(c.email)}>
            {dueTocchi.armato === `casella-${c.email}` ? "Tocca di nuovo per scollegare" : "Scollega"}
          </button>
        </div>
      ))}
      {dati?.principale && (
        <a className="settings-backup-btn" href="/api/auth/google/start?aggiungi=1" style={{ display: "inline-block", textDecoration: "none", textAlign: "center", marginTop: 8 }}>
          ＋ Aggiungi un&apos;altra casella Google
        </a>
      )}
      <p className="settings-note-body dim" style={{ margin: "10px 0 0", fontSize: "12.5px" }}>
        Per la mail del Università scegli l&apos;account @studenti.universita.it. Se Google risponde che l&apos;accesso è bloccato, l&apos;università non permette app esterne:
        in quel caso imposta l&apos;inoltro automatico dalla mail del Ateneo alla tua Gmail, e Jarvis la leggerà da lì.
      </p>
    </div>
  );
}
