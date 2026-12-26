import type { GameDefinition } from "../types";

export const definition: GameDefinition = {
  id: "fast-charger",
  title: "The Fast Charger",
  tagline:
    "CC-CV charging protocol: charge cells to exactly 80.0% SoC.\n" +
    "Hit the target to complete the cell and start the next.\n" +
    "One miss ends your shift. How many can you fast-charge?",
  instructions: "Tap STOP at exactly 80.0%. No tolerance!",
  accentColor: "#22c55e",
  verb: "tap",
  ending: "failure",
  expectedRunSeconds: [5, 60],
  scoring: {
    primary: { label: "Cells", direction: "desc", format: (n) => `${n}` },
    tiebreak: { label: "Offset", direction: "asc", format: (n) => `${n.toFixed(1)}%` },
  },
  resultLines: (r) => [
    `Cells Fast Charged: ${r.score}`,
    `Final Offset: ${r.tiebreak !== undefined ? r.tiebreak.toFixed(1) : 0}%`,
  ],
  endMessage: (r) => (r.metrics?.cutoff === 1 ? "⚡ Safety cutoff: overcharge protection at 100%" : null),
  creatorHandle: "Alameda Landing",
  origin: "core",
  load: () => import("./Game"),
};
