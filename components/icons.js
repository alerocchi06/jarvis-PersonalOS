// Piccole icone a tratto, coerenti con lo stile di CaptureBar (stroke,
// currentColor, angoli arrotondati) — un set unico riusato sia nella
// tabbar mobile sia nelle intestazioni delle schede, così lo stesso
// simbolo significa sempre la stessa cosa in tutta l'app.

const base = {
  width: 15,
  height: 15,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

export function IconCalendar(props) {
  return (
    <svg {...base} {...props}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <line x1="8" y1="3" x2="8" y2="7" />
      <line x1="16" y1="3" x2="16" y2="7" />
    </svg>
  );
}

export function IconHeart(props) {
  return (
    <svg {...base} {...props}>
      <path d="M12 20.5s-7.5-4.6-10-9.3C.6 8 1.8 4.5 5 3.4c2-.7 4 0 5.3 1.7l1.7 2.1 1.7-2.1C15 3.3 17 2.6 19 3.4c3.2 1.1 4.4 4.6 3 7.8-2.5 4.7-10 9.3-10 9.3z" />
    </svg>
  );
}

export function IconRepeat(props) {
  return (
    <svg {...base} {...props}>
      <path d="M17 2l4 4-4 4" />
      <path d="M3 11V9a4 4 0 0 1 4-4h14" />
      <path d="M7 22l-4-4 4-4" />
      <path d="M21 13v2a4 4 0 0 1-4 4H3" />
    </svg>
  );
}

export function IconFork(props) {
  return (
    <svg {...base} {...props}>
      <path d="M7 2v8a2 2 0 0 0 2 2v10" />
      <path d="M7 2v6M11 2v6" />
      <path d="M17 2c-2 1-3 3-3 6s1 4 3 5v9" />
    </svg>
  );
}

export function IconHandshake(props) {
  return (
    <svg {...base} {...props}>
      <path d="M2 12l5-4 4 3 3-3 5 4" />
      <path d="M2 12v5l4 3" />
      <path d="M22 12v5l-4 3" />
      <path d="M9 15l2 2 2-2" />
    </svg>
  );
}

export function IconReceipt(props) {
  return (
    <svg {...base} {...props}>
      <path d="M6 2h12v19l-3-2-3 2-3-2-3 2V2z" />
      <line x1="9" y1="7" x2="15" y2="7" />
      <line x1="9" y1="11" x2="15" y2="11" />
    </svg>
  );
}

export function IconTarget(props) {
  return (
    <svg {...base} {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </svg>
  );
}

export function IconPulse(props) {
  return (
    <svg {...base} {...props}>
      <polyline points="2 13 7 13 9 8 13 18 16 13 22 13" />
    </svg>
  );
}

export function IconFootprints(props) {
  return (
    <svg {...base} {...props}>
      <ellipse cx="8" cy="6.5" rx="2.3" ry="3.3" transform="rotate(-18 8 6.5)" />
      <ellipse cx="16.5" cy="14.5" rx="2.3" ry="3.3" transform="rotate(18 16.5 14.5)" />
      <path d="M6 10.3c-.3 1.2-.9 1.7-1.5 2" />
      <path d="M18.5 18.3c.3 1.2.9 1.7 1.5 2" />
    </svg>
  );
}

export function IconScale(props) {
  return (
    <svg {...base} {...props}>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="12" cy="12" r="4" />
      <line x1="12" y1="12" x2="14.3" y2="9.7" />
    </svg>
  );
}

export function IconBolt(props) {
  return (
    <svg {...base} {...props}>
      <path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z" />
    </svg>
  );
}

// Bandiera a scacchi, per la scheda F1 — nessuna icona di corsa già in
// uso altrove, ne serviva una dedicata.
export function IconFlag(props) {
  return (
    <svg {...base} {...props}>
      <path d="M5 21V4" />
      <path d="M5 4h6l1 2h7l-2 4 2 4h-7l-1-2H5" />
    </svg>
  );
}

export function IconCheck(props) {
  return (
    <svg {...base} {...props}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export function IconChevronDown(props) {
  return (
    <svg {...base} {...props}>
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

export function IconCamera(props) {
  return (
    <svg {...base} {...props}>
      <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
      <circle cx="12" cy="14" r="3.5" />
    </svg>
  );
}

export function IconDroplet(props) {
  return (
    <svg {...base} {...props}>
      <path d="M12 2.5c3.5 4.6 6.5 8.6 6.5 12.3a6.5 6.5 0 0 1-13 0c0-3.7 3-7.7 6.5-12.3z" />
    </svg>
  );
}

export function IconDumbbell(props) {
  return (
    <svg {...base} {...props}>
      <path d="M4 9v6M2.5 10.5v3" />
      <path d="M20 9v6M21.5 10.5v3" />
      <line x1="7" y1="12" x2="17" y2="12" />
      <path d="M6 7v10M18 7v10" />
    </svg>
  );
}

export function IconBook(props) {
  return (
    <svg {...base} {...props}>
      <path d="M4 5.5C4 4.7 4.7 4 5.5 4H12v16H5.5A1.5 1.5 0 0 1 4 18.5z" />
      <path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H12v16h6.5a1.5 1.5 0 0 0 1.5-1.5z" />
    </svg>
  );
}

export function IconMoon(props) {
  return (
    <svg {...base} {...props}>
      <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5z" />
    </svg>
  );
}

export function IconLeaf(props) {
  return (
    <svg {...base} {...props}>
      <path d="M5 20c9 0 14-5 14-14V4h-2C8 4 5 9 5 18z" />
      <path d="M5 20c2.5-4 5.5-7 10-10" />
    </svg>
  );
}

export function IconPill(props) {
  return (
    <svg {...base} {...props}>
      <rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-30 12 12)" />
      <line x1="12" y1="8" x2="8.7" y2="13.8" />
    </svg>
  );
}

export function IconTooth(props) {
  return (
    <svg {...base} {...props}>
      <path d="M12 3c-2.2 0-3.3 1.2-4.5 1.2C5.8 4.2 4 5.7 4 8.5c0 2 .8 3 1.2 5 .4 2 .8 6.5 2.3 6.5 1.3 0 1-4 1.8-5.5.4-.8.9-1 1.7-1s1.3.2 1.7 1c.8 1.5.5 5.5 1.8 5.5 1.5 0 1.9-4.5 2.3-6.5.4-2 1.2-3 1.2-5 0-2.8-1.8-4.3-3.5-4.3C15.3 4.2 14.2 3 12 3z" />
    </svg>
  );
}

export function IconSearch(props) {
  return (
    <svg {...base} {...props}>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

export function IconSettings(props) {
  return (
    <svg {...base} {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

// Occhio aperto/barrato per la modalità silenziosa (TopBar) — prima erano
// due emoji (👁 / 🙈): a colori, di dimensione diversa a seconda del
// sistema, accanto all'ingranaggio a tratto. Ora stesso disegno delle
// altre icone della barra.
export function IconEye(props) {
  return (
    <svg {...base} {...props}>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function IconEyeOff(props) {
  return (
    <svg {...base} {...props}>
      <path d="M9.9 5.2A9.6 9.6 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-2.6 3.5" />
      <path d="M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a9.4 9.4 0 0 0 5.4-1.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  );
}

export function IconTrendUp(props) {
  return (
    <svg {...base} {...props}>
      <polyline points="3 17 9 11 13 15 21 6" />
      <polyline points="15 6 21 6 21 12" />
    </svg>
  );
}

export function IconTrophy(props) {
  return (
    <svg {...base} {...props}>
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <path d="M7 5H4a1 1 0 0 0-1 1c0 2.5 1.5 4 4 4.3" />
      <path d="M17 5h3a1 1 0 0 1 1 1c0 2.5-1.5 4-4 4.3" />
      <line x1="12" y1="14" x2="12" y2="18" />
      <line x1="8" y1="21" x2="16" y2="21" />
      <line x1="9" y1="18" x2="15" y2="18" />
    </svg>
  );
}

export function IconHome(props) {
  return (
    <svg {...base} {...props}>
      <path d="m3 11 9-8 9 8" />
      <path d="M5 10v10a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V10" />
    </svg>
  );
}

export function IconList(props) {
  return (
    <svg {...base} {...props}>
      <line x1="9" y1="6" x2="20" y2="6" />
      <line x1="9" y1="12" x2="20" y2="12" />
      <line x1="9" y1="18" x2="20" y2="18" />
      <path d="m4 6 1 1 2-2" />
      <path d="m4 12 1 1 2-2" />
      <path d="m4 18 1 1 2-2" />
    </svg>
  );
}

export function IconClipboardCheck(props) {
  return (
    <svg {...base} {...props}>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1" />
      <path d="m9 13 2 2 4-4" />
    </svg>
  );
}

// Un'icona diversa per tipo di abitudine invece della stessa spunta
// generica per tutte — indovinata dal nome che l'utente ha scritto lui
// stesso (Parte 5.3). Corrispondenza per parola chiave, non un elenco
// fisso: nomi non previsti restano sul segno ripetuto di sempre, non
// rompono niente.
const HABIT_ICON_RULES = [
  [/\b(acqua|bere|idrat)/i, IconDroplet],
  [/\b(allenament|palestra|pesi|ginnastic)/i, IconDumbbell],
  [/\b(cors|corri|camminat|cammina|passi|passeggiat)/i, IconFootprints],
  [/\b(lettur|libr|legger)/i, IconBook],
  [/\b(sonn|dormi|nanna)/i, IconMoon],
  [/\b(meditaz|medita|respir|yoga)/i, IconLeaf],
  [/\b(vitamin|farmac|medicin|pillol|integrator)/i, IconPill],
  [/\b(pes[ao]|bilanci)/i, IconScale],
  [/\b(apparecchi|dent|dente|denti)/i, IconTooth],
];

export function iconForHabit(name) {
  const match = HABIT_ICON_RULES.find(([pattern]) => pattern.test(name || ""));
  return match ? match[1] : IconRepeat;
}

// ---- Icone aggiunte per l'aspetto Nuovo: sostituiscono le emoji più in
// vista (vedi components/Ico.js), stesso tratto delle altre qui sopra.
export function IconFlame(props) {
  return (
    <svg {...base} {...props}>
      <path d="M12 22c4 0 7-2.8 7-6.7 0-2.7-1.4-5-3.3-6.8-.3 1.6-1.2 2.8-2.4 3.3.5-3.5-1.3-6.9-4.3-8.8.1 3.2-1.6 5.3-3.1 7.2C4.9 11.6 5 13 5 15.3 5 19.2 8 22 12 22z" />
    </svg>
  );
}

export function IconClock(props) {
  return (
    <svg {...base} {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function IconCap(props) {
  return (
    <svg {...base} {...props}>
      <path d="M2 9.5 12 5l10 4.5L12 14z" />
      <path d="M6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5" />
      <path d="M22 9.5V15" />
    </svg>
  );
}

export function IconPin(props) {
  return (
    <svg {...base} {...props}>
      <path d="M12 21s-7-6.1-7-11.4a7 7 0 0 1 14 0C19 14.9 12 21 12 21z" />
      <circle cx="12" cy="9.6" r="2.4" />
    </svg>
  );
}

export function IconSparkles(props) {
  return (
    <svg {...base} {...props}>
      <path d="M11 3.5 12.7 8l4.5 1.7-4.5 1.7L11 16l-1.7-4.6L4.8 9.7 9.3 8z" />
      <path d="M18.5 14.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
    </svg>
  );
}

export function IconSnowflake(props) {
  return (
    <svg {...base} {...props}>
      <path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7" />
      <path d="m9 4 3 2.5L15 4M9 20l3-2.5 3 2.5" />
    </svg>
  );
}

export function IconHistory(props) {
  return (
    <svg {...base} {...props}>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" />
      <path d="M3 4v4.5h4.5" />
      <path d="M12 8v4.5l3 1.8" />
    </svg>
  );
}

export function IconUmbrella(props) {
  return (
    <svg {...base} {...props}>
      <path d="M21.5 12a9.5 9.5 0 0 0-19 0z" />
      <path d="M12 12v6.5a2 2 0 0 0 4 0" />
    </svg>
  );
}

export function IconShield(props) {
  return (
    <svg {...base} {...props}>
      <path d="M12 21.5s7.5-3.6 7.5-9.4V5.3L12 2.5 4.5 5.3v6.8c0 5.8 7.5 9.4 7.5 9.4z" />
    </svg>
  );
}

export function IconBarChart(props) {
  return (
    <svg {...base} {...props}>
      <path d="M3 20.5h18" />
      <path d="M6.5 17v-5M12 17V6M17.5 17v-8" />
    </svg>
  );
}

export function IconCake(props) {
  return (
    <svg {...base} {...props}>
      <path d="M4 21v-7.5A1.5 1.5 0 0 1 5.5 12h13a1.5 1.5 0 0 1 1.5 1.5V21" />
      <path d="M4 16.5c1.3 0 1.3 1 2.7 1s1.3-1 2.6-1 1.4 1 2.7 1 1.3-1 2.7-1 1.3 1 2.6 1 1.4-1 2.7-1" />
      <path d="M2.5 21h19M12 12V8.5" />
      <path d="M12 6.5c.9 0 1.3-.7 1.3-1.4 0-.9-1.3-2.6-1.3-2.6s-1.3 1.7-1.3 2.6c0 .7.4 1.4 1.3 1.4z" />
    </svg>
  );
}

export function IconLink(props) {
  return (
    <svg {...base} {...props}>
      <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L11.6 6" />
      <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.6-1.6" />
    </svg>
  );
}

export function IconChecklist(props) {
  return (
    <svg {...base} {...props}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <path d="m8 12 2.8 2.8L16.5 9" />
    </svg>
  );
}

export function IconNote(props) {
  return (
    <svg {...base} {...props}>
      <path d="M20.5 12a8 8 0 0 1-11.7 7.1L3.5 20.5l1.4-5A8 8 0 1 1 20.5 12z" />
    </svg>
  );
}

export function IconPhone(props) {
  return (
    <svg {...base} {...props}>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M11 18.5h2" />
    </svg>
  );
}

export function IconUser(props) {
  return (
    <svg {...base} {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7" />
    </svg>
  );
}

export function IconPalette(props) {
  return (
    <svg {...base} {...props}>
      <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.8-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z" />
      <circle cx="7.5" cy="11" r="1" />
      <circle cx="10" cy="7" r="1" />
      <circle cx="15" cy="7.5" r="1" />
    </svg>
  );
}

export function IconSun(props) {
  return (
    <svg {...base} {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

export function IconTicket(props) {
  return (
    <svg {...base} {...props}>
      <path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z" />
      <path d="M14 6v12" strokeDasharray="2 2" />
    </svg>
  );
}

export function IconDatabase(props) {
  return (
    <svg {...base} {...props}>
      <ellipse cx="12" cy="5.5" rx="7.5" ry="2.8" />
      <path d="M4.5 5.5v13c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-13" />
      <path d="M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8" />
    </svg>
  );
}

// La voce di Jarvis (lib/speech.js) — stesso set a tratto, nessuna emoji
// coinvolta: bottone nuovo, non una sostituzione, quindi niente doppio
// binario emoji/icona da gestire in components/Ico.js.
export function IconVolume(props) {
  return (
    <svg {...base} {...props}>
      <path d="M4 9v6h4l5 4V5L8 9H4z" />
      <path d="M16.5 8.5a5 5 0 0 1 0 7" />
      <path d="M19 6a8.5 8.5 0 0 1 0 12" />
    </svg>
  );
}

export function IconVolumeOff(props) {
  return (
    <svg {...base} {...props}>
      <path d="M4 9v6h4l5 4V5L8 9H4z" />
      <line x1="16" y1="9" x2="22" y2="15" />
      <line x1="22" y1="9" x2="16" y2="15" />
    </svg>
  );
}

// La pagina News: un giornale piegato.
export function IconNews(props) {
  return (
    <svg {...base} {...props}>
      <path d="M5 4h11a2 2 0 0 1 2 2v13a1 1 0 0 0 1 1H6a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1z" />
      <path d="M18 9h2a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2" />
      <path d="M8 8h6M8 12h6M8 16h4" />
    </svg>
  );
}

// Le notifiche push (lib/pushClient.js), al posto degli avvisi Telegram.
export function IconBell(props) {
  return (
    <svg {...base} {...props}>
      <path d="M6 8a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6z" />
      <path d="M10 21a2 2 0 0 0 4 0" />
    </svg>
  );
}

// I collegamenti esterni in Impostazioni (Supabase, Vercel, le API...).
export function IconPlug(props) {
  return (
    <svg {...base} {...props}>
      <path d="M9 3v5M15 3v5" />
      <path d="M6 8h12v3a6 6 0 0 1-12 0V8z" />
      <path d="M12 17v4" />
    </svg>
  );
}

// Apre in una scheda nuova — accanto ai collegamenti esterni.
export function IconExternalLink(props) {
  return (
    <svg {...base} {...props}>
      <path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" />
      <path d="M14 3h7v7" />
      <path d="M21 3 10 14" />
    </svg>
  );
}

// Il portafoglio (5 dic 2026, nuova struttura): l'icona di Soldi nella barra, come nel prototipo.
export function IconWallet(props) {
  return (
    <svg {...base} {...props}>
      <rect x="3" y="6" width="18" height="13" rx="2.5" />
      <path d="M3 10h18" />
      <path d="M16.5 14.5h1.5" />
    </svg>
  );
}

// La cartella (5 dic 2026, nuova struttura): la riga "Progetti" delle liste di Task, come nel prototipo.
export function IconFolder(props) {
  return (
    <svg {...base} {...props}>
      <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
    </svg>
  );
}
