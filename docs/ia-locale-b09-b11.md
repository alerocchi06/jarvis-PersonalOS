# Mark XIII.2 · B06–B11 — Decisione instradamento (OmniRoute vs diretto) e valutazione Mini PC

Documento di chiusura tecnica del Blocco B (20 dicembre 2026). Nessun acquisto effettuato, nessuna nuova dipendenza aggiunta.

## 1. Decisione B09 — Instradamento diretto contro OmniRoute

| Criterio | Gestione diretta in Jarvis (`lib/agents.js` + `lib/politicaDestinazione.js` + `lib/iaGratis.js`) | OmniRoute (proxy aggiuntivo) |
|---|---|---|
| **Processi e RAM su Mac 8 GB** | 0 processi aggiuntivi, 0 MB RAM extra | Processo proxy sempre attivo + cache/stato proprio |
| **Elenco chiuso e privacy** | Già garantito in codice (`DESTINAZIONI_NOTE`, `LOCAL_LLM_PRIVATE=1`) | Richiede di escludere esplicitamente `auto/offline` (può contattare esterni) e `auto/thrifty` (può arrivare a modelli a pagamento) |
| **Un solo responsabile dei tentativi (B08)** | `maxTentativi = 2` (1 richiesta + max 1 ripiego) + `AbortSignal` + blocco risposte troncate (`eRispostaIncompleta`) | Rischio di moltiplicare i tentativi se sommato a Jarvis/OpenCode |
| **Percorso Excel a modelli spenti** | Funziona al 100% senza alcun modello (`pianoEsamiLocale.mjs`) | Nessun vantaggio aggiuntivo |

**Decisione B09:** **mantenere la configurazione diretta in Jarvis**, senza introdurre OmniRoute. Si risparmia memoria su Mac da 8 GB, si azzera la complessità operativa e si mantiene pieno controllo su privacy e numero di tentativi.

## 2. Come eseguire B03/B05 dal vivo sul Mac (quando vorrai)

Nel sandbox senza rete non è possibile scaricare un modello reale (B03). Quando vuoi provare un modello piccolo sul tuo Mac (8 GB RAM, 36 GB liberi) senza toccare i dati veri:

```sh
LOCAL_LLM_URL=http://127.0.0.1:11434 LOCAL_LLM_MODEL=qwen3:4b node scripts/bench-ia-locale.mjs
```

Lo script esegue automaticamente i **10 casi sintetici B05** (1 giro a freddo + 2 a caldo), verifica zero invenzioni sui casi 08–10, misura mediana dei tempi e stampa il verdetto (`promosso_dialogo` / `solo_coda` / `bocciato`).

## 3. Valutazione Mini PC (B10–B11, nessun acquisto deciso)

- **Vantaggio cercato (B10):**
  - *Dialogo rapido:* conviene solo se la mediana a caldo resta ≤ 3 s (da misurare prima sul Mac con B05).
  - *Coda notturna (lezioni/flashcard a Mac spento):* utile solo per file copiati esplicitamente sul mini PC (Note Apple, microfono e cartelle locali del Mac restano inaccessibili a Mac spento).
- **Preventivo e limiti (B11):**
  - Tetto di riferimento: **250 € complessivi**.
  - Fotografia precedente Dell OptiPlex 7060 Micro a **216 €** lascia solo **34 €** di margine: se i 16 GB sono divisi in 2×8 GB, passare a 32 GB richiede due banchi nuovi e **supera i 250 €**.
  - Con 16 GB conviene fermarsi a modelli piccoli (4B–8B Q4); modelli grandi (es. 35B Q4 = 24,2 GB) non stanno in RAM.
  - **Formula costo elettrico mensile:** `watt_medi × 24 × 30 ÷ 1000 × tariffa_kWh` (es. 15 W fissi ≈ 10,8 kWh/mese).
- **B12 (Prova di servizio su hardware):** **non eseguibile** finché non esiste un mini PC fisico. Non blocca il passaggio al **Blocco C (Mark XIV)**.
