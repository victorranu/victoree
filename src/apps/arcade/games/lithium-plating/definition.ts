import type { GameDefinition } from "../types";

export const definition: GameDefinition = {
  id: "lithium-plating",
  title: "Lithium Plating",
  tagline:
    "Intercalate lithium ions into the anode by clearing rows during the 60-second charge.\n" +
    "Avoid plating; if the stack bridges the terminals,\n" +
    "it triggers a short and thermal runaway.",
  instructions: "Arrow keys or I / J / K / L · Space to hard drop",
  accentColor: "#a855f7",
  verb: "place",
  ending: "timer",
  expectedRunSeconds: [60, 60],
  scoring: {
    primary: { label: "Ions", direction: "desc", format: (n) => `${n * 10} ions` },
  },
  resultLines: (r) => [`Lithium Intercalated: ${r.score * 10}`],
  creatorHandle: "Alameda Landing",
  origin: "core",
  load: () => import("./Game"),
};
