import React from "react";
import { Screen, Card, Badge, ScreenHeader } from "jarvis-ui";

export const Scuro = () => (
  <Screen>
    <ScreenHeader eyebrow="Fine giornata" title="Review" />
    <Card title="Chiudi la giornata">
      <span className="jv-dim" style={{ fontSize: 13 }}>Un riepilogo di fine giornata: cosa hai chiuso, cosa è rimasto indietro.</span>
    </Card>
  </Screen>
);

export const Chiaro = () => (
  <Screen theme="light">
    <ScreenHeader eyebrow="Dove sei" title="Finanze" />
    <Card title="Patrimonio netto" action={<Badge tone="accent">manuale</Badge>}>
      <span className="jv-mono" style={{ fontSize: 32, fontWeight: 700 }}>€ 494,50</span>
    </Card>
  </Screen>
);
