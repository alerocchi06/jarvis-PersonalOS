// Il weekend di gara in sessioni: prove libere, qualifiche, sprint, gara — con l'istante di ognuna.
// jolpica-f1 le dà dentro la gara (FirstPractice, Qualifying...). Qui la parte pura: trasformarle in
// un elenco ordinato e dire quali sono già passate e qual è la prossima. Niente rete, niente orologio.
const NOMI = [
  ["FirstPractice", "Prove libere 1"],
  ["SecondPractice", "Prove libere 2"],
  ["ThirdPractice", "Prove libere 3"],
  ["SprintQualifying", "Qualifiche sprint"],
  ["SprintShootout", "Qualifiche sprint"],
  ["Sprint", "Sprint"],
  ["Qualifying", "Qualifiche"],
];

// `r`: una gara come la manda jolpica (con date/time e gli oggetti delle sessioni).
export function costruisciSessioni(r) {
  const out = [];
  for (const [chiave, nome] of NOMI) {
    const s = r?.[chiave];
    if (s?.date) out.push({ chiave, nome, quando: `${s.date}T${s.time || "12:00:00Z"}` });
  }
  if (r?.date) out.push({ chiave: "Race", nome: "Gara", quando: `${r.date}T${r.time || "14:00:00Z"}` });
  return out.sort((a, b) => Date.parse(a.quando) - Date.parse(b.quando));
}

// Aggiunge a ogni sessione `stato`: "fatta" | "prossima" | "dopo". `adesso` in millisecondi.
export function statoSessioni(sessioni, adesso) {
  let trovata = false;
  return (sessioni || []).map((s) => {
    const passata = Date.parse(s.quando) + 2 * 3600000 < adesso;   // una sessione dura circa un'ora: dopo due è finita
    if (passata) return { ...s, stato: "fatta" };
    if (!trovata) { trovata = true; return { ...s, stato: "prossima" }; }
    return { ...s, stato: "dopo" };
  });
}

// Le sessioni raggruppate per giorno (chiave AAAA-MM-GG nel fuso indicato), nell'ordine del weekend.
export function perGiorno(sessioni, tz = "Europe/Rome") {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz });
  const giorni = [];
  for (const s of sessioni || []) {
    const k = fmt.format(new Date(s.quando));
    let g = giorni.find((x) => x.giorno === k);
    if (!g) { g = { giorno: k, sessioni: [] }; giorni.push(g); }
    g.sessioni.push(s);
  }
  return giorni;
}
