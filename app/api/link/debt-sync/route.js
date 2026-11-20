import { NextResponse } from "next/server";
import { findLinkBySecret, applyDebtIncrement } from "@/lib/store";

// Riceve un movimento di debito rispecchiato da un Jarvis collegato (vedi
// lib/link.js, syncDebtToPeer) — chiamata da lui, non dall'app stessa, per
// questo è esclusa dal cancello globale (proxy.js) e si autentica da sola:
// il segreto in intestazione dice da solo quale, fra i tanti collegamenti
// possibili, ha chiamato.
export async function POST(request) {
  const headerSecret = request.headers.get("x-link-secret");
  const link = await findLinkBySecret(headerSecret);
  if (!link || link.status !== "collegato" || !link.peerName) {
    return NextResponse.json({ error: "non autorizzato" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const delta = Number(body?.delta);
  const testo = typeof body?.testo === "string" ? body.testo : null;
  if (!Number.isFinite(delta) || delta === 0) {
    return NextResponse.json({ error: "delta mancante o non valido" }, { status: 400 });
  }

  // La persona è sempre il peer collegato che ha chiamato, dal punto di
  // vista di questa istanza — non arriva dal chiamante, altrimenti
  // potrebbe far scrivere un movimento su una persona qualunque del mio
  // conto.
  const { saldoDopo } = await applyDebtIncrement({ persona: link.peerName, delta, testo, via: "collegamento" });
  return NextResponse.json({ ok: true, saldoDopo });
}
