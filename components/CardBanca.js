"use client";

import { useEffect, useState } from "react";
import { notifyCapture } from "@/lib/useAutoRefresh";
import { useDueTocchi } from "@/lib/dueTocchi";
import { avvisaNonSalvato } from "@/lib/avviso";

function fmt(n, currency = "EUR") {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency, maximumFractionDigits: 2 }).format(n);
}

function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

const FLAG_MESSAGES = {
  ok: "Conto collegato. Ho già letto saldo e spese degli ultimi 30 giorni.",
  annullato: "Collegamento annullato: nessun dato è stato letto.",
  errore: "Non sono riuscito a completare il collegamento. Riprova.",
};

export default function CardBanca({ active }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(null); // connect | sync | disconnect
  const [message, setMessage] = useState(null);
  const [showMoves, setShowMoves] = useState(false);

  async function load() {
    try {
      const res = await fetch("/api/bank/status", { cache: "no-store" });
      if (res.ok) setStatus(await res.json());
    } catch {
      // resta com'è: la scheda non deve mai rompere la pagina
    }
  }

  useEffect(() => {
    load();
    const params = new URLSearchParams(window.location.search);
    const flag = params.get("bank");
    if (flag) {
      setMessage(FLAG_MESSAGES[flag] || null);
      params.delete("bank");
      const q = params.toString();
      window.history.replaceState({}, "", window.location.pathname + (q ? `?${q}` : ""));
      if (flag === "ok") notifyCapture();
    }
  }, []);

  async function connect() {
    setBusy("connect");
    setMessage(null);
    try {
      const res = await fetch("/api/bank/start", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) throw new Error(json.error || "errore");
      window.location.href = json.url;
    } catch (e) {
      setMessage(`Non sono riuscito ad aprire la banca: ${e.message}`);
      setBusy(null);
    }
  }

  async function sync() {
    setBusy("sync");
    setMessage(null);
    try {
      const res = await fetch("/api/bank/sync", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.reason || json.error || "errore");
      const parts = [];
      if (json.newExpenses > 0) parts.push(`${json.newExpenses} nuove spese`);
      if (json.newIncome > 0) parts.push(`${json.newIncome} nuove entrate`);
      setMessage(parts.length > 0 ? `${parts.join(" e ")}.` : "Tutto aggiornato, nessun movimento nuovo.");
      await load();
      notifyCapture();
    } catch (e) {
      setMessage(`Non sono riuscito ad aggiornare: ${e.message}`);
    } finally {
      setBusy(null);
    }
  }

  const dueTocchi = useDueTocchi();   // conferma a due tocchi (lib/dueTocchi.js), al posto di window.confirm
  async function disconnect() {
    if (!dueTocchi.chiedi("banca")) return;
    setBusy("disconnect");
    try {
      const res = await fetch("/api/bank/status", { method: "DELETE" });
      if (!res.ok) throw new Error("disconnessione fallita");
      await load();
    } catch {
      avvisaNonSalvato("la disconnessione della banca");
    } finally {
      setBusy(null);
    }
  }

  if (!status) return null;
  const conn = status.connection;
  const expired = conn?.validUntil && new Date(conn.validUntil).getTime() < Date.now();

  return (
    <div className="card c12" id="card-banca">
      <div className="card-head">
        <h3 className="card-title">Conto {conn?.aspspName || "la banca"}</h3>
        {conn && (
          <button type="button" className="refresh-btn" onClick={sync} disabled={busy !== null || expired}>
            {busy === "sync" ? "aggiorno…" : "↻ Sincronizza ora"}
          </button>
        )}
      </div>

      {!status.configured && (
        <div className="bank-note">
          <p>Collega il tuo conto per vedere saldo e spese da soli, senza scriverli a mano.</p>
          <p className="dim">
            Serve una registrazione gratuita su Enable Banking (modalità personale). Quando l'avrai fatta, indirizzo di ritorno da inserire:{" "}
            <code>{status.redirectUrl}</code>
          </p>
        </div>
      )}

      {status.configured && !conn && (
        <>
          <p className="bank-note">Collega la banca: leggo saldo e movimenti (mai per fare pagamenti) e li metto in Soldi e nelle Spese.</p>
          <button type="button" className="refresh-btn bank-connect" onClick={connect} disabled={busy !== null}>
            {busy === "connect" ? "apro la banca…" : "Collega la banca"}
          </button>
        </>
      )}

      {conn && (
        <>
          {expired && <p className="bank-warn">Il consenso della banca è scaduto: ricollega il conto per continuare.</p>}
          {conn.accounts.length === 1 ? (
            <div className="bank-hero privacy-sensitive">
              <span>Saldo del conto</span>
              <b>{conn.accounts[0].balance != null ? fmt(conn.accounts[0].balance, conn.accounts[0].balanceCurrency) : "—"}</b>
            </div>
          ) : (
            <div className="bank-accounts privacy-sensitive">
              {conn.accounts.map((a, i) => (
                <div className="cat-row" key={`${a.name}-${i}`}>
                  <span className="cat-name"><span className="cat-dot" style={{ background: "var(--green)" }}></span>{a.name}</span>
                  <span className="cat-val">{a.balance != null ? fmt(a.balance, a.balanceCurrency) : "—"}</span>
                </div>
              ))}
            </div>
          )}
          <div className="bank-month bank-tiles privacy-sensitive">
            <div className="bank-tile"><span>Entrate di questo mese</span><b className="green">+ {fmt(status.month?.in || 0)}</b></div>
            <div className="bank-tile"><span>Uscite di questo mese</span><b className="red">− {fmt(status.month?.out || 0)}</b></div>
          </div>
          {status.recent?.length > 0 && (
            <>
              <h4 className="bank-movimenti-h">Ultimi movimenti</h4>
              {(
                <div className="bank-recent privacy-sensitive">
                  {(showMoves ? status.recent : status.recent.slice(0, 5)).map((t, i) => (
                    <div className="bank-tx" key={`${t.date}-${i}`}>
                      <span className="bank-tx-date">{new Date(t.date).toLocaleDateString("it-IT", { day: "2-digit", month: "short" })}</span>
                      <span className="bank-tx-name">{t.direction === "internal" ? "Giroconto tra i tuoi conti" : t.name}</span>
                      <span className={`bank-tx-amount ${t.direction === "in" ? "green" : t.direction === "internal" ? "dim" : "red"}`}>
                        {t.direction === "in" ? "+ " : t.direction === "internal" ? "↔ " : "− "}{fmt(t.amount, t.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {status.recent.length > 5 && (
                <button type="button" className="diet-toggle bank-moves-toggle" onClick={() => setShowMoves((v) => !v)} aria-expanded={showMoves}>
                  {showMoves ? "Mostra meno" : `Mostra tutti (${status.recent.length})`}
                </button>
              )}
            </>
          )}
          <p className="bank-meta">
            Ultimo aggiornamento: {fmtDate(conn.lastSyncAt)} · consenso valido fino al {conn.validUntil ? new Date(conn.validUntil).toLocaleDateString("it-IT") : "—"} · si aggiorna da solo ogni mattina
          </p>
          <div className="bank-actions">
            {expired && (
              <button type="button" className="refresh-btn" onClick={connect} disabled={busy !== null}>Ricollega</button>
            )}
            <button type="button" className={`bank-unlink${dueTocchi.armato === "banca" ? " in-conferma" : ""}`} onClick={disconnect} disabled={busy !== null}>{dueTocchi.armato === "banca" ? "Sicuro? Le spese già importate restano" : "Scollega il conto"}</button>
          </div>
        </>
      )}

      {message && <p className="bank-message" role="status">{message}</p>}
    </div>
  );
}
