"use client";

import { useState } from "react";
import { DESTINATION_LABELS } from "@/lib/captureTesti";

// Le proposte che la barra di cattura mostra dopo una cattura (biglietto da allegare, "forse andava altrove", prenotazione,
// voli, viaggio, catture multiple, bozza di mail) e la risposta a una domanda. Solo la PARTE CHE SI VEDE: stati e azioni restano in
// components/CaptureBar.js e arrivano qui come props (spostato il 4 dic 2026, step "spezzare la barra": il file era di 1.400 righe).
export default function CaptureProposte(p) {
  const { ticketPrompt, ticketFileRef, handleTicketFileChange, ticketStatus, handleTicketYes, handleTicketNo, movePrompt, moveStatus, handleMoveConfirm, handleMoveDismiss, bookingPrompt, bookingStatus, callState, setCallState, handleCallStart, callError, handleBookingConfirm, handleBookingDismiss, flightPrompt, handleFlightDismiss, tripPrompt, handleTripDismiss, multiCapturePrompt, multiCaptureStatus, handleMultiCaptureConfirm, handleMultiCaptureDismiss, emailDraft, setEmailDraft, handleSendEmail, sendingEmail, answer, setAnswer, answerAgent, answerCopied, setAnswerCopied } = p;
  const [inoltroStato, setInoltroStato] = useState("idle"); // idle | sending | whatsapp | telegram | err
  return (
    <>
        {ticketPrompt && (
          <div className="ticket-prompt">
            <input
              ref={ticketFileRef}
              type="file"
              accept="image/*,application/pdf"
              style={{ display: "none" }}
              onChange={handleTicketFileChange}
            />
            {ticketStatus === "idle" && (
              <>
                <span>Vuoi caricare i biglietti per «{ticketPrompt.eventTitle}»?</span>
                <button type="button" onClick={handleTicketYes}>Sì</button>
                <button type="button" className="ghost" onClick={handleTicketNo}>No</button>
              </>
            )}
            {ticketStatus === "uploading" && <span>Carico…</span>}
            {ticketStatus === "done" && <span>✅ Biglietto salvato — lo trovi nel riepilogo del giorno</span>}
            {ticketStatus === "error" && (
              <>
                <span>⚠️ Caricamento fallito</span>
                <button type="button" onClick={handleTicketYes}>Riprova</button>
                <button type="button" className="ghost" onClick={handleTicketNo}>Annulla</button>
              </>
            )}
          </div>
        )}
        {movePrompt && (
          <div className="move-prompt">
            {moveStatus === "idle" && (
              <>
                <span>
                  Non ero sicurissimo — l'ho messo in <b>{DESTINATION_LABELS[movePrompt.oldDestinazione]}</b>, ma potrebbe
                  essere <b>{DESTINATION_LABELS[movePrompt.newDestinazione]}</b>.
                </span>
                <button type="button" onClick={handleMoveConfirm}>Sposta</button>
                <button type="button" className="ghost" onClick={handleMoveDismiss}>Va bene così</button>
              </>
            )}
            {moveStatus === "moving" && <span>Sposto…</span>}
            {moveStatus === "done" && <span>✅ Spostato in {DESTINATION_LABELS[movePrompt.newDestinazione]}</span>}
            {moveStatus === "error" && (
              <>
                <span>⚠️ Spostamento fallito</span>
                <button type="button" onClick={handleMoveConfirm}>Riprova</button>
                <button type="button" className="ghost" onClick={handleMoveDismiss}>Annulla</button>
              </>
            )}
          </div>
        )}
        {bookingPrompt && (
          <div className="booking-prompt">
            {(bookingStatus === "idle" || bookingStatus === "saving") && callState === "idle" && (
              <>
                <span>Prenotare «{bookingPrompt.title}»?</span>
                {bookingPrompt.contact && (
                  <>
                    <a href={bookingPrompt.contact.waUrl} target="_blank" rel="noopener noreferrer" className="booking-link">
                      Scrivi su WhatsApp
                    </a>
                    <a href={bookingPrompt.contact.telUrl} className="booking-link">
                      Chiama
                    </a>
                    {bookingPrompt.contact.canCall && callState === "idle" && (
                      <button type="button" className="booking-link" onClick={() => setCallState("confirm")}>
                        Fai chiamare da me
                      </button>
                    )}
                  </>
                )}
                <a href={bookingPrompt.mapsUrl} target="_blank" rel="noopener noreferrer" className="booking-link">
                  Apri su Google Maps
                </a>
                <a href={bookingPrompt.openTableUrl} target="_blank" rel="noopener noreferrer" className="booking-link ghost">
                  Cerca su OpenTable
                </a>
                <button type="button" className="ghost" onClick={handleBookingConfirm} disabled={bookingStatus === "saving"}>
                  {bookingStatus === "saving" ? "…" : "Solo un promemoria"}
                </button>
                <button type="button" className="ghost" onClick={handleBookingDismiss} title="Chiudi" aria-label="Chiudi">✕</button>
              </>
            )}
            {bookingPrompt.contact?.canCall && callState !== "idle" && (
              <>
                {callState === "confirm" && (
                  <>
                    <span>
                      Chiamo {bookingPrompt.contact.name} per {bookingPrompt.contact.partySize}{" "}
                      {bookingPrompt.contact.partySize === 1 ? "persona" : "persone"}? Dirò che sono un assistente virtuale.
                    </span>
                    <button type="button" onClick={handleCallStart}>Sì, chiama</button>
                    <button type="button" className="ghost" onClick={() => setCallState("idle")}>No</button>
                  </>
                )}
                {callState === "calling" && <span>📞 Avvio la chiamata…</span>}
                {callState === "started" && <span>📞 Sto chiamando {bookingPrompt.contact.name} — ti scrivo l'esito con una notifica</span>}
                {(callState === "started" || callState === "error") && (
                  <button type="button" className="ghost" onClick={handleBookingDismiss} title="Chiudi" aria-label="Chiudi">✕</button>
                )}
                {callState === "error" && (
                  <>
                    <span>⚠️ {callError}</span>
                    <button type="button" onClick={handleCallStart}>Riprova</button>
                  </>
                )}
              </>
            )}
            {bookingStatus === "done" && <span>✅ Promemoria creato tra i task</span>}
            {bookingStatus === "error" && (
              <>
                <span>⚠️ Non ci sono riuscito</span>
                <button type="button" onClick={handleBookingConfirm}>Riprova</button>
                <button type="button" className="ghost" onClick={handleBookingDismiss}>Annulla</button>
              </>
            )}
          </div>
        )}
        {flightPrompt && (
          <div className="booking-prompt">
            <span>Cercare i voli?</span>
            <a href={flightPrompt.url} target="_blank" rel="noopener noreferrer" className="booking-link">
              Apri su Google Voli
            </a>
            <button type="button" className="ghost" onClick={handleFlightDismiss} title="Chiudi" aria-label="Chiudi">✕</button>
          </div>
        )}
        {tripPrompt && (
          <div className="booking-prompt">
            <span>Organizzare il viaggio a {tripPrompt.destinazione}?</span>
            <a href={tripPrompt.flightUrl} target="_blank" rel="noopener noreferrer" className="booking-link">
              ✈️ Voli
            </a>
            <a href={tripPrompt.hotelUrl} target="_blank" rel="noopener noreferrer" className="booking-link ghost">
              🏨 Hotel
            </a>
            <a href={tripPrompt.activitiesUrl} target="_blank" rel="noopener noreferrer" className="booking-link ghost">
              🗺️ Cose da fare
            </a>
            <button type="button" className="ghost" onClick={handleTripDismiss} title="Chiudi" aria-label="Chiudi">✕</button>
          </div>
        )}
        {multiCapturePrompt && (
          <div className="multi-capture-prompt">
            {multiCaptureStatus === "idle" ? (
              <>
                <span className="multi-capture-label">Ho sentito {multiCapturePrompt.fragments.length} cose distinte:</span>
                <ul className="multi-capture-list">
                  {multiCapturePrompt.fragments.map((f, i) => (
                    <li key={i}><b>{i + 1}.</b> {f}</li>
                  ))}
                </ul>
                <span className="dim" style={{ fontSize: 12 }}>Puoi anche dire o scrivere es. «Solo la seconda alle nove».</span>
                <div className="multi-capture-actions">
                  <button type="button" onClick={handleMultiCaptureConfirm}>Registrale separatamente</button>
                  <button type="button" className="ghost" onClick={handleMultiCaptureDismiss}>No, è una sola cosa</button>
                </div>
              </>
            ) : (
              <span>Registro…</span>
            )}
          </div>
        )}
        {emailDraft && (
          <div className="email-draft-panel">
            <button className="answer-close" onClick={() => setEmailDraft(null)} title="Chiudi">✕</button>
            <div className="email-draft-label">Bozza email — controllala prima di mandarla</div>
            <label className="email-draft-field">
              <span>A</span>
              <input
                type="email"
                value={emailDraft.destinatario}
                onChange={(e) => setEmailDraft((d) => ({ ...d, destinatario: e.target.value }))}
              />
            </label>
            <label className="email-draft-field">
              <span>Oggetto</span>
              <input
                type="text"
                value={emailDraft.oggetto}
                onChange={(e) => setEmailDraft((d) => ({ ...d, oggetto: e.target.value }))}
              />
            </label>
            <textarea
              className="email-draft-body"
              value={emailDraft.corpo}
              onChange={(e) => setEmailDraft((d) => ({ ...d, corpo: e.target.value }))}
              rows={6}
            />
            <div className="email-draft-actions">
              <button type="button" onClick={handleSendEmail} disabled={sendingEmail}>
                {sendingEmail ? "Mando…" : "Manda"}
              </button>
              <button type="button" className="ghost" onClick={() => setEmailDraft(null)} disabled={sendingEmail}>
                Annulla
              </button>
            </div>
          </div>
        )}
        {answer && (
          <div className="answer-panel">
            <button className="answer-close" onClick={() => setAnswer(null)} title="Chiudi">✕</button>
            {answerAgent && <div className="answer-agent">{answerAgent}</div>}
            <div className="answer-text">{answer}</div>
            {/* Copia o condividi la risposta: foglio del telefono dove c'è,
                altrimenti appunti. */}
            <div className="answer-actions">
              {p.salvaNota && <button type="button" onClick={p.salvaNota}>Salva in Obsidian</button>}
              <button
                type="button"
                disabled={inoltroStato === "sending"}
                onClick={async () => {
                  setInoltroStato("sending");
                  try {
                    const r = await fetch("/api/inoltra", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ testo: answer, titolo: answerAgent || "Risposta Jarvis" }),
                    });
                    const canale = r.ok ? (await r.json()).canali?.[0] : null;
                    setInoltroStato(canale === "whatsapp" || canale === "telegram" ? canale : "err");
                  } catch {
                    setInoltroStato("err");
                  }
                  setTimeout(() => setInoltroStato("idle"), 2000);
                }}
              >
                {inoltroStato === "sending" ? "Invio…" : inoltroStato === "whatsapp" ? "Inviata su WhatsApp ✓" : inoltroStato === "telegram" ? "Inviata su Telegram ✓" : inoltroStato === "err" ? "Invio non confermato" : "Invia in chat"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    if (navigator.share) await navigator.share({ text: answer });
                    else {
                      await navigator.clipboard.writeText(answer);
                      setAnswerCopied(true);
                      setTimeout(() => setAnswerCopied(false), 1500);
                    }
                  } catch {}
                }}
              >
                {answerCopied ? "Copiata ✓" : "↗ Copia"}
              </button>
            </div>
          </div>
        )}
    </>
  );
}
