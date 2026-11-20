import React from "react";
import { HabitRow } from "jarvis-ui";

const storia = [true, true, false, true, true, true, true];

export const Lista = () => (
  <div style={{ width: 360, display: "flex", flexDirection: "column", gap: 6 }}>
    <HabitRow name="Allenamento" done history={storia} />
    <HabitRow name="Acqua" counter="8/8" done history={[true, true, true, true, true, true, true]} />
    <HabitRow name="Lettura" history={[false, true, false, false, true, false, false]} />
    <HabitRow name="Studio" counter="1h/1h" done history={storia} />
  </div>
);
