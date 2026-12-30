"use client";

import { usePosizioneMeteo, impostaPosizione } from "@/lib/posizioneMeteo";
import InfoButton from "./InfoButton";
import EsciOvunque from "./EsciOvunque";
import CardDizionario from "./CardDizionario";
import CardPersonalizza from "./CardPersonalizza";
import { IconEye, IconPalette, IconSettings, IconUser } from "./icons";
import { APP, haFunzione, mostraCalcio } from "@/lib/app";
import { clearLogoutCache } from "@/lib/fetchCache";

// La sezione «Profilo e aspetto» delle Impostazioni. Solo la parte che si vede: stato e azioni restano in components/ScreenSettings.js
// e arrivano qui come props (spostata il 4 dic 2026, step "spezzare le Impostazioni": il file era di 1.530 righe).
export default function SettingsProfilo({ cat, chooseOrbMode, form, handleSubmit, handsFree, hiddenCards, orbMode, saveError, savedAt, saving, searching, setForm, setHandsFree, setTheme, theme, toggleCardHidden, usageStats }) {
  const posizione = usePosizioneMeteo();
  return (
    <div className="settings-cat" hidden={!searching && cat !== "profilo"}>
      <div className="grid">
        <div className="card c6" id="card-settings-profile">
          <div className="card-head"><h3 className="card-title"><IconUser className="settings-title-icon" aria-hidden="true" />Profilo</h3></div>
          <form className="settings-form" onSubmit={handleSubmit}>
            <div className="settings-form-grid">
              <label className="settings-field">
                <span>Nome</span>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                />
              </label>
              <label className="settings-field">
                <span>Ruolo</span>
                <input
                  type="text"
                  value={form.role}
                  onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                  placeholder="es. Sviluppatore"
                />
              </label>
              <label className="settings-field">
                <span>Città</span>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                  placeholder="es. Milano"
                />
              </label>
              {APP.id === "jarvis" && (
                <div style={{ gridColumn: "1 / -1" }}>
                  <label className="settings-toggle">
                    <span>Posizione automatica per meteo e Casa Pixel</span>
                    <input type="checkbox" checked={posizione.auto} onChange={e => impostaPosizione(e.target.checked)} />
                  </label>
                  <p className="dim">Solo su questo dispositivo. Ogni 30 minuti, con Jarvis visibile, Open-Meteo riceve la zona approssimativa (circa 10 km). Jarvis non salva le coordinate.</p>
                  <p role="status">{posizione.stato === "ricerca" ? "Cerco la posizione…" : posizione.stato === "locale" ? "Posizione rilevata · Meteo della zona" : posizione.errore === "negata" ? "Accesso negato. Abilita la localizzazione per Jarvis nelle impostazioni di privacy del dispositivo o nelle autorizzazioni del sito, poi riprova." : posizione.auto ? "Posizione non disponibile. Controlla che la localizzazione sia attiva. Uso la città del profilo se presente." : "Meteo dalla città del profilo."}</p>
                  {posizione.stato === "ripiego" && <button type="button" className="uni-add-btn" onClick={() => impostaPosizione(true)}>Riprova posizione</button>}
                </div>
              )}
              <label className="settings-field">
                <span>Focus di oggi</span>
                <input
                  type="text"
                  value={form.focus}
                  onChange={(e) => setForm((f) => ({ ...f, focus: e.target.value }))}
                  placeholder="Compare in Home, sotto il saluto"
                />
              </label>
              <label className="settings-field">
                <span>Un tuo modo di dire</span>
                <input
                  type="text"
                  value={form.catchphrase}
                  onChange={(e) => setForm((f) => ({ ...f, catchphrase: e.target.value }))}
                  placeholder="es. Diamoci dentro — compare ogni tanto nel saluto"
                />
              </label>
              <label className="settings-field">
                <span>Telefono</span>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="Usato nella prenotazione automatica"
                />
              </label>
              <label className="settings-field">
                <span>Email</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="Usata nella prenotazione automatica"
                />
              </label>
            </div>
            <div className="settings-form-actions">
              <button type="submit" disabled={saving}>{saving ? "Salvo…" : "Salva"}</button>
              {savedAt && !saveError && <span className="settings-saved">Salvato ✓</span>}
              {saveError && <span className="settings-error">{saveError}</span>}
            </div>
          </form>
        </div>

        <div className="card c6" id="card-settings-appearance">
          <div className="card-head"><h3 className="card-title"><IconPalette className="settings-title-icon" aria-hidden="true" />Aspetto</h3></div>
          <span className="card-sub">Tema</span>
          <div className="view-switch" style={{ width: "fit-content" }}>
            <button className={theme === "dark" ? "active" : ""} onClick={() => setTheme("dark")} type="button">Scuro</button>
            <button className={theme === "light" ? "active" : ""} onClick={() => setTheme("light")} type="button">Chiaro</button>
            <button className={theme === "auto" ? "active" : ""} onClick={() => setTheme("auto")} type="button" title="Come il telefono: chiaro di giorno, scuro di notte">Automatico</button>
          </div>
          <span className="card-sub">Anello 3D della Home</span>
          <div className="view-switch" style={{ width: "fit-content" }}>
            <button className={orbMode === "auto" ? "active" : ""} onClick={() => chooseOrbMode("auto")} type="button" title="Si spegne da solo se il computer fa fatica">Automatico</button>
            <button className={orbMode === "on" ? "active" : ""} onClick={() => chooseOrbMode("on")} type="button">Sempre</button>
            <button className={orbMode === "off" ? "active" : ""} onClick={() => chooseOrbMode("off")} type="button" title="Più leggero e veloce, soprattutto su computer meno potenti">Spento</button>
          </div>
          <span className="card-sub">Voce</span>
          {APP.id === "jarvis" ? (
            <div style={{ display: "grid", gap: 10, lineHeight: 1.5 }}>
              <p>Sul sito di’ «Jarvis». Sul Mac usa il nome scelto durante l’installazione. Con il microfono autorizzato, il richiamo è automatico. Puoi dire «Jarvis, smetti di ascoltare» e toccare il microfono per riprendere.</p>
              <p className="dim">Sul sito funziona in primo piano e il browser può elaborare la voce sui suoi server. Su Mac il richiamo è locale e resta attivo nelle altre finestre. I comandi passano a Jarvis online. Chiunque nelle vicinanze può chiamarlo.</p>
              <details>
                <summary style={{cursor:"pointer"}}>Jarvis · Mark X · Mac v1.8.9 — Storia</summary>
                <p><b>Mark X</b> · Iniziativa discreta in Home (Spunti), motore AI locale di casa e nuovo motore vocale Mac v2 con cancellazione eco hardware Apple e interruzione immediata.</p>
                <p><b>Mark IX</b> · La memoria automatica cerca fatti duraturi mentre scrivi in Home e nella chat. Per salvare una nota esplicita scrivi «Ricordati che…» o «Cosa ricordi di…». Premi Memoria per sfogliare le note.</p>
                <p><b>Mark VIII</b> · Freefall. Leggi una finestra e conferma ogni azione sul Mac.</p>
                <p><b>Mark VII</b> · Conversazione sul Mac. Dopo il primo richiamo puoi interrompere la risposta e continuare per 20 secondi dopo ogni turno. Le frasi riconosciute in questa finestra vengono inviate a Jarvis. Di’ «stop» per chiudere o «smetti di ascoltare» per sospendere il microfono.</p>
                <p><b>Mark VI</b> · Dicembre 2026 · Casa Pixel a basso consumo e meteo locale.</p>
                <p><b>Mark V</b> · 17 dicembre 2026 · Arriva l’app Mac con ascolto locale e nome personalizzabile.</p>
                <p><b>Mark IV</b> · 6 novembre 2026 · Modalità Jarvis e Casa Pixel.</p>
                <p><b>Mark III</b> · 5 novembre 2026 · I primi agenti specializzati.</p>
                <p><b>Mark II</b> · 21 settembre 2026 · Università, orari ed esami.</p>
                <p><b>Mark I</b> · 28 agosto 2026 · Prima dashboard, calendario, finanze e cattura vocale.</p>
                <p className="dim">I Mark raccontano le tappe del progetto. La versione Mac identifica il pacchetto da installare.</p>
              </details>
              <a className="uni-add-btn" style={{ minHeight: 44, display: "inline-flex", alignItems: "center", justifyContent: "center" }} href="https://github.com/alerocchi06/jarvis-PersonalOS/releases/download/mac-v1.2.0/Installa-Mac.zip" download>Scarica l’installatore per Mac</a>
              <p className="dim">Mac con chip Apple e macOS 14 o successivo. Apri lo ZIP e segui le istruzioni incluse. Versione di prova senza certificazione Apple. macOS potrebbe bloccarne l’apertura.</p>
            </div>
          ) : (
          <div className="settings-toggle-list">
            <label className="settings-toggle">
              <div>
                <span className="settings-toggle-label">
                  Modalità mani libere ("Ehi {APP.nome}")
                  <InfoButton
                    label="Modalità mani libere"
                    text={`Con la scheda in primo piano di’ «${APP.nome}» o «Svegliati ${APP.nome}». Quando appare «Eccomi», hai 8 secondi per parlare. Puoi anche dire subito «${APP.nome}, che ho oggi?». Per annullare prima dell’invio di’ «lascia stare». Dopo la risposta hai 8 secondi per chiedere «E domani?». «Ehi ${APP.nome}, smetti di ascoltare» mette in pausa fino alla riapertura della pagina o alla riattivazione qui. Il browser può elaborare l’audio sui propri server. Il microfono consuma batteria e non distingue chi parla.`}
                  />
                </span>
              </div>
              <input type="checkbox" checked={handsFree} onChange={(e) => setHandsFree(e.target.checked)} />
            </label>
          </div>
          )}
        </div>

        <div className="card c6" id="card-settings-app">
          <div className="card-head">
            <h3 className="card-title"><IconSettings className="settings-title-icon" aria-hidden="true" />App</h3>
            {/* Aspetto Nuovo: "Esci" vive qui invece che nella barra in alto
                (nel Classico questo bottone è nascosto e resta quello là). */}
            <button
              type="button"
              className="refresh-btn settings-logout-btn"
              onClick={async () => {
                clearLogoutCache();
        await fetch("/api/auth/logout", { method: "POST" });
        try { navigator.serviceWorker?.controller?.postMessage({ tipo: "pulisci" }); } catch {}
                window.location.href = "/login";
              }}
            >
              Esci
            </button>
          </div>
          <div className="settings-note-list">
            <div className="settings-note">
              <span className="settings-note-label">
                Abitudini, obiettivo calorie, squadra, titoli
                <InfoButton label="Abitudini, obiettivo calorie, squadra, titoli" text="Si modificano direttamente dalle rispettive schede (Oggi e Corpo) — restano lì insieme ai dati a cui appartengono." />
              </span>
            </div>
            <div className="settings-note">
              <span className="settings-note-label">
                Memoria
                <InfoButton label="Memoria" text="Le note libere non vengono più cancellate automaticamente — restano finché non le rimuovi a mano dalla Review." />
              </span>
            </div>
            <EsciOvunque />
            {usageStats?.daysUsing != null && (
              <div className="settings-note">
                <span className="settings-note-label">Da quanto lo usi</span>
                <span className="settings-note-body">
                  {usageStats.daysUsing === 0 ? "Da oggi" : `Da ${usageStats.daysUsing} ${usageStats.daysUsing === 1 ? "giorno" : "giorni"}`}
                  {usageStats.totalTasksDone > 0 && ` · ${usageStats.totalTasksDone} task chiusi in totale`}
                </span>
              </div>
            )}
          </div>
        </div>

        {APP.id === "jarvis" && (
          <div className="card c6">
            <div className="card-head">
              <h3 className="card-title" tabIndex={0} role="button" aria-expanded="false">Università e interessi</h3>
            </div>
            <p className="dim" style={{ margin: "10px 0" }}>Scegli quali sezioni e notizie vedere sui tuoi dispositivi.</p>
            <button type="button" className="refresh-btn" style={{ minHeight: 44 }} onClick={() => window.dispatchEvent(new Event("jarvis:interessi"))}>Modifica interessi</button>
          </div>
        )}
        <CardPersonalizza setTheme={setTheme} />

        <CardDizionario />

        {(mostraCalcio() || haFunzione("f1")) && <div className="card c6" id="card-settings-home-cards">
          <div className="card-head">
            <h3 className="card-title">
              <IconEye className="settings-title-icon" aria-hidden="true" />
              Schede di Home
              <InfoButton label="Schede di Home" text="Nascondi temporaneamente una scheda informativa quando non ti serve (es. F1 in inverno, Sport durante la sosta estiva) — resta tutto salvato, torna a comparire appena la riattivi." />
            </h3>
          </div>
          <div className="settings-toggle-list">
            {mostraCalcio() && <label className="settings-toggle">
              <div>
                <span className="settings-toggle-label">Sport</span>
              </div>
              <input type="checkbox" checked={!hiddenCards.includes("sport")} onChange={() => toggleCardHidden("sport")} />
            </label>}
            {haFunzione("f1") && (
              <label className="settings-toggle">
                <div>
                  <span className="settings-toggle-label">F1</span>
                </div>
                <input type="checkbox" checked={!hiddenCards.includes("f1")} onChange={() => toggleCardHidden("f1")} />
              </label>
            )}
          </div>
        </div>}
      </div>
    </div>
  );
}
