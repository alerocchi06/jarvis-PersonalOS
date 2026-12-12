"use client";

import { useEffect, useState } from "react";
import { notifyCapture } from "@/lib/useAutoRefresh";

// Il lato in-app del sì/no a una prenotazione automatica (lib/autobooking.js)
// — prima viveva su Telegram (pulsanti inline sotto il messaggio), ora è
// qui: il tocco sulla notifica push porta a "/?booking=ID", letto una
// volta sola all'apertura (stessa convenzione di ?screen=/?capture=1 in
// app/page.js) e ripulito subito dall'URL. Montato sempre, qualunque
// schermata sia attiva — la card sta fissa in basso finché non si
// risponde o non la si chiude.
// Nessun fuso esplicito: a differenza del server (dove USER_TIMEZONE
// conta, vedi lib/date.js), qui gira nel browser dell'utente — il suo
// fuso locale è già quello giusto.
function fmtWhen(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("it-IT", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function PendingBookingBanner() {
  const [bookingId, setBookingId] = useState(null);
  const [booking, setBooking] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | resolving | error
  const [result, setResult] = useState(null); // { ok, status, reason, motivo } | null

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("booking");
    if (!id) return;
    setBookingId(id);
    window.history.replaceState({}, "", window.location.pathname);
  }, []);

  useEffect(() => {
    if (!bookingId) return;
    fetch(`/api/bookings/${bookingId}`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        setBooking(data);
        setStatus(data.status === "in-attesa" ? "ready" : "resolved-elsewhere");
      })
      .catch(() => setStatus("error"));
  }, [bookingId]);

  async function respond(action) {
    setStatus("resolving");
    // senza rete restava su "Prenotando…" per sempre
    const res = await fetch(`/api/bookings/${bookingId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({ ok: false })) : { ok: false };
    setResult(data);
    setStatus("done");
    if (data.ok) notifyCapture();
  }

  if (!bookingId || status === "loading") return null;

  return (
    <div className="pending-booking-banner">
      {status === "error" && (
        <>
          <span>Non sono riuscito a trovare questa prenotazione — forse è scaduto il link.</span>
          <button type="button" onClick={() => setBookingId(null)}>Chiudi</button>
        </>
      )}
      {status === "resolved-elsewhere" && (
        <>
          <span>
            Questa prenotazione è già stata {booking.status === "confermato" ? "confermata" : booking.status === "annullato" ? "annullata" : "gestita"}.
          </span>
          <button type="button" onClick={() => setBookingId(null)}>Chiudi</button>
        </>
      )}
      {status === "ready" && booking && (
        <>
          <span>
            🍽 Prenoto da <b>{booking.restaurantName || "questo locale"}</b>?
            <br />
            📅 {fmtWhen(booking.dateTime)} · 👥 {booking.partySize} person{booking.partySize === 1 ? "a" : "e"}
          </span>
          <div className="pending-booking-actions">
            <button type="button" onClick={() => respond("confirm")}>✅ Sì, prenota</button>
            <button type="button" className="ghost" onClick={() => respond("cancel")}>❌ No</button>
          </div>
        </>
      )}
      {status === "resolving" && <span>Prenotando…</span>}
      {status === "done" && result && (
        <>
          <span>
            {result.ok && result.status === "confermato" && `✅ Prenotata! ${result.restaurant?.name || ""}, ${result.partySize} person${result.partySize === 1 ? "a" : "e"}.`}
            {result.ok && result.status === "annullato" && "❌ Annullata."}
            {!result.ok && result.reason === "prenotazione-fallita" && `⚠️ Non ci sono riuscito (${result.motivo || "errore sconosciuto"}). Prova tu da Impostazioni → Prenotazione automatica.`}
            {!result.ok && result.reason === "scaduta" && "⏱ Scaduta — troppo tempo senza risposta."}
            {!result.ok && !["prenotazione-fallita", "scaduta"].includes(result.reason) && "Non sono riuscito a completare l'operazione."}
          </span>
          <button type="button" onClick={() => setBookingId(null)}>Chiudi</button>
        </>
      )}
    </div>
  );
}
