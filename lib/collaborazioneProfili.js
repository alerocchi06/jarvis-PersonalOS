// Mark XIX (Blocco I · I01–I04) — Collaborazione tra profili (Jarvis, Profilo2, Profilo3).
// Modulo puro: consenso separato per profilo, intersezione delle SOLE disponibilità libere
// (zero titoli privati, note o contatti nella risposta tecnica), revoca immediata e chiusura pulita.

/**
 * I01/I02 · Calcola l'intersezione delle sole fasce libere comuni tra profili con consenso valido.
 * Ogni fascia restituita contiene esclusivamente { inizio, fine } — mai titoli, note o motivi privati.
 */
export function intersecaDisponibilita({ profili = [], adessoMs = Date.now(), durataMinimaMs = 30 * 60 * 1000 } = {}) {
  const validi = [];
  const esclusi = [];

  for (const p of profili || []) {
    const id = String(p?.profiloId || "");
    const c = p?.consenso;
    if (!id || !c || c.attivo !== true || c.revocato === true) {
      esclusi.push({ profiloId: id || "sconosciuto", motivo: "consenso_mancante_o_revocato" });
      continue;
    }
    if (c.scadenzaMs != null && adessoMs > c.scadenzaMs) {
      esclusi.push({ profiloId: id, motivo: "consenso_scaduto" });
      continue;
    }
    // Estrae SOLO { inizio, fine } scartando qualsiasi campo privato (titolo, note, contatti)
    const fasce = (p.fasceLibere || [])
      .map((f) => ({ inizio: Date.parse(f.inizio), fine: Date.parse(f.fine) }))
      .filter((f) => Number.isFinite(f.inizio) && Number.isFinite(f.fine) && f.fine > f.inizio)
      .sort((a, b) => a.inizio - b.inizio);
    validi.push({ profiloId: id, fasce });
  }

  if (validi.length < 2) {
    return { ok: false, motivo: "consensi_insufficienti", fasceComuni: [], partecipanti: validi.map((v) => v.profiloId), esclusi };
  }

  let comuni = validi[0].fasce;
  for (let i = 1; i < validi.length; i++) {
    const prossimo = [];
    for (const a of comuni) {
      for (const b of validi[i].fasce) {
        const inizio = Math.max(a.inizio, b.inizio);
        const fine = Math.min(a.fine, b.fine);
        if (fine - inizio >= durataMinimaMs) {
          prossimo.push({ inizio, fine });
        }
      }
    }
    comuni = prossimo;
  }

  return {
    ok: comuni.length > 0,
    motivo: comuni.length > 0 ? null : "nessuna_fascia_comune",
    fasceComuni: comuni.map((f) => ({
      inizio: new Date(f.inizio).toISOString(),
      fine: new Date(f.fine).toISOString(),
    })),
    partecipanti: validi.map((v) => v.profiloId),
    esclusi,
  };
}

/**
 * I03/I04 · Spazio temporaneo di prova: revoca istantanea con ricalcolo e chiusura che svuota tutto.
 */
export function creaSpazioCollaborazione({ profiliIniziali = [] } = {}) {
  let stato = structuredClone(profiliIniziali);
  let chiuso = false;

  return {
    calcola(adessoMs = Date.now(), durataMinimaMs = 30 * 60 * 1000) {
      if (chiuso) return { ok: false, motivo: "spazio_chiuso", fasceComuni: [], partecipanti: [], esclusi: [] };
      return intersecaDisponibilita({ profili: stato, adessoMs, durataMinimaMs });
    },
    revoca(profiloId) {
      stato = stato.map((p) => (p.profiloId === profiloId ? { ...p, consenso: { ...p.consenso, revocato: true, attivo: false } } : p));
    },
    chiudi() {
      chiuso = true;
      stato = [];
    },
    isChiuso: () => chiuso,
    residui: () => stato.length,
  };
}
