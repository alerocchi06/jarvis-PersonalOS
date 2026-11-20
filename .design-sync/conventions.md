# Jarvis — come si costruisce con questo stile

**Radice obbligatoria.** Ogni schermata va dentro `<Screen>` (`window.JarvisUI.Screen`): mette il fondo antracite `var(--bg)`, il testo chiaro `var(--text)` e il font IBM Plex Sans. Senza `Screen` il testo chiaro cade su fondo bianco e non si vede. `<Screen theme="light">` attiva il tema chiaro (gli stessi token ridefiniti). `padded={false}` toglie i 20px di margine.

```jsx
const { Screen, ScreenHeader, Card, Badge, Button, TaskRow, CaptureBar } = window.JarvisUI;
<Screen>
  <ScreenHeader eyebrow="Da fare" title="Task" />
  <Card title="Oggi" icon="✅" action={<Button variant="pill">↻ aggiorna</Button>}>
    <TaskRow title="Chiamare il commercialista" person="Marco" fascia="oggi" />
    <TaskRow title="Rinnovare l'assicurazione" fascia="in-ritardo" />
  </Card>
  <CaptureBar />
</Screen>
```

**Lo stile: token CSS, mai colori a mano.** Colori e misure sono variabili CSS definite in `styles.css` (`:root`, e `[data-theme="light"]` per il chiaro). Usa sempre `var(--…)`:
- Fondi: `--bg` (pagina), `--bg-card` (scheda), `--bg-sunken` (riquadri dentro le schede: righe, campi), `--bg-sunken-2`, `--bg-card-hover`.
- Bordi: `--border`, `--border-strong`. Raggi: `--radius` (14px, schede), `--radius-sm` (8px, righe e riquadri).
- Testo: `--text`, `--text-dim` (secondario), `--text-faint` (etichette, orari).
- Accento blu: `--accent`, `--accent-dim` (fondo tenue), `--accent-text` (testo blu leggibile). Semantici: `--green` (fatto, positivo), `--red` (in ritardo, negativo), `--orange` (oggi, striscia 🔥, record), `--teal`, `--purple`.
- Ink: `--ink` è il colore del testo SOPRA l'accento (scuro su blu nel tema scuro).
- Tipografia: `--font-sans` (IBM Plex Sans, testo) e `--font-mono` (IBM Plex Mono: numeri, orari, importi, contatori — tutto ciò che è cifra va in mono). Scala: `--fs-2xs` 10px … `--fs-2xl` 18px; i titoli di schermata sono 40px/700 (`ScreenHeader`), i numeri grandi 22–38px in mono.

**Il linguaggio visivo.** Tema scuro di default (antracite freddo, mai nero puro). Ogni blocco è una `Card` con titolo in maiuscoletto piccolo (`--fs-sm`, letter-spacing 0.06em, `--text-dim`) e un'icona quadrata blu tenue a sinistra. Le liste dentro le schede sono righe `--bg-sunken` con bordo `--border` e raggio `--radius-sm` (`TaskRow`, `HabitRow`). Le etichette di stato sono `Badge` (maiuscolo 10px). Le azioni secondarie sono pillole (`Button variant="pill"`), quelle primarie blu (`primary`), «Completa» verde (`success`), «Elimina» rosso tenue (`danger`), i suggerimenti dell'IA tratteggiati blu (`outline`). L'avanzamento è un anello `Ring` con la percentuale dentro e il numero grande accanto. Su telefono la navigazione è `TabBar` in basso e le sezioni si scelgono con `Segmented`; la barra di cattura `CaptureBar` galleggia sopra la tabbar. Le cancellazioni non chiedono conferma: mostrano `UndoToast` per cinque secondi.

**Dove sta la verità.** `styles.css` (token + tutte le classi `.jv-*`) e, per ogni componente, `components/general/<Nome>/<Nome>.d.ts` (le props) e `<Nome>.prompt.md` (esempi). Per layout proprio usa le classi di `styles.css`: `.jv-grid` a 12 colonne con `.jv-c12/.jv-c6/.jv-c5/.jv-c4` (su telefono tutto a piena larghezza), `.jv-stat-grid` per tessere di numeri, `.jv-chip-row` per file di chip, `.jv-mono`, `.jv-dim`, `.jv-faint` per il testo.
