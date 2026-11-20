import React from "react";
import { Stat, StatGrid } from "jarvis-ui";

export const Settimana = () => (
  <div style={{ width: 420 }}>
    <StatGrid>
      <Stat value="3" label="task chiusi" delta={0} />
      <Stat value={<>7<span style={{ fontSize: 13, color: "var(--text-faint)", fontWeight: 500 }}>/7</span></>} label="giorni con abitudini" delta={1} />
      <Stat value="654" label="kcal al giorno · 7 gg" delta={-84} />
      <Stat value="€ 117,50" label="spesi" delta={-117.5} deltaLabel="€ 117,50" />
    </StatGrid>
  </div>
);
