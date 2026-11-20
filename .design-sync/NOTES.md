# design-sync — note su Jarvis

- Jarvis è un'app Next.js, non una libreria: il "design system" è `design-system/` (pacchetto `jarvis-ui`), un'estrazione dell'identità visiva — `styles.css` (token e classi `.jv-*` copiate da `app/globals.css` senza gli id delle schede) e componenti JSX presentazionali che usano quelle classi. La verità per l'app resta `app/globals.css`: dopo un cambio di colori/font lì, riallineare `design-system/styles.css`.
- Nessun `dist/`: il converter sintetizza l'entry da `design-system/src/*.jsx` (`componentSrcMap` nel config); le props sono in `dtsPropsFor` (niente file `.ts` nel repo, per regola di casa — i soli `.tsx` sono le anteprime in `.design-sync/previews/`, richieste dal converter).
- `--node-modules ./.ds-sync/node_modules` (react/react-dom/@types/react installati lì, non nel repo): comando di build
  `node .ds-sync/package-build.mjs --config .design-sync/config.json --node-modules ./.ds-sync/node_modules --entry ./design-system/src/index.jsx --out ./ds-bundle`.
- Font IBM Plex via `@import` remoto di Google Fonts in `styles.css` (`runtimeFontPrefixes`): nessun woff2 spedito.
- `provider` = `Screen`: senza, le anteprime rendono testo chiaro su bianco.
- Tutte le anteprime sono a cardMode `column` (componenti larghi); Avatar/Badge/Chip/ChipRow/ViewSwitch/StatGrid a griglia.
- Known render warns: nessuno.

## Re-sync risks
- Colori/font cambiati in `app/globals.css` non si propagano da soli a `design-system/styles.css` (copia manuale del blocco `:root`).
- Il font è remoto: se Google Fonts non risponde, le anteprime cadono su system-ui.
- Le anteprime sono composizioni scritte a mano (non da storie dell'app): se cambia l'API di un componente in `design-system/src`, aggiornare `.design-sync/previews/<Nome>.tsx` e `dtsPropsFor`.
