"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cachedFetch } from "@/lib/fetchCache";
import { getTodayKey, getDateKey } from "@/lib/date";
import { pianoDaUniversita, studioDelGiorno, fattiDopoToggle } from "@/lib/pianoStudio";
import { riepilogo } from "@/lib/fsrs";
import { WATER_CHANGE_EVENT, notifyWaterChange, notifyAppReady, notifyTasksDue, notifyCapture, useAutoRefresh } from "@/lib/useAutoRefresh";
import { scriviAcqua, acquaInScrittura } from "@/lib/acquaCoda";
import { inFila } from "@/lib/scrittureInFila";
import { avvisaNonSalvato } from "@/lib/avviso";
import { prossimiTraguardi } from "@/lib/contiAllaRovescia";

// Tutto quello che serve alla Home in un posto solo (impegni e task di oggi, studio, ripasso, corpo),
// letto con le stesse letture condivise dalla cache che usano già le schede: nessuna chiamata in più.
// `ok`: false finché non è arrivato qualcosa.
export function useHomeDati(active) {
  const [d, setD] = useState({ ok: false, nome: "", citta: "", eventi: [], task: [], sum: null, uni: null, focus: "", abitudini: [], obiettivoKcal: null, valori: {}, striscia: 0, record: 0 });

  // Quello che faceva la vecchia scheda di saluto per tutta l'app: dice quando i dati veri sono arrivati
  // (la schermata d'apertura aspetta questo) e quanti task sono da fare (il pallino sulla barra in basso).
  const prontoRef = useRef(false);
  const codaStudio = useRef(Promise.resolve());   // le spunte dello studio, salvate una dopo l'altra
  const acquaRef = useRef(0);   // l'ultimo valore dell'acqua mostrato (aggiornato a ogni tocco, senza aspettare il disegno)
  const carica = useCallback(async () => {
    const leggi = (url, ttl = 60000) => cachedFetch(url, { ttlMs: ttl }).catch(() => null);
    const [cal, tasks, sum, light, prof, hab, str, nutri] = await Promise.all([leggi("/api/calendar"), leggi("/api/tasks"), leggi("/api/today-summary"), leggi("/api/profile?light=1"), leggi("/api/profile", 5 * 60000), leggi("/api/habits"), leggi("/api/streak", 10 * 60000), leggi("/api/nutrition")]);
    const p = light?.profile || prof?.profile || {};
    setD((prev) => {
      // Una lettura fallita (null) non è "non c'è niente": si tiene quello che si vedeva. Prima la Home diceva "Niente da fare:
      // bene così" quando i task non si erano letti, e al primo giro senza task resta in attesa invece di dirlo.
      const tieni = (letto, vecchio, valore) => (letto ? valore() : vecchio);
      const pf = light || prof;
      const nuovo = {
        ok: prev.ok || Boolean(tasks),
        dieta: tieni(prof, prev.dieta, () => prof.profile?.dietPlan || null),
        gym: tieni(prof, prev.gym, () => prof.profile?.gymSchedule || null),
        pasti: tieni(nutri, prev.pasti ?? null, () => nutri.meals || []),
        nome: tieni(pf, prev.nome, () => p.name || ""),
        citta: tieni(pf, prev.citta, () => p.city || ""),
        eventi: tieni(cal, prev.eventi, () => cal.events || []),
        task: tieni(tasks, prev.task, () => (Array.isArray(tasks) ? tasks : tasks.tasks || [])),
        sum: sum ?? prev.sum,
        uni: tieni(prof, prev.uni, () => prof.profile?.university || null),
        viaggi: tieni(prof, prev.viaggi, () => prof.profile?.trips || []),
        focus: tieni(pf, prev.focus, () => p.focus || ""),
        abitudini: tieni(pf, prev.abitudini, () => p.habits || []),
        obiettivoKcal: tieni(pf, prev.obiettivoKcal, () => p.calorieGoal || null),
        valori: tieni(hab, prev.valori, () => hab.habits || {}),
        striscia: tieni(str, prev.striscia, () => str.streak ?? 0),
        record: tieni(str, prev.record, () => str.bestStreak ?? 0),
        settimana: tieni(str, prev.settimana ?? null, () => str.settimana ?? null),
      };
      if (acquaInScrittura()) nuovo.valori = { ...nuovo.valori, acqua: acquaRef.current }; else acquaRef.current = nuovo.valori?.acqua || 0;
      return nuovo;
    });
    if (light?.profile && !prontoRef.current) { prontoRef.current = true; notifyAppReady(); }
  }, []);
  // ogni 90 secondi (di meno se nessuno tocca niente) e subito dopo ogni cattura, come le altre schede
  useAutoRefresh(carica, 90000, active);

  // un bicchiere preso dalla scheda Abitudini (o altrove) aggiorna anche qui
  useEffect(() => {
    const on = (e) => { if (typeof e.detail?.value === "number") { acquaRef.current = e.detail.value; setD((x) => ({ ...x, valori: { ...x.valori, acqua: e.detail.value } })); } };
    window.addEventListener(WATER_CHANGE_EVENT, on);
    return () => window.removeEventListener(WATER_CHANGE_EVENT, on);
  }, []);

  const oggi = getTodayKey();
  const eventiOggi = d.eventi.filter((e) => e?.start && getDateKey(new Date(e.start)) === oggi).sort((a, b) => a.start.localeCompare(b.start));
  const ora = Date.now();
  const prossimo = d.eventi.filter((e) => e?.start && new Date(e.end || e.start).getTime() >= ora).sort((a, b) => a.start.localeCompare(b.start))[0] || null;
  const daFare = d.task.filter((t) => !t.completedAt && (t.fascia === "oggi" || t.fascia === "in-ritardo"));
  const piano = d.uni?.studyPlan;
  const dentro = !!(piano && piano.da && piano.a && piano.materie?.length && oggi >= piano.da);   // fino al giorno dell'esame, anche oltre `a`: lo decide il piano
  const pianoOggi = dentro ? pianoDaUniversita(piano, d.uni?.exams, oggi) : null;
  const studio = pianoOggi ? studioDelGiorno(pianoOggi, oggi) : [];
  // i passi di oggi, da spuntare direttamente dalla Home (senza aprire Università)
  const vociStudio = pianoOggi ? (pianoOggi.giorni[oggi] || []).filter((v) => v.tipo !== "lezione") : [];
  const carte = riepilogo(d.uni?.ripasso, oggi).oggi;
  // il prossimo esame e fra quanti giorni (stava nella vecchia scheda di saluto)
  const esame = (d.uni?.exams || []).filter((e) => e?.date && e.date >= oggi).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
  // il conto alla rovescia (idea 36): esami, viaggi, eventi con biglietto — dai dati già letti qui sopra, nessuna lettura in più
  const traguardi = prossimiTraguardi({ esami: d.uni?.exams, viaggi: d.viaggi, eventi: d.eventi }, oggi);
  const giorniAdEsame = esame ? Math.round((Date.parse(`${esame.date}T12:00:00Z`) - Date.parse(`${oggi}T12:00:00Z`)) / 86400000) : null;

  // per la sera: i task chiusi oggi e il primo impegno di domani
  const taskFatti = d.task.filter((t) => t.completedAt && getDateKey(new Date(t.completedAt)) === oggi).length;
  const domaniKey = new Date(Date.parse(`${oggi}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
  const domaniPrimo = d.eventi.filter((e) => e?.start && !e.allDay && getDateKey(new Date(e.start)) === domaniKey).sort((a, b) => a.start.localeCompare(b.start))[0] || null;

  useEffect(() => { if (d.ok) notifyTasksDue(daFare.length); }, [d.ok, daFare.length]);

  const acquaDef = d.abitudini.find((h) => h.id === "acqua" && h.type === "counter") || null;
  const acqua = acquaDef ? { valore: d.valori?.acqua || 0, obiettivo: acquaDef.goal } : null;

  // un bicchiere in più (subito sullo schermo; se la scrittura fallisce si torna indietro)
  function aggiungiAcqua() {
    if (!acquaDef) return;
    const corrente = acquaInScrittura() ? acquaRef.current : (d.valori?.acqua || 0);
    if (corrente >= acquaDef.goal) return;
    const next = corrente + 1;
    acquaRef.current = next;
    setD((x) => ({ ...x, valori: { ...x.valori, acqua: next } }));
    notifyWaterChange(next);
    scriviAcqua(next, corrente, (valoreBuono) => { acquaRef.current = valoreBuono; setD((x) => ({ ...x, valori: { ...x.valori, acqua: valoreBuono } })); avvisaNonSalvato("il bicchiere d'acqua"); });
  }

  // un passo di studio segnato (o tolto) con un tocco: si vede subito; il salvataggio rilegge il profilo per non
  // cancellare altro che vive nello stesso campo (stessa cautela di Università), e se fallisce si torna indietro
  function segnaStudio(v) {
    const prima = d.uni;
    const sp = prima?.studyPlan;
    if (!sp) return;
    setD((x) => (x.uni?.studyPlan ? { ...x, uni: { ...x.uni, studyPlan: { ...x.uni.studyPlan, fatti: fattiDopoToggle(x.uni.studyPlan.fatti, oggi, v) } } } : x));
    // una scrittura per volta: due tocchi veloci su due passi diversi leggerebbero lo stesso profilo e il secondo cancellerebbe il primo
    // (in fila anche con gli altri salvataggi dell'Università, in qualunque scheda: lib/scrittureInFila.js)
    codaStudio.current = codaStudio.current.then(async () => {
      try {
        await inFila("profilo:university", async () => {
          const latest = (await (await fetch("/api/profile", { cache: "no-store" })).json())?.profile?.university || prima;
          const spL = latest.studyPlan || sp;
          const r = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ university: { ...latest, studyPlan: { ...spL, fatti: fattiDopoToggle(spL.fatti, oggi, v) } } }) });
          if (!r.ok) throw new Error("fallito");
        });
        notifyCapture();
      } catch {
        // non riuscito: si toglie solo QUESTO tocco (rifacendo il cambio al contrario), non quelli venuti dopo, e lo si dice
        avvisaNonSalvato("la spunta dello studio");
        setD((x) => (x.uni?.studyPlan ? { ...x, uni: { ...x.uni, studyPlan: { ...x.uni.studyPlan, fatti: fattiDopoToggle(x.uni.studyPlan.fatti, oggi, { ...v, stato: v.stato === "fatto" ? "da fare" : "fatto" }) } } } : x));
      }
    });
  }

  // il "focus di oggi", una riga a tua scelta
  async function salvaFocus(testo) {
    const nuovo = String(testo || "").trim().slice(0, 140);
    const prima = d.focus;
    if (nuovo === prima) return;
    setD((x) => ({ ...x, focus: nuovo }));
    const r = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ focus: nuovo }) }).catch(() => null);
    if (!r || !r.ok) { setD((x) => ({ ...x, focus: prima })); avvisaNonSalvato("il focus di oggi"); }
  }

  return {
    ...d, oggi, taskFatti, domaniPrimo, esame, giorniAdEsame, traguardi, acqua, aggiungiAcqua, salvaFocus, vociStudio, segnaStudio, eventiOggi, prossimo, daFare, ritardo: daFare.filter((t) => t.fascia === "in-ritardo").length, haPiano: dentro, studio, carte,
    // segna un task fatto subito (la scrittura la fa chi chiama), o lo rimette se la scrittura fallisce
    segnaFatto: (id, fatto) => setD((x) => ({ ...x, task: x.task.map((t) => (t.id === id ? { ...t, completedAt: fatto ? new Date().toISOString() : null } : t)) })),
  };
}
