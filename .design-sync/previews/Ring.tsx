import React from "react";
import { Ring } from "jarvis-ui";

export const Calorie = () => <Ring pct={61} big="880" unit="/ 1450 kcal" />;
export const Abitudini = () => <Ring pct={40} color="var(--green)" big="2" unit="/ 5 oggi" />;
export const Vuoto = () => <Ring pct={0} label="0%" />;
