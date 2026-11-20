import React from "react";
import { Stat, StatGrid } from "jarvis-ui";

export const DueTessere = () => (
  <div style={{ width: 300 }}>
    <StatGrid>
      <Stat value="122.9 kg" label="peso" delta={1.9} deltaLabel="1.9 kg" />
      <Stat value="🙂" label="umore · 1 gg" delta={null} />
    </StatGrid>
  </div>
);
