import type { GameDefinition } from "../types";

export const definition: GameDefinition = {
  id: "heat-sink",
  title: "Heat Sink",
  tagline:
    "Keep a nine-cell battery pack cool.\n" +
    "Every cell warms at its own speed, and faster as time goes on.\n" +
    "One cell past 100° sets off its neighbors: thermal runaway.",
  instructions: "Tap the hottest cell to cool it. One cell hits 100° and it is over.",
  accentColor: "#f97316",
  verb: "tap",
  ending: "failure",
  expectedRunSeconds: [10, 60],
  scoring: {
    primary: { label: "Survival", direction: "desc", format: (n) => `${n.toFixed(1)}s` },
  },
  resultLines: (r) => [`Survival: ${r.score.toFixed(1)}s`],
  creatorHandle: "Alameda Landing",
  origin: "core",
  load: () => import("./Game"),
};
