"use client";

import { IconDatabase, IconSparkles } from "./icons";
import { APP } from "@/lib/app";

// La sezione «Dati» delle Impostazioni. Solo la parte che si vede: stato e azioni restano in components/ScreenSettings.js
// e arrivano qui come props (spostata il 4 dic 2026, step "spezzare le Impostazioni": il file era di 1.530 righe).
export default function SettingsDati({ BACKUP_KEY, apiCosts, cancelRestore, cat, confirmRestore, copieAuto, dbSize, handleRestoreFilePicked, lastBackup, restoreError, restorePreview, restoreResult, restoreStep, searching, setLastBackup, setShowApiCosts, setTipsOpen, showApiCosts, tipsOpen, voiceMemoryUsage }) {
  return (
    <div className="settings-cat" hidden={!searching && cat !== "dati"}>
      <div className="grid">
        <div className="card c6" id="card-settings-tips">
          <div className="card-head">
            <h3 className="card-title"><IconSparkles className="settings-title-icon" aria-hidden="true" />Trucchi</h3>
            <button type="button" className="refresh-btn" onClick={() => setTipsOpen((v) => !v)}>
              {tipsOpen ? "chiudi" : "apri"}
            </button>
          </div>
          {/* Chiusa di default: è un promemoria, non qualcosa da rileggere
              ogni volta che si aprono le impostazioni. */}
          {tipsOpen && <div className="settings-tips">
            <div><b>Nella barra di cattura</b> — «Ho speso 12 euro di pizza», «Pesato 82,4», «A pranzo ho mangiato…», «Appuntamento giovedì alle 18 dal dentista», «Devo dare 20 euro a Marco», «Compra latte, uova» (dritto in lista), e le domande con il punto interrogativo («Quanto ho speso questo mese?»).</div>
            <div><b>Sul telefono</b> — tira giù dalla cima per aggiornare; usa la barra in basso (Oggi, Corpo, Soldi, Task, Altro); tocca il cerchietto ✓ per chiudere un task; 💧 nel saluto per un bicchiere in più.</div>
            <div><b>Da tastiera</b> — ⌘K cerca, ⌘N nuova cattura, ⌘1–4 Oggi, Corpo, Soldi e Task, ⌘, queste impostazioni.</div>
            <div><b>Su Telegram</b> — /oggi, /umore, /peso 82,4, /settimana, /spesa (e «/spesa latte, uova» per aggiungere).</div>
            <div><b>Nelle note dei task</b> — le righe che iniziano con «- » diventano caselle da spuntare.</div>
          </div>}
        </div>

        <div className="card c6" id="card-settings-backup">
          <div className="card-head"><h3 className="card-title"><IconDatabase className="settings-title-icon" aria-hidden="true" />Dati</h3></div>
          <div className="settings-note-list">
            <div className="settings-note">
              <span className="settings-note-label">Backup manuale</span>
              <span className="settings-note-body">Scarica una copia completa di tutti i tuoi dati in un file, per tranquillità.</span>
            </div>
          </div>
          <a
            href="/api/backup"
            className="settings-backup-btn"
            onClick={() => {
              const when = new Date().toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
              setLastBackup(when);
              try { localStorage.setItem(BACKUP_KEY, when); } catch {}
            }}
          >
            ⬇ Scarica backup
          </a>
          {/* Quando è stato scaricato l'ultimo backup: segnato qui sul
              telefono al tocco (localStorage), non sul server — serve solo
              a ricordarsene, non è un dato da sincronizzare. */}
          {lastBackup && <span className="settings-note-body">Ultimo scaricato: {lastBackup}</span>}

          <div className="settings-note-list backup-auto">
            <div className="settings-note">
              <span className="settings-note-label">Copia automatica</span>
              <span className="settings-note-body">
                Ogni domenica notte {APP.nome} salva da solo una copia di tutto, al sicuro e privata; tiene le ultime 8 settimane.
                {copieAuto && copieAuto.length > 0 && <> Ultima: {new Date(`${copieAuto[0].nome.slice(0, 10)}T12:00:00`).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}{copieAuto[0].kb ? ` (${(copieAuto[0].kb / 1024).toLocaleString("it-IT", { maximumFractionDigits: 1 })} MB)` : ""}.</>}
                {copieAuto && copieAuto.length === 0 && " La prima arriva domenica notte."}
              </span>
            </div>
          </div>
          {copieAuto && copieAuto.length > 0 && (
            <a href={`/api/backup/automatici?scarica=${encodeURIComponent(copieAuto[0].nome)}`} className="settings-backup-btn">⬇ Scarica l'ultima copia automatica</a>
          )}

          {dbSize?.mb != null && (
            <div className="settings-note" style={{ marginTop: "10px" }}>
              <span className="settings-note-label">
                Spazio Supabase — {dbSize.mb} / {dbSize.limitMb} MB
              </span>
              <span className="settings-note-body" style={dbSize.mb / dbSize.limitMb > 0.8 ? { color: "var(--orange)" } : undefined}>
                {dbSize.mb / dbSize.limitMb > 0.8
                  ? "Ti stai avvicinando al limite del piano gratuito."
                  : "Ampio margine sul piano gratuito."}
              </span>
            </div>
          )}

          {voiceMemoryUsage && (
            <div className="settings-note" style={{ marginTop: "10px" }}>
              <span className="settings-note-label">
                Voce (ElevenLabs) — {voiceMemoryUsage.voiceCharacters} / {voiceMemoryUsage.voiceCap} caratteri questo mese
              </span>
              <span
                className="settings-note-body"
                style={voiceMemoryUsage.voiceCharacters / voiceMemoryUsage.voiceCap > 0.8 ? { color: "var(--orange)" } : undefined}
              >
                {voiceMemoryUsage.voiceCharacters / voiceMemoryUsage.voiceCap > 0.8
                  ? "Vicino al tetto mensile — oltre, la voce passa in automatico a quella di sistema."
                  : "Sotto il tetto del piano gratuito, si azzera a inizio mese."}
              </span>
              <span className="settings-note-label" style={{ marginTop: "8px", display: "block" }}>
                Memoria (Honcho) — ${voiceMemoryUsage.honchoUsd.toFixed(3)} / ${voiceMemoryUsage.honchoCap} spesi in totale
              </span>
              <span
                className="settings-note-body"
                style={voiceMemoryUsage.honchoUsd / voiceMemoryUsage.honchoCap > 0.8 ? { color: "var(--orange)" } : undefined}
              >
                {voiceMemoryUsage.honchoUsd / voiceMemoryUsage.honchoCap > 0.8
                  ? `Vicino al tetto a vita — oltre, ${APP.nome} smette di imparare cose nuove.`
                  : "Credito a vita, mai rinnovato — a questo ritmo dura anni."}
              </span>
            </div>
          )}

          {apiCosts && apiCosts.calls.length > 0 && (
            <div className="settings-note" style={{ marginTop: "10px" }}>
              <span
                className="sport-round-toggle"
                role="button"
                tabIndex={0}
                aria-expanded={showApiCosts}
                onClick={() => setShowApiCosts((s) => !s)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShowApiCosts((s) => !s); } }}
              >
                {showApiCosts ? "▾" : "▸"} Chiamate al modello con ricerca web — ${apiCosts.totalUsd.toFixed(3)} stimati (ultime {apiCosts.calls.length})
              </span>
              {showApiCosts && (
                <div className="sport-round-list" style={{ marginTop: "8px" }}>
                  {apiCosts.calls.map((c, i) => (
                    <div className="sport-round-row" key={i}>
                      <span className="sport-round-date">
                        {new Date(c.createdAt).toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </span>
                      <span className="sport-round-teams">
                        {c.kind} — {c.webSearches} ricerch{c.webSearches === 1 ? "a" : "e"}, ${c.costUsd.toFixed(4)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="settings-restore">
            <label className="settings-backup-btn settings-restore-pick">
              ⬆ Ripristina da un file
              <input type="file" accept="application/json,.json" onChange={handleRestoreFilePicked} hidden disabled={restoreStep === "restoring"} />
            </label>

            {restoreStep === "pending" && restorePreview && (
              <div className="settings-restore-confirm" role="alertdialog">
                <p className="settings-restore-warning">
                  ⚠️ Questo <b>sostituisce tutti i dati attuali</b> con quelli del file — non li aggiunge, li cancella e li rimette com'erano nel backup. Non si può annullare.
                </p>
                <ul className="settings-restore-counts">
                  {Object.entries(restorePreview.counts).map(([label, n]) => (
                    <li key={label}><span>{label}</span><span>{n}</span></li>
                  ))}
                </ul>
                <div className="settings-restore-actions">
                  <button type="button" className="settings-backup-btn" onClick={cancelRestore}>Annulla</button>
                  <button type="button" className="settings-restore-confirm-btn" onClick={confirmRestore}>Sì, sostituisci tutto</button>
                </div>
              </div>
            )}
            {restoreStep === "restoring" && <span className="settings-note-body">Ripristino in corso…</span>}
            {restoreStep === "done" && (
              <span className="settings-note-body settings-restore-done">
                ✓ Ripristinato — {Object.entries(restoreResult || {}).filter(([, n]) => n > 0).map(([t, n]) => `${n} ${t}`).join(", ") || "backup vuoto"}.
              </span>
            )}
            {restoreStep === "error" && (
              <div className="settings-restore-confirm">
                <span className="settings-note-body" style={{ color: "var(--red)" }}>{restoreError}</span>
                <button type="button" className="settings-backup-btn" onClick={cancelRestore}>Chiudi</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
