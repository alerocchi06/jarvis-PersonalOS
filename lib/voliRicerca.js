// Gestione lato server dei voli: salvataggio in profile.trips, richiesta a Ivy sul Mac
// (solo dati pubblici, scudo privacy), paracadute automatico con ricerca web cloud
// (Groq gratuito di default, Anthropic solo come ripiego — regola dell'8 nov 2026),
// e giro periodico di controllo check-in per /api/cron/voli.
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { APP } from "@/lib/app";
import { freeLlmChain } from "@/lib/agents";
import { searchWithGroq } from "@/lib/groqSearch";
import { estimateCost } from "@/lib/apiCost";
import { MODELLO_SONNET, senzaPensiero } from "@/lib/modelliClaude";
import { notifica } from "@/lib/notifica";
import {
  readTrips,
  updateTrips,
  readAppointmentsLight,
  enqueueMacCommand,
  readMausbotStato,
  recordApiCall,
} from "@/lib/store";
import { getCalendarEvents } from "@/lib/calendar";
import { codificaRichiestaBot, statoMacLive } from "@/lib/mausbotPonte";
import {
  unisciVoliNeiViaggi,
  elencaVoliDaViaggi,
  aggiornaVoloNeiViaggi,
  voliDaEventiCalendario,
  azioneRicercaVolo,
  deveAvvisareCheckin,
  promptRicercaVoloPubblico,
  leggiEsitoRicercaVolo,
  applicaEsitoRicercaVolo,
  messaggioCheckinVolo,
} from "@/lib/voli";

const SYSTEM_RICERCA_VOLO = `Sei un assistente che cerca sul web informazioni PUBBLICHE su un volo aereo: terminal di partenza all'aeroporto indicato, compagnia aerea e (solo se richiesta) regola di apertura del check-in online.
Non inventare mai un terminal o un orario: se una fonte web non lo conferma chiaramente, lascia null.
Non confondere mai l'apertura del banco in aeroporto (2h prima) o la chiusura del check-in (3h prima) con l'apertura del check-in online.
Scrivi il campo "note" SEMPRE in italiano breve (max 140 caratteri, una frase completa).
Rispondi SOLO con l'oggetto JSON richiesto.`;

/**
 * Paracadute cloud per cercare le info pubbliche mancanti di un volo quando il Mac è spento.
 * Regola AI (8 nov 2026): prima Groq gratuito con browser_search, Anthropic web_search solo come ripiego.
 */
export async function cercaInfoVoloSulCloud(voloId, volo) {
  const prompt = promptRicercaVoloPubblico(voloId, volo);

  // 1) AI gratuita con ricerca web integrata (Groq browser_search — cercata nella catena anche se Nemotron è il primario)
  const cfg = freeLlmChain(process.env).find((c) => c.provider === "groq");
  if (cfg) {
    try {
      const client = new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL, timeout: 40_000, maxRetries: 0 });
      const trovato = await searchWithGroq({
        client,
        model: cfg.model,
        system: SYSTEM_RICERCA_VOLO,
        user: prompt,
        maxTokens: 600,
        appendSources: false,
      });
      recordApiCall({
        kind: "voli-ricerca-gratis:groq",
        inputTokens: trovato.usage?.inputTokens || 0,
        outputTokens: trovato.usage?.outputTokens || 0,
        webSearches: trovato.searches || 0,
        costUsd: 0,
      }).catch(() => {});
      const esito = leggiEsitoRicercaVolo(trovato.text || "");
      if (esito) return { esito, fonte: "cloud" };
    } catch (error) {
      console.error("voli: ricerca gratuita Groq fallita, ripiego su Anthropic:", error?.message || error);
    }
  }

  // 2) Ripiego su Anthropic con web_search se Groq non è disponibile o non risponde in JSON valido
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { esito: null, fonte: "cloud" };
  try {
    const model = process.env.ANTHROPIC_MODEL || MODELLO_SONNET;
    const client = new Anthropic({ apiKey, timeout: 45_000, maxRetries: 1 });
    const response = await client.messages.create({
      model,
      max_tokens: 650,
      ...senzaPensiero(model),
      system: SYSTEM_RICERCA_VOLO,
      messages: [{ role: "user", content: prompt }],
      tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 2 }],
    });
    const inputTokens = response.usage?.input_tokens || 0;
    const outputTokens = response.usage?.output_tokens || 0;
    const webSearches = response.usage?.server_tool_use?.web_search_requests || 0;
    recordApiCall({
      kind: "voli-ricerca-cloud",
      inputTokens,
      outputTokens,
      webSearches,
      costUsd: estimateCost({ inputTokens, outputTokens, webSearches }),
    }).catch(() => {});
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    return { esito: leggiEsitoRicercaVolo(text), fonte: "cloud" };
  } catch (error) {
    console.error("voli: ricerca cloud Anthropic fallita:", error?.message || error);
    return { esito: null, fonte: "cloud" };
  }
}

/**
 * Mette in coda la ricerca pubblica del volo per Ivy sul Mac (solo su Jarvis).
 */
export async function accodaRicercaMacPerVolo(prenotazioneId, volo) {
  if (APP.id !== "jarvis") return false;
  await enqueueMacCommand({
    comando: "mausbot",
    argomento: codificaRichiestaBot({
      bot: "Ivy",
      testo: promptRicercaVoloPubblico(prenotazioneId, volo),
      fonte: "jarvis",
    }),
  });
  return true;
}

/**
 * Salva uno o più voli estratti (da email o cattura) dentro profile.trips e avvia subito
 * l'arricchimento se mancano info (Ivy sul Mac, oppure paracadute cloud se partenza < 24h).
 */
export async function salvaVoliEAccodaRicerca(voli, { adesso = Date.now() } = {}) {
  if (!Array.isArray(voli) || voli.length === 0) return { salvati: [] };
  const nowIso = new Date(adesso).toISOString();
  let salvati = [];
  await updateTrips((correnti) => {
    const r = unisciVoliNeiViaggi(correnti, voli);
    salvati = r.salvati;
    return r.trips;
  });

  if (salvati.length === 0) return { salvati: [] };

  const statoMac = APP.id === "jarvis" ? await readMausbotStato().catch(() => null) : null;
  const macAcceso = statoMacLive(statoMac, adesso).macAcceso;

  for (const s of salvati) {
    const azione = azioneRicercaVolo(s.volo, adesso, { macAcceso });
    if (azione === "mac" && APP.id === "jarvis") {
      try {
        await accodaRicercaMacPerVolo(s.prenotazioneId, s.volo);
        await updateTrips((correnti) =>
          aggiornaVoloNeiViaggi(correnti, s.prenotazioneId, (v) => ({
            ...v,
            ricercaStato: "in-coda-mac",
            ricercaRichiestaAt: nowIso,
          })).trips
        );
      } catch (error) {
        console.error("voli: accodamento Ivy sul Mac fallito:", error?.message || error);
      }
    } else if (azione === "cloud") {
      try {
        const { esito } = await cercaInfoVoloSulCloud(s.prenotazioneId, s.volo);
        await updateTrips((correnti) =>
          aggiornaVoloNeiViaggi(correnti, s.prenotazioneId, (v) =>
            applicaEsitoRicercaVolo(v, esito, { fonte: "cloud", adesso: nowIso })
          ).trips
        );
      } catch (error) {
        console.error("voli: ricerca cloud immediata fallita:", error?.message || error);
      }
    }
  }

  return { salvati };
}

/**
 * Giro periodico di controllo voli (chiamato da /api/cron/voli ogni 15 minuti).
 * Con `prova: true` NON scrive nel database, NON chiama AI, NON accoda sul Mac e NON manda messaggi.
 */
export async function processaVoliProgrammati({ adesso = Date.now(), prova = false } = {}) {
  const [tripsIniziali, propri, ical] = await Promise.all([
    readTrips(),
    readAppointmentsLight().catch(() => []),
    getCalendarEvents().catch(() => ({ events: [] })),
  ]);

  // Riconosce automaticamente anche i voli già presenti sul Calendario (Apple/Google iCal o Jarvis)
  // che non erano ancora stati aggiunti in Viaggi, così non sfugge nessun volo!
  let trips = tripsIniziali;
  const eventiCalendario = [...(ical?.events || []), ...propri];
  const voliCalendario = voliDaEventiCalendario(eventiCalendario, adesso);
  let importatiDaCalendario = 0;
  if (voliCalendario.length > 0) {
    const fusi = unisciVoliNeiViaggi(trips, voliCalendario);
    const nuovi = fusi.salvati.filter((s) => s.nuovo);
    const daSalvare = fusi.salvati.some((s) => s.nuovo || s.cambiato);
    importatiDaCalendario = nuovi.length;
    if (daSalvare) {
      if (prova) {
        trips = fusi.trips;
      } else {
        trips = await updateTrips((correnti) => unisciVoliNeiViaggi(correnti, voliCalendario).trips);
      }
    }
  }

  const voli = elencaVoliDaViaggi(trips);
  if (voli.length === 0) {
    return { controllati: 0, importatiDaCalendario: 0, ricercheMac: 0, ricercheCloud: 0, avvisi: 0, dettagli: [] };
  }

  const nowIso = new Date(adesso).toISOString();
  const statoMac = APP.id === "jarvis" ? await readMausbotStato().catch(() => null) : null;
  const macAcceso = statoMacLive(statoMac, adesso).macAcceso;

  let ricercheMac = 0;
  const daAvvisare = [];
  let ricercheCloud = 0;
  let avvisi = 0;
  const dettagli = [];

  for (const item of voli) {
    let voloCorrente = item.volo;

    // 1) Se mancano info (terminal / compagnia / regola check-in): Mac (Ivy) oppure paracadute cloud!
    const azione = azioneRicercaVolo(voloCorrente, adesso, { macAcceso });
    if (azione === "mac" && APP.id === "jarvis") {
      ricercheMac++;
      dettagli.push({ id: item.prenotazioneId, volo: item.titolo, azione: "mac-ivy" });
      if (!prova) {
        try {
          await accodaRicercaMacPerVolo(item.prenotazioneId, voloCorrente);
          let ancoraPresente = false;
          await updateTrips((correnti) => {
            const r = aggiornaVoloNeiViaggi(correnti, item.prenotazioneId, (v) => {
              voloCorrente = { ...v, ricercaStato: "in-coda-mac", ricercaRichiestaAt: nowIso };
              return voloCorrente;
            });
            ancoraPresente = Boolean(r.aggiornato);
            return r.trips;
          });
          if (!ancoraPresente) continue;
        } catch (error) {
          console.error(`voli: accodamento Mac fallito per ${item.prenotazioneId}:`, error?.message || error);
        }
      }
    } else if (azione === "cloud") {
      ricercheCloud++;
      dettagli.push({ id: item.prenotazioneId, volo: item.titolo, azione: "paracadute-cloud" });
      if (!prova) {
        try {
          const { esito } = await cercaInfoVoloSulCloud(item.prenotazioneId, voloCorrente);
          let ancoraPresente = false;
          await updateTrips((correnti) => {
            const r = aggiornaVoloNeiViaggi(correnti, item.prenotazioneId, (v) => {
              voloCorrente = applicaEsitoRicercaVolo(v, esito, { fonte: "cloud", adesso: nowIso });
              return voloCorrente;
            });
            ancoraPresente = Boolean(r.aggiornato);
            return r.trips;
          });
          if (!ancoraPresente) continue;
        } catch (error) {
          console.error(`voli: paracadute cloud fallito per ${item.prenotazioneId}:`, error?.message || error);
        }
      }
    }

    // 2) Raccoglie i voli il cui check-in è aperto e non ancora avvisato (se ne scattano 2+ insieme, invia UN solo avviso accorpato).
    if (deveAvvisareCheckin(voloCorrente, adesso)) {
      const msg = messaggioCheckinVolo(voloCorrente, adesso);
      avvisi++;
      dettagli.push({
        id: item.prenotazioneId,
        volo: item.titolo,
        azione: "avviso-checkin",
        titolo: msg.titolo,
        ...(prova ? { testo: msg.testo } : {}),
      });
      daAvvisare.push({ item, msg });
    }
  }

  if (!prova && daAvvisare.length > 0) {
    try {
      if (daAvvisare.length === 1) {
        const { item, msg } = daAvvisare[0];
        await notifica({
          tipo: "biglietto",
          titolo: msg.titolo,
          testo: msg.testo,
          breve: msg.breve,
          rif: item.prenotazioneId,
        });
      } else {
        await notifica({
          tipo: "biglietto",
          titolo: `Check-in aperto · ${daAvvisare.length} voli`,
          testo: daAvvisare.map(({ msg }) => `*${msg.titolo}*\n${msg.testo}`).join("\n\n---\n\n"),
          breve: `Check-in aperto per ${daAvvisare.length} voli`,
          rif: daAvvisare.map(({ item }) => item.prenotazioneId).join(","),
        });
      }
      const ids = new Set(daAvvisare.map(({ item }) => item.prenotazioneId));
      await updateTrips((correnti) => {
        let next = correnti;
        for (const id of ids) {
          next = aggiornaVoloNeiViaggi(next, id, (v) => ({
            ...v,
            checkinAvvisatoAt: nowIso,
          })).trips;
        }
        return next;
      });
    } catch (error) {
      console.error("voli: invio avviso check-in fallito:", error?.message || error);
    }
  }

  return { controllati: voli.length, importatiDaCalendario, ricercheMac, ricercheCloud, avvisi, dettagli };
}
