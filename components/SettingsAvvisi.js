"use client";

import CardAutomazioni from "./CardAutomazioni";
import CardIncarichi from "./CardIncarichi";
import InfoButton from "./InfoButton";
import { IconBell, IconBolt, IconSun } from "./icons";
import { APP, haFunzione } from "@/lib/app";

// La sezione «Avvisi» delle Impostazioni. Solo la parte che si vede: stato e azioni restano in components/ScreenSettings.js
// e arrivano qui come props (spostata il 4 dic 2026, step "spezzare le Impostazioni": il file era di 1.530 righe).
export default function SettingsAvvisi({ active, cat, handleDisablePush, handleEnablePush, handleToggleMealReminders, handleToggleMedicineReminders, handleToggleMorningBriefing, handleToggleVacation, handleToggleWeeklySummary, handleToggleWeightReminder, handleVacationUntilChange, isMobile, profile, pushError, pushStatus, searching }) {
  return (
    <div className="settings-cat" hidden={!searching && cat !== "avvisi"}>
      <div className="grid">
        <div className="card c6" id="card-settings-notifications">
          <div className="card-head"><h3 className="card-title"><IconBell className="settings-title-icon" aria-hidden="true" />Notifiche</h3></div>
          <div className="settings-note-list">
            <div className="settings-note">
              <span className="settings-note-label">
                Notifiche push
                <InfoButton
                  label="Notifiche push"
                  text={`Al posto dei messaggi che ${APP.nome} mandava su Telegram — riepilogo mattutino, promemoria, biglietti, tutto qui invece che in un'altra app. Restano sul dispositivo dove le attivi: da telefono e computer separatamente, se li usi entrambi.`}
                />
              </span>
            </div>
            {pushStatus === "unsupported" && (
              <span className="settings-error">Questo browser non supporta le notifiche push.</span>
            )}
            {pushStatus === "denied" && (
              <span className="settings-error">Permesso negato — va riattivato dalle impostazioni del browser/telefono per questo sito.</span>
            )}
            {(pushStatus === "unsubscribed" || pushStatus === "asking") && (
              <button type="button" className="settings-backup-btn" onClick={handleEnablePush} disabled={pushStatus === "asking"}>
                {pushStatus === "asking" ? "Attivo…" : "Attiva notifiche"}
              </button>
            )}
            {pushStatus === "subscribed" && (
              <>
                <span className="settings-saved">Notifiche attive su questo dispositivo ✓</span>
                <button type="button" className="settings-backup-btn" onClick={handleDisablePush}>Disattiva</button>
              </>
            )}
            {pushError && <span className="settings-error">{pushError}</span>}
          </div>
        </div>

        <div className="card c6" id="card-settings-automations">
          <div className="card-head"><h3 className="card-title"><IconBolt className="settings-title-icon" aria-hidden="true" />Automazioni</h3></div>
          <div className="settings-toggle-list">
            <label className="settings-toggle">
              <div>
                <span className="settings-toggle-label">
                  Riepilogo mattutino
                  <InfoButton label='Riepilogo mattutino' text={'Una notifica ogni mattina con impegni, task e obiettivi della settimana.'} />
                </span>
              </div>
              <input
                type="checkbox"
                checked={profile?.morningBriefingEnabled !== false}
                onChange={handleToggleMorningBriefing}
              />
            </label>
            <label className="settings-toggle">
              <div>
                <span className="settings-toggle-label">
                  Riepilogo settimanale
                  <InfoButton label='Riepilogo settimanale' text={'Ogni lunedì, dentro il riepilogo mattutino: quanti task hai chiuso, quanto hai speso e la tua striscia di abitudini nella settimana appena passata.'} />
                </span>
              </div>
              <input
                type="checkbox"
                checked={profile?.weeklySummaryEnabled !== false}
                onChange={handleToggleWeeklySummary}
              />
            </label>
            <label className="settings-toggle">
              <div>
                <span className="settings-toggle-label">
                  Promemoria peso del sabato
                  <InfoButton label='Promemoria peso del sabato' text={`Una notifica ogni sabato mattina che ricorda di mandare il peso al medico — il pulsante vero resta in Salute, ${APP.nome} non lo manda da sola.`} />
                </span>
              </div>
              <input
                type="checkbox"
                checked={profile?.weightReminderEnabled !== false}
                onChange={handleToggleWeightReminder}
              />
            </label>
            <label className="settings-toggle">
              <div>
                <span className="settings-toggle-label">
                  Promemoria medicine
                  <InfoButton label='Promemoria medicine' text={'Una notifica in mattinata, primo pomeriggio e sera se un farmaco della tua dieta non risulta ancora segnato come preso in quella fascia.'} />
                </span>
              </div>
              <input
                type="checkbox"
                checked={profile?.medicineRemindersEnabled !== false}
                onChange={handleToggleMedicineReminders}
              />
            </label>
            <label className="settings-toggle">
              <div>
                <span className="settings-toggle-label">
                  Promemoria pasti
                  <InfoButton label='Promemoria pasti' text={'Un avviso per ogni pasto della tua dieta (colazione, spuntini, pranzo, cena) se non risulta ancora registrato nulla nella sua fascia oraria.'} />
                </span>
              </div>
              <input
                type="checkbox"
                checked={profile?.mealRemindersEnabled !== false}
                onChange={handleToggleMealReminders}
              />
            </label>
          </div>
        </div>

        {/* Su desktop "Incarichi" vive nella colonna a sinistra (vedi
            TopBar.js) — qui resta solo su telefono, dove quella colonna
            non esiste. isMobile parte da null finché il browser non ha
            deciso: niente card (e niente sue fetch) finché non lo sa
            per certo, né qui né lì, per non montarla due volte. */}
        {isMobile === true && haFunzione("incarichi") && <CardIncarichi />}

        <div className="card c6" id="card-settings-vacation">
          <div className="card-head"><h3 className="card-title"><IconSun className="settings-title-icon" aria-hidden="true" />Modalità vacanza</h3></div>
          <div className="settings-toggle-list">
            <label className="settings-toggle">
              <div>
                <span className="settings-toggle-label">
                  In pausa
                  <InfoButton label='In pausa' text={'Mette in pausa l\'obiettivo calorico in Nutrizione, senza doverlo spegnere a mano.'} />
                </span>
              </div>
              <input type="checkbox" checked={Boolean(profile?.vacationMode)} onChange={handleToggleVacation} />
            </label>
            {profile?.vacationMode && (
              <label className="settings-field">
                <span>Fino al (opzionale)</span>
                <input
                  type="date"
                  value={profile?.vacationUntil || ""}
                  onChange={(e) => handleVacationUntilChange(e.target.value)}
                />
              </label>
            )}
          </div>
        </div>

        {haFunzione("automazioni") && <CardAutomazioni active={active} />}
      </div>
    </div>
  );
}
