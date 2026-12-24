# Mark XIII.1 · A05 — Inventario registri e controlli di configurazione

Verifica eseguita sul codice del 20 dicembre 2026 senza leggere né stampare valori di segreti.

## 1. Tipi di dati in errori, statistiche e copie

| Categoria | Dove sta | Cosa contiene | Esito / Intervento A05 |
|---|---|---|---|
| **Statistiche API** (`api_call_log`) | `lib/storeParts/registro.js:54` | `kind`, `input_tokens`, `output_tokens`, `web_searches`, `estimated_cost_usd`, `created_at` | **Pulito:** zero testo utente, zero percorsi, zero header. |
| **Registro agenti** (`agent_runs`) | `lib/storeParts/registro.js:86` | `agent`, `question`, `tools`, `provider`, `input_tokens`, `output_tokens`, `cost_usd`, `duration_ms`, `ok`, `created_at` | **Corretto in A05:** prima salvava `question` grezza fino a 200 car. Ora passa da `pulisciVoceRegistro`: omette domande sensibili (`finanze`, `salute`, `posta` o `looksSensitive`), oscura percorsi privati e token/header, e limita a 120 car. |
| **Metriche tempi** | `lib/registriSicuri.js` (`metricaSicura`) | Solo `categoria`, `durataMs`, `esito`, `motore` | **Pronto** per le misure di B e C senza testo utente. |
| **Errori su console / bot Mac** | `lib/mausbotPonte.js`, `lib/registriSicuri.js` | `erroreBotMac` nasconde il comando OpenCode e gli estratti; `pulisciErroreLog` oscura percorsi e token | **Coperto** per i nuovi log; i log storici console.error restano da ripulire gradualmente solo se toccati. |
| **Copie di backup** (`componiBackup`) | `lib/backup.js` | Stato completo profilo, task, log giornalieri, spese, memoria, appuntamenti (con allegati), persone, debiti, movimenti, consegne | **Contenuto privato completo** destinato al solo proprietario; esclusi documenti locali del Mac e segreti `.env`. Da verificare in isolamento in **C01–C03**. |

## 2. Controlli di configurazione verificati sul codice

- **HTTPS e intestazioni di sicurezza (`next.config.mjs`, `proxy.js`):**
  - `Strict-Transport-Security` (`max-age=63072000; includeSubDomains; preload`) attivo.
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`, `Permissions-Policy` restrittiva, `poweredByHeader: false`.
  - `Content-Security-Policy` con `nonce` per richiesta in produzione e `frame-ancestors 'none'` (`proxy.js`).
- **Cookie di sessione (`lib/auth.js:92-98`):** `httpOnly: true`, `secure: true`, `sameSite: "lax"`, firmato HMAC-SHA256 con impronta password per revoca immediata al cambio password.
- **Segreti nel codice tracciato:** controllo automatico sui file tracciati (`lib/`, `app/`, `components/`, `mac-companion/`, `scripts/`) per prefissi noti (`sk-ant-`, `gsk_`, `nvapi-`, JWT) → **0 segreti esposti**.
- **Validazione e caricamenti:** destinazioni cattura fisse (`lib/classify.js`), scudo SSRF su `LOCAL_LLM_URL` (`lib/iaLocale.js`), estensioni ammesse e filtro nomi sensibili sul Secondo Cervello (`lib/macDocsSicuri.js`).
- **Dipendenze:** verifica pacchetti (`npm audit`) non lanciata qui per assenza di rete nel sandbox — da annotare come **non provato** (ricordare regola di casa: mai `npm audit fix --omit=dev`).
