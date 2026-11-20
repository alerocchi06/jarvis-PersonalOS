import React from "react";
import { Toggle } from "jarvis-ui";

export const Automazioni = () => (
  <div style={{ width: 340, display: "flex", flexDirection: "column", gap: 14 }}>
    <Toggle label="Promemoria medicine" body="Un messaggio in mattinata, primo pomeriggio e sera se un farmaco non risulta segnato." checked readOnly />
    <Toggle label="Promemoria pasti" body="Un avviso per ogni pasto della tua dieta se non risulta registrato nulla." checked={false} readOnly />
  </div>
);
