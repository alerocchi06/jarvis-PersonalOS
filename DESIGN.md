# Jarvis — design ("Calma", 6 nov 2026)

Chiaro, arioso, alla Apple; segue il telefono (chiaro di giorno, scuro di sera). Scritto sopra `app/look-nuovo.css` in `app/look-calma.css`: cambia solo valori (colori, carattere, spazi, raggi), i selettori sono quelli di prima.

- **Firma**: UN solo accento, il vermiglio (`--accent` #c4421a chiaro / #ff7a4d scuro), lo stesso arancio acceso dei personaggini della casa pixel. Il pulsante principale è pieno vermiglio, il resto a contorno.
- **Carattere**: Instrument Sans per testo e numeri; Bricolage Grotesque solo per i titoli grandi (`--font-display`). Niente titoletti sopra i titoli.
- **Superfici**: carta calda (#f5f4f0) / grafite caldo (#121211); schede bianche con bordo sottile e ombra morbida con offset (non alone); raggio 22px (20px su telefono).
- **Contrasti** misurati: testo su scheda ≥ 4.5:1; accento su bianco 5.6:1; testo bianco sul pulsante vermiglio 5.6:1.
- **Modalità Jarvis**: segue il tema. Di sera resta cinematografica (grafite + ambra); di giorno è carta, con la casa pixel come una finestra scura incorniciata.
- **Casa pixel** (canvas): pixel art disegnata con rettangoli (`lib/casaDraw.js`), non toccata dal tema.
- **Vietato** (impeccable): barre colorate a lato delle schede, bagliori a offset zero, gradienti nel testo, titoletti (eyebrow).
