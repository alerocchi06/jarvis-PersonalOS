// La faccina di Jarvis (5 dic 2026, nuova struttura): un tondo vermiglio con due occhi che respira e ogni tanto sbatte le palpebre.
// Leggera (solo CSS, niente 3D come JarvisOrb): accompagna la frase del giorno in Oggi come un fumetto. Stile in app/look-apple.css.
export default function FacciaJarvis({ piccola = false }) {
  return (
    <span className={`jv-faccia${piccola ? " piccola" : ""}`} aria-hidden="true">
      <i />
      <i />
    </span>
  );
}
