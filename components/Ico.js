import {
  IconTarget, IconFlame, IconTrophy, IconClock, IconBook, IconUmbrella, IconCalendar,
  IconCap, IconRepeat, IconPin, IconSparkles, IconSnowflake, IconHistory, IconDumbbell,
  IconShield, IconBarChart, IconDroplet, IconCake, IconLink, IconChecklist, IconNote, IconPhone,
  IconCheck, IconReceipt, IconHandshake,
} from "./icons";

// Un'emoji che diventa un'icona a tratto. Se per quel nome non c'è
// un'icona resta l'emoji; altrimenti nel DOM c'è solo l'icona.
const ICONS = {
  target: IconTarget, flame: IconFlame, trophy: IconTrophy, clock: IconClock, book: IconBook,
  umbrella: IconUmbrella, calendar: IconCalendar, cap: IconCap, repeat: IconRepeat, pin: IconPin,
  sparkles: IconSparkles, snowflake: IconSnowflake, history: IconHistory, dumbbell: IconDumbbell,
  shield: IconShield, chart: IconBarChart, droplet: IconDroplet, cake: IconCake, link: IconLink,
  checklist: IconChecklist, note: IconNote, phone: IconPhone, check: IconCheck, receipt: IconReceipt,
  handshake: IconHandshake,
};

export default function Ico({ name, emoji, className = "" }) {
  const Svg = ICONS[name];
  return (
    <span className={`ico ico-${name}${className ? ` ${className}` : ""}`} aria-hidden="true">
      {Svg ? <Svg className="ico-s" /> : <span className="ico-e">{emoji}</span>}
    </span>
  );
}
