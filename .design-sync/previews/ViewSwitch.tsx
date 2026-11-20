import React from "react";
import { ViewSwitch } from "jarvis-ui";

const viste = [{ id: "urgenza", label: "Per urgenza" }, { id: "persona", label: "Per persona" }, { id: "progetto", label: "Per progetto" }, { id: "periodo", label: "Per periodo" }];

export const VisteTask = () => <ViewSwitch options={viste} value="urgenza" />;
export const Calendario = () => <ViewSwitch options={[{ id: "s", label: "Settimana" }, { id: "m", label: "Mese" }, { id: "d", label: "Da fare" }]} value="s" />;
