import type { GameDefinition } from "../types";

export const definition: GameDefinition = {
  id: "dendrite-dodge",
  title: "Dendrite Dodge",
  tagline:
    "Dodge deadly dendrites as a lithium ion.\n" +
    "These crystalline spikes form during fast charging,\n" +
    "causing the internal shorts that destroy batteries.",
  instructions: "HOLD red square to move · dodge blue obstacles · release = game over",
  accentColor: "#e74c3c",
  verb: "hold",
  ending: "failure",
  expectedRunSeconds: [8, 90],
  scoring: {
    primary: { label: "Survival", direction: "desc", format: (n) => `${n.toFixed(1)}s` },
  },
  resultLines: (r) => [`Survival: ${r.score.toFixed(1)}s`],
  creatorHandle: "Alameda Landing",
  origin: "core",
  load: () => import("./Game"),
};
