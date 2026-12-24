"use client";

import { useRef, useState } from "react";
import { nuovaCarta } from "@/lib/fsrs";
import { getTodayKey } from "@/lib/date";
import { spezza } from "@/lib/appunti";
import { salva as salvaAppunti } from "@/lib/appuntiStore";
import { validaFileAudioLezione, costruisciCarteDaLezione } from "@/lib/lezioneAudio";

// Pipeline "Audio lezione -> Riassunto + Flashcard" (Università):
// carica una registrazione (es. Memo Vocali iPhone .m4a / .mp3 / .wav) oppure incolla
// una trascrizione -> trascrive gratis con Whisper, estrae riassunto + concetti chiave +
// flashcard e permette di salvarle con 1 tocco nel Ripasso FSRS e negli Appunti locali.
export default function CardLezioneAudio({ university, persist, subjects = [] }) {
  const materie = [
    ...new Set([
      ...subjects,
      ...(university?.exams || []).map((e) => e.subject),
      ...((university?.studyPlan?.materie || []).map((m) => m.nome)),
    ].filter(Boolean)),
  ];
  const [materia, setMateria] = useState(materie[0] || "Generale");
  const [modoTesto, setModoTesto] = useState(false);
  const [testoIncollato, setTestoIncollato] = useState("");
  const [stato, setStato] = useState({ fase: "pronto", messaggio: "" });
  const [esito, setEsito] = useState(null);
  const [salvato, setSalvato] = useState(false);
  const fileRef = useRef(null);

  async function elaboraFile(ev) {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    const check = validaFileAudioLezione(file);
    if (!check.ok) {
      setStato({ fase: "errore", messaggio: check.error });
      return;
    }
    setEsito(null);
    setSalvato(false);
    setStato({ fase: "carico", messaggio: `Trascrivo e riassumo «${file.name}»…` });
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("materia", materia || materie[0] || "Generale");
      const res = await fetch("/api/universita/lezione-audio", { method: "POST", body: form });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "elaborazione non riuscita");
      setEsito(d);
      setStato({ fase: "pronto", messaggio: "" });
    } catch (err) {
      setStato({ fase: "errore", messaggio: err.message || "Non sono riuscito a elaborare l'audio." });
    }
  }

  async function elaboraTesto(ev) {
    ev.preventDefault();
    if (!testoIncollato.trim()) return;
    setEsito(null);
    setSalvato(false);
    setStato({ fase: "carico", messaggio: "Genero riassunto e flashcard dalla trascrizione…" });
    try {
      const res = await fetch("/api/universita/lezione-audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          materia: materia || materie[0] || "Generale",
          trascrizione: testoIncollato.trim(),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "elaborazione non riuscita");
      setEsito(d);
      setTestoIncollato("");
      setModoTesto(false);
      setStato({ fase: "pronto", messaggio: "" });
    } catch (err) {
      setStato({ fase: "errore", messaggio: err.message || "Non sono riuscito a riassumere il testo." });
    }
  }

  async function salvaNelRipasso() {
    if (!esito || salvato) return;
    const mat = esito.materia || materia || materie[0] || "Generale";
    const carte = costruisciCarteDaLezione({
      materia: mat,
      titolo: esito.titolo,
      flashcard: esito.flashcard,
      oggi: getTodayKey(),
      nuovaCartaFn: nuovaCarta,
      makeId: () => crypto.randomUUID(),
    });
    if (carte.length && typeof persist === "function") {
      persist((u) => ({ ...u, ripasso: [...(u.ripasso || []), ...carte].slice(0, 300) }));
    }
    // Salva anche la trascrizione negli appunti locali così puoi farci domande dopo
    if (esito.trascrizione) {
      try {
        const testoCompleto = `${esito.titolo}\n\n${esito.riassunto}\n\n${esito.trascrizione}`;
        const chunks = spezza([{ pagina: 1, testo: testoCompleto }]);
        await salvaAppunti({
          id: crypto.randomUUID(),
          materia: mat,
          nome: `Lezione · ${esito.titolo}`.slice(0, 80),
          pagine: 1,
          chunks,
          aggiunto: Date.now(),
        });
      } catch {}
    }
    setSalvato(true);
  }

  return (
    <div className="card c12 appunti" id="card-lezione-audio">
      <div className="card-head">
        <h3 className="card-title">🎙️ Audio lezione → Riassunto &amp; Flashcard</h3>
      </div>
      <p className="dim" style={{ fontSize: "12.5px", margin: "4px 0 8px" }}>
        Carica una registrazione di lezione (Memo Vocali iPhone .m4a, .mp3, .wav) oppure incolla una trascrizione: Jarvis la trascrive gratis, estrae i concetti chiave e prepara subito le flashcard per il Ripasso.
      </p>

      <div className="ps-row" style={{ flexWrap: "wrap", gap: 8 }}>
        <label>
          materia{" "}
          <select value={materia} onChange={(e) => setMateria(e.target.value)}>
            {(materie.length ? materie : ["Generale"]).map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="uni-add-btn"
          disabled={stato.fase === "carico"}
          onClick={() => fileRef.current?.click()}
        >
          {stato.fase === "carico" ? "Elaboro…" : "+ carica audio (.m4a / .mp3)"}
        </button>
        <button
          type="button"
          className="refresh-btn"
          disabled={stato.fase === "carico"}
          onClick={() => setModoTesto((v) => !v)}
        >
          {modoTesto ? "Chiudi testo" : "Incolla trascrizione"}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*,.m4a,.mp3,.wav,.ogg,.webm"
          style={{ display: "none" }}
          onChange={elaboraFile}
        />
      </div>

      {modoTesto && (
        <form onSubmit={elaboraTesto} style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
          <textarea
            rows={4}
            value={testoIncollato}
            onChange={(e) => setTestoIncollato(e.target.value)}
            placeholder="Incolla qui la trascrizione della lezione…"
            aria-label="Trascrizione della lezione"
            style={{
              width: "100%", borderRadius: 10, border: "1px solid var(--border)",
              background: "var(--bg-sunken)", color: "var(--text)", padding: 10,
              fontFamily: "inherit", fontSize: 13.5, lineHeight: 1.45,
            }}
          />
          <button type="submit" className="uni-add-btn" disabled={stato.fase === "carico" || testoIncollato.trim().length < 40}>
            Genera riassunto e flashcard
          </button>
        </form>
      )}

      {stato.messaggio && (
        <p style={{ margin: "10px 0 0", fontSize: 13, color: stato.fase === "errore" ? "#f87171" : "var(--text-dim)" }}>
          {stato.messaggio}
        </p>
      )}

      {esito && (
        <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: "var(--bg-sunken)", border: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <b>{esito.titolo}</b>
            <button
              type="button"
              className="uni-add-btn"
              onClick={salvaNelRipasso}
              disabled={salvato}
            >
              {salvato ? "✓ Salvate nel Ripasso e Appunti" : `Salva ${esito.flashcard?.length || 0} flashcard nel Ripasso`}
            </button>
          </div>
          {esito.riassunto && <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>{esito.riassunto}</p>}
          {esito.puntiChiave?.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.5, color: "var(--text-dim)" }}>
              {esito.puntiChiave.map((p, i) => <li key={i}>{p}</li>)}
            </ul>
          )}
          {esito.flashcard?.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="dim" style={{ fontSize: 12, fontWeight: 600 }}>Flashcard pronte ({esito.flashcard.length}):</span>
              {esito.flashcard.map((c, i) => (
                <div key={i} style={{ padding: "8px 10px", borderRadius: 8, background: "var(--bg-card)", border: "1px solid var(--border)", fontSize: 13 }}>
                  <div><b>D:</b> {c.domanda}</div>
                  <div className="dim" style={{ marginTop: 3 }}><b>R:</b> {c.risposta}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
