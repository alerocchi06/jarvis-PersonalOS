/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {
  /** Indirizzo di Jarvis - L'indirizzo dove gira la tua istanza, es. https://IL-TUO-JARVIS.vercel.app (senza / finale). */
  "baseUrl": string,
  /** Chiave API (API_SECRET) - La stessa variabile d'ambiente API_SECRET impostata su Jarvis — permette la cattura senza il cookie di sessione del browser. Non è la password di accesso. */
  "apiSecret": string
}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  /** Preferences accessible in the `capture` command */
  export type Capture = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `capture` command */
  export type Capture = {
  /** es. ho speso 20 euro pranzo */
  "text": string
}
}

