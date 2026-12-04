"use client";

import Ico from "./Ico";
import { PersonField, TaskCard } from "./crmParts";
import { buildWhatsAppUrl } from "@/lib/booking";
import { birthdayLabel, daysUntilBirthday, fmtSilence, groupByPerson, lastActivityByPerson } from "@/lib/crmHelpers";
import { fraseContatto } from "@/lib/messaggiMac";

// La vista «Persona» della pagina Task: i task raggruppati per persona, con l'ultima attività e il compleanno. Solo la parte che si vede: stato e azioni restano in components/ScreenCRM.js e arrivano come props
// (spostata il 4 dic 2026, step "spezzare la pagina Task": il file era di 1.290 righe).
export default function TaskVistaPersone({ completeById, highlightedPerson, people, saveBirthday, savePhone, setSelectedId, skipById, tasks, visibleTasks }) {
  return (
    <>
      <div className="view-fade-in" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        {/* Prossimi compleanni (entro 60 giorni) in cima alla vista per
            persona: un colpo d'occhio invece di scorrere ogni nome. */}
        {(() => {
          const upcoming = people
            .filter((p) => p.birthday)
            .map((p) => ({ ...p, days: daysUntilBirthday(p.birthday) }))
            .filter((p) => p.days != null && p.days <= 60)
            .sort((a, b) => a.days - b.days);
          if (upcoming.length === 0) return null;
          return (
            <div className="crm-birthdays">
              <span className="crm-birthdays-label"><Ico name="cake" emoji="🎂" /> Prossimi compleanni</span>
              {upcoming.map((p) => (
                <span key={p.name} className={`crm-birthday${p.days === 0 ? " today" : p.days <= 7 ? " soon" : ""}`}>
                  {p.name} · {p.days === 0 ? "oggi!" : p.days === 1 ? "domani" : `tra ${p.days} giorni`}
                </span>
              ))}
            </div>
          );
        })()}
        {(() => {
          const activity = lastActivityByPerson(tasks);
          // Da chi non senti da più tempo a chi hai sentito ieri — "—"
          // (nessuna persona assegnata) resta sempre in fondo.
          const groups = groupByPerson(visibleTasks).sort((a, b) => {
            if (a[0] === "—") return 1;
            if (b[0] === "—") return -1;
            const aTs = activity.get(a[0]) || "";
            const bTs = activity.get(b[0]) || "";
            return aTs.localeCompare(bTs);
          });
          return groups.map(([person, items]) => {
            const p = person !== "—" ? people.find((x) => x.name === person) : null;
            const birthdayToday = p?.birthday && daysUntilBirthday(p.birthday) === 0;
            return (
            <div key={person} className={person === highlightedPerson ? "crm-person-highlight" : undefined}>
              <div className="kanban-col-title" style={{ marginBottom: "8px" }}>
                {person}
                {person !== "—" && activity.get(person) && (
                  <span className="dim" style={{ fontWeight: 400, fontSize: "11px" }}> — ultima attività {fmtSilence(activity.get(person))}</span>
                )}
                {person !== "—" && (
                  <PersonField
                    name={person}
                    value={p?.birthday}
                    onSave={saveBirthday}
                    type="date"
                    icon={<Ico name="cake" emoji="🎂" />}
                    addLabel="+ compleanno"
                    editTitle="Cambia il compleanno"
                    format={birthdayLabel}
                  />
                )}
                {person !== "—" && (
                  <PersonField
                    name={person}
                    value={p?.phone}
                    onSave={savePhone}
                    type="tel"
                    placeholder="+39 333 1234567"
                    icon={<Ico name="phone" emoji="📱" />}
                    addLabel="+ telefono"
                    editTitle="Cambia il numero"
                  />
                )}
                {person !== "—" && p?.messaggi && (
                  <span className="dim" style={{ fontWeight: 400, fontSize: "11px", marginLeft: "8px" }} title="Dai Messaggi del tuo Mac: solo orari e numeri, mai il testo">💬 {fraseContatto(p.messaggi)}</span>
                )}
                {birthdayToday && p?.phone && (
                  <a
                    className="crm-birthday-wa"
                    href={buildWhatsAppUrl(p.phone, `Buon compleanno ${person}! 🎉`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    🎉 Auguri
                  </a>
                )}
              </div>
              <div className="kanban" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
                {items.map((t) => (
                  <TaskCard key={t.id} t={t} hide={["persona"]} onClick={setSelectedId} onComplete={completeById} onSkip={skipById} allTasks={tasks} />
                ))}
              </div>
            </div>
            );
          });
        })()}
        {visibleTasks.length === 0 && <span className="dim">Nessun elemento</span>}
      </div>
    </>
  );
}
