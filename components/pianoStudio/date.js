// Date e nomi dei giorni del piano di studio (componenti in components/pianoStudio/ e components/PianoStudioCard.js).
export const DAY_SHORT = ["L", "M", "M", "G", "V", "S", "D"];
export const DAY_NAMES = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
export const wd = (key) => (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7;
export const shortDate = (key) => new Date(`${key}T12:00:00`).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
export const giornoPiu = (key, n) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const lunedi = (key) => giornoPiu(key, -wd(key));
export const giornoCorto = (key) => new Date(`${key}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", timeZone: "UTC" });
