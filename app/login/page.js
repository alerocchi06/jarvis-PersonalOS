"use client";

import { useState } from "react";
import { APP } from "@/lib/app";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  // Scossa breve a ogni errore, anche se il messaggio è lo stesso di prima.
  const [shaking, setShaking] = useState(false);

  // "Password dimenticata": tre passi — chiedi il codice (manda un
  // messaggio Telegram vero, quindi solo dietro un tocco esplicito, mai
  // da solo), poi il codice + la password nuova insieme. "idle" | "sent" |
  // "done" copre la vista, non serve altro stato per decidere cosa mostrare.
  const [forgotStep, setForgotStep] = useState(null); // null | "sending" | "sent" | "done"
  const [forgotError, setForgotError] = useState(null);
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetLoading, setResetLoading] = useState(false);

  async function handleForgotPassword() {
    setForgotStep("sending");
    setForgotError(null);
    try {
      const res = await fetch("/api/auth/forgot-password", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Non sono riuscito a mandare il codice.");
      setForgotStep("sent");
    } catch (err) {
      setError(err.message);
      setForgotError(err.message);
      setForgotStep(null);
    }
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    if (resetLoading) return;
    setResetLoading(true);
    setForgotError(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: resetCode, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Codice non valido.");
      window.location.href = "/";
    } catch (err) {
      setForgotError(err.message);
    } finally {
      setResetLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!password || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "password errata");
      }
      window.location.href = "/";
    } catch (err) {
      setError(err.message);
      setLoading(false);
      setShaking(true);
      setTimeout(() => setShaking(false), 450);
    }
  }

  const brand = (
    <>
      <div className="login-ring" aria-hidden="true">
        <span className="login-ring-outer" />
        <span className="login-ring-inner" />
      </div>
      <div className="login-brand">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
          <path d="M2 17l10 5 10-5" />
          <path d="M2 12l10 5 10-5" />
        </svg>
        {APP.nome}
      </div>
    </>
  );

  return (
    <div className="login-page">
      {/* Lo stesso bagliore ambrato della schermata d'apertura e dell'anello:
          chi entra vede subito la stessa luce che troverà dentro. */}
      <div className="login-glow" aria-hidden="true" />
      {forgotStep === null ? (
        <form className={`login-form${shaking ? " login-form-shake" : ""}`} onSubmit={handleSubmit}>
          {brand}
          <div className="login-hint">Bentornato. Solo tu, solo qui.</div>
          {/* name + autoComplete: senza, iPhone non propone la password dal
              portachiavi e ogni accesso va digitato a mano; enterKeyHint
              mette "Vai" sul tasto Invio della tastiera. */}
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            enterKeyHint="go"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
          />
          <button type="submit" disabled={loading || !password}>{loading ? "…" : "Entra"}</button>
          {error && <div className="login-error">{error}</div>}
          <button type="button" className="login-forgot-link" onClick={handleForgotPassword}>
            Password dimenticata?
          </button>
        </form>
      ) : (
        <form className="login-form" onSubmit={handleResetPassword}>
          {brand}
          {forgotStep === "sending" && <div className="login-hint">Mando il codice su Telegram…</div>}
          {forgotStep === "sent" && (
            <>
              <div className="login-hint">
                Ti ho mandato un codice su Telegram — inseriscilo qui insieme alla nuova password.
              </div>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Codice a 8 cifre"
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value)}
                autoFocus
              />
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Nuova password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <button type="submit" disabled={resetLoading || !resetCode || newPassword.length < 10}>
                {resetLoading ? "…" : "Imposta la nuova password"}
              </button>
            </>
          )}
          {forgotError && <div className="login-error">{forgotError}</div>}
          <button
            type="button"
            className="login-forgot-link"
            onClick={() => {
              setForgotStep(null);
              setForgotError(null);
              setResetCode("");
              setNewPassword("");
            }}
          >
            Torna al login
          </button>
        </form>
      )}
    </div>
  );
}
