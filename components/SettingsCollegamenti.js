"use client";

import CardAltreCaselle from "./CardAltreCaselle";
import CardStatoCollegamenti from "./CardStatoCollegamenti";
import CardSiri from "./CardSiri";
import InfoButton from "./InfoButton";
import { IconCalendar, IconExternalLink, IconLink, IconPlug, IconTicket } from "./icons";
import { APP, haFunzione } from "@/lib/app";

// La sezione «Collegamenti» delle Impostazioni. Solo la parte che si vede: stato e azioni restano in components/ScreenSettings.js
// e arrivano qui come props (spostata il 4 dic 2026, step "spezzare le Impostazioni": il file era di 1.530 righe).
export default function SettingsCollegamenti({ EXTERNAL_LINKS, active, cat, connectedLinks, dueTocchi, googleAuthMessage, googleBusy, googleValido, handleAcceptCode, handleAddRestaurant, handleDeleteRestaurant, handleDisconnectGoogle, handleGenerateInvite, handleSaveTicketQuery, handleToggleLiberoAlerts, handleToggleTicketAlerts, handleUnlink, invite, linkBusy, linkError, newRestaurantName, newRestaurantPhone, newRestaurantUrl, pasteCode, pasteUrl, profile, restaurantBusy, restaurantError, restaurants, searching, setNewRestaurantName, setNewRestaurantPhone, setNewRestaurantUrl, setPasteCode, setPasteUrl, setTicketQueryDraft, ticketQueryDraft }) {
  return (
    <div className="settings-cat" hidden={!searching && cat !== "collegamenti"}>
      <div className="grid">
        <CardStatoCollegamenti attivo={active && cat === "collegamenti"} />
        <CardSiri />
        {haFunzione("google") && <CardAltreCaselle attivo={active && cat === "collegamenti"} esito={googleAuthMessage} />}
        <div className="card c6" id="card-settings-links">
          <div className="card-head"><h3 className="card-title"><IconPlug className="settings-title-icon" aria-hidden="true" />Servizi esterni</h3></div>
          <div className="settings-note-list">
            {EXTERNAL_LINKS.map((link) => (
              <a key={link.name} className="settings-note settings-link-row-external" href={link.url} target="_blank" rel="noopener noreferrer">
                <div>
                  <span className="settings-note-label">{link.name} <IconExternalLink className="settings-link-external-icon" aria-hidden="true" /></span>
                  <span className="settings-note-body">{link.desc}</span>
                </div>
              </a>
            ))}
          </div>
        </div>
        {haFunzione("biglietti") && (
        <div className="card c6" id="card-settings-ticket-alerts">
          <div className="card-head"><h3 className="card-title"><IconTicket className="settings-title-icon" aria-hidden="true" />Avvisi biglietti (Gmail)</h3></div>
          {googleAuthMessage === "ok" && <span className="settings-error" style={{ color: "var(--accent)" }}>Gmail collegato correttamente.</span>}
          {googleAuthMessage === "denied" && <span className="settings-error">Collegamento annullato — nessun accesso concesso.</span>}
          {googleAuthMessage === "error" && <span className="settings-error">Qualcosa è andato storto nel collegamento — riprova.</span>}
          {profile?.googleConnected ? (
            <>
              <div className="settings-note">
                <span className="settings-note-label">{googleValido === false ? "Collegamento scaduto" : "Connesso"}</span>
                <span className="settings-note-body">{profile.googleConnectedEmail}</span>
              </div>
              {googleValido === false && (
                <>
                  <span className="settings-error">Google non dà più l'accesso alla posta (permesso scaduto o revocato): finché non ricolleghi, niente riepilogo della posta né avvisi.</span>
                  <a className="settings-backup-btn" href="/api/auth/google/start" style={{ display: "inline-block", textDecoration: "none", textAlign: "center" }}>Ricollega Gmail</a>
                </>
              )}
              <div className="settings-toggle-list">
                <label className="settings-toggle">
                  <div>
                    <span className="settings-toggle-label">
                      Avvisami
                      <InfoButton label='Avvisami' text={`${APP.nome} controlla la posta e ti manda una notifica quando trova un'email che sembra una conferma d'acquisto biglietti.`} />
                    </span>
                  </div>
                  <input type="checkbox" checked={Boolean(profile.ticketAlertsEnabled)} onChange={handleToggleTicketAlerts} />
                </label>
              </div>
              <label className="settings-field">
                <span>Filtro (evento/artista, opzionale)</span>
                <input
                  type="text"
                  value={ticketQueryDraft}
                  placeholder="es. Bruce Springsteen"
                  onChange={(e) => setTicketQueryDraft(e.target.value)}
                  onBlur={(e) => handleSaveTicketQuery(e.target.value)}
                />
              </label>
              <button type="button" className="settings-backup-btn" onClick={handleDisconnectGoogle} disabled={googleBusy}>
                {googleBusy ? "Disconnessione…" : "Disconnetti Gmail"}
              </button>
              <div className="settings-note">
                <span className="settings-note-body">Con lo stesso collegamento {APP.nome} può anche copiare i tuoi nuovi appuntamenti sul Google Calendar (permesso «crea eventi», niente di più). Se hai collegato Gmail prima di novembre 2026, scollega e ricollega per darglielo; serve anche che l'API di Google Calendar sia attiva nel tuo progetto Google Cloud.</span>
              </div>
            </>
          ) : (
            <>
              <div className="settings-note">
                <span className="settings-note-label">
                  Sola lettura
                  <InfoButton label="Sola lettura" text={`Collega la tua Gmail per farti avvisare con una notifica quando arriva un'email con i biglietti di un evento. ${APP.nome} può solo leggere, mai scrivere o cancellare.`} />
                </span>
              </div>
              <a className="settings-backup-btn" href="/api/auth/google/start" style={{ display: "inline-block", textDecoration: "none", textAlign: "center" }}>Collega Gmail</a>
            </>
          )}
        </div>
        )}
        {haFunzione("libero") && (
          <div className="card c6" id="card-settings-libero-alerts">
            <div className="card-head"><h3 className="card-title"><IconTicket className="settings-title-icon" aria-hidden="true" />Avvisi biglietti (Libero Mail)</h3></div>
            <div className="settings-note">
              <span className="settings-note-label">Sola lettura, via IMAP</span>
              <span className="settings-note-body">Legge la tua casella Libero Mail (utente e password impostati dal server, mai qui) e ti avvisa con una notifica quando trova un'email che sembra una conferma d'acquisto biglietti. {APP.nome} può solo leggere, mai scrivere o cancellare.</span>
            </div>
            <div className="settings-toggle-list">
              <label className="settings-toggle">
                <div><span className="settings-toggle-label">Avvisami</span></div>
                <input type="checkbox" checked={Boolean(profile?.liberoAlertsEnabled)} onChange={handleToggleLiberoAlerts} />
              </label>
            </div>
            <label className="settings-field">
              <span>Filtro (evento/artista, opzionale)</span>
              <input type="text" value={ticketQueryDraft} placeholder="es. Bruce Springsteen" onChange={(e) => setTicketQueryDraft(e.target.value)} onBlur={(e) => handleSaveTicketQuery(e.target.value)} />
            </label>
          </div>
        )}

        <div className="card c12" id="card-settings-link">
          <div className="card-head"><h3 className="card-title"><IconLink className="settings-title-icon" aria-hidden="true" />{APP.nome} collegati</h3></div>

          <div className="settings-link-section">
            {connectedLinks.map((l) => (
              <div className="settings-link-row" key={l.id}>
                <div className="settings-note">
                  <span className="settings-note-label">{l.peerName || `un altro ${APP.nome}`}</span>
                  <span className="settings-note-body">Un debito/credito o un appuntamento con questo nome si sincronizza in automatico con la sua istanza.</span>
                </div>
                <button type="button" className={`settings-backup-btn${dueTocchi.armato === `link-${l.id}` ? " in-conferma" : ""}`} onClick={() => handleUnlink(l)} disabled={linkBusy}>
                  {dueTocchi.armato === `link-${l.id}` ? "Scollega davvero?" : "Scollega"}
                </button>
              </div>
            ))}
            {connectedLinks.length === 0 && (
              <span className="dim" style={{ fontSize: "12px" }}>Nessun {APP.nome} collegato ancora</span>
            )}
          </div>

          <div className="settings-link-section">
            <div className="settings-note">
              <span className="settings-note-label">
                Genera un invito
                <InfoButton label="Genera un invito" text={`Un PIN a 6 cifre, valido una volta sola — mandalo all'altra persona insieme al tuo indirizzo (fuori da qui: messaggio, di persona…). Se ne puoi generare quanti ne servono, uno per ogni ${APP.nome} a cui vuoi collegarti.`} />
              </span>
            </div>
            <button type="button" className="settings-backup-btn" onClick={handleGenerateInvite} disabled={linkBusy}>
              {linkBusy ? "…" : "Genera invito"}
            </button>
            {invite && (
              <div className="settings-note-list">
                <div className="settings-note">
                  <span className="settings-note-label">Il tuo indirizzo</span>
                  <input readOnly className="settings-link-input" value={invite.url} onFocus={(e) => e.target.select()} />
                </div>
                <div className="settings-note">
                  <span className="settings-note-label">Il PIN</span>
                  <input readOnly className="settings-link-input settings-pin-input" value={invite.code} onFocus={(e) => e.target.select()} />
                </div>
              </div>
            )}
          </div>

          <div className="settings-link-section">
            <div className="settings-note">
              <span className="settings-note-label">Oppure collegati a un'altra istanza</span>
            </div>
            <div className="settings-pair-row">
              <input
                type="text"
                className="settings-link-input"
                placeholder="Il suo indirizzo (es. https://profilo2-….vercel.app)"
                value={pasteUrl}
                onChange={(e) => setPasteUrl(e.target.value)}
              />
              <div className="settings-pair-inline">
                <input
                  type="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  className="settings-link-input"
                  placeholder="Il suo PIN"
                  value={pasteCode}
                  onChange={(e) => setPasteCode(e.target.value)}
                />
                <button type="button" className="settings-backup-btn" onClick={handleAcceptCode} disabled={linkBusy || !pasteUrl.trim() || !pasteCode.trim()}>
                  Collega
                </button>
              </div>
            </div>
            {linkError && <span className="settings-error">{linkError}</span>}
          </div>
        </div>

        {haFunzione("restoo") && (
        <div className="card c12" id="card-settings-restaurants">
          <div className="card-head"><h3 className="card-title"><IconCalendar className="settings-title-icon" aria-hidden="true" />Ristoranti e prenotazioni</h3></div>
          <div className="settings-link-section">
            <div className="settings-note">
              <span className="settings-note-label">
                Solo per i ristoranti registrati qui
                <InfoButton
                  label="Solo per i ristoranti registrati qui"
                  text={`Catturando "prenota da [nome] venerdì alle 20 per 4" ${APP.nome} ti prepara la prenotazione. Con il numero di telefono del locale compaiono due tasti: "Scrivi su WhatsApp" (messaggio già scritto, premi tu invia) e "Chiama". Con il link della pagina myrestoo.net (sulla scheda Google Maps, sotto "Prenota un tavolo") ${APP.nome} può anche prenotare da solo, ma solo dopo il tuo sì. Per i locali non registrati restano i link da aprire a mano.`}
                />
              </span>
            </div>
            {restaurants.map((r) => (
              <div className="settings-link-row" key={r.id}>
                <div className="settings-note">
                  <span className="settings-note-label">{r.name}</span>
                  <span className="settings-note-body">{[r.phone, r.restooUrl].filter(Boolean).join(" · ")}</span>
                </div>
                <button type="button" className={`settings-backup-btn${dueTocchi.armato === `rist-${r.id}` ? " in-conferma" : ""}`} onClick={() => handleDeleteRestaurant(r.id)} disabled={restaurantBusy}>
                  {dueTocchi.armato === `rist-${r.id}` ? "Rimuovi davvero?" : "Rimuovi"}
                </button>
              </div>
            ))}
            {restaurants.length === 0 && <span className="dim" style={{ fontSize: "12px" }}>Nessun ristorante registrato ancora</span>}
          </div>
          <div className="settings-link-section">
            <form className="settings-pair-row" onSubmit={handleAddRestaurant}>
              <input
                type="text"
                className="settings-link-input"
                placeholder={`Nome del locale (come lo detti a ${APP.nome})`}
                value={newRestaurantName}
                onChange={(e) => setNewRestaurantName(e.target.value)}
              />
              <input
                type="tel"
                className="settings-link-input"
                placeholder="Telefono del locale (es. 06 1234567)"
                value={newRestaurantPhone}
                onChange={(e) => setNewRestaurantPhone(e.target.value)}
              />
              <div className="settings-pair-inline">
                <input
                  type="url"
                  className="settings-link-input"
                  placeholder="Link Restoo (facoltativo)"
                  value={newRestaurantUrl}
                  onChange={(e) => setNewRestaurantUrl(e.target.value)}
                />
                <button type="submit" className="settings-backup-btn" disabled={restaurantBusy || !newRestaurantName.trim() || (!newRestaurantUrl.trim() && !newRestaurantPhone.trim())}>
                  Aggiungi
                </button>
              </div>
            </form>
            {restaurantError && <span className="settings-error">{restaurantError}</span>}
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
