import type { GameDefinition } from "../types";

export const definition: GameDefinition = {
  id: "electrolyte-flow",
  title: "Ion Flow",
  tagline:
    "Create an ionic highway through the electrolyte.\n" +
    "Rotate the conduit tiles to connect the terminals.\n" +
    "No path = no ionic transport = dead battery.",
  instructions: "Tap any tile to rotate 90° clockwise to connect − to +.",
  accentColor: "#f59e0b",
  verb: "rotate",
  ending: "completion",
  expectedRunSeconds: [10, 120],
  scoring: {
    primary: { label: "Time", direction: "asc", format: (n) => `${n.toFixed(1)}s` },
  },
  resultLines: (r) => [`Circuit Time: ${r.score.toFixed(1)}s`],
  creatorHandle: "Alameda Landing",
  origin: "core",
  load: () => import("./Game"),
};
