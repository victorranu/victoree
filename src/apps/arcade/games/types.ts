import type React from "react";

export type Verb   = "hold" | "tap" | "rotate" | "place" | "aim" | "drag";
export type Ending = "failure" | "timer" | "completion";

export interface GameResult {
  score: number;                          // the one canonical number
  tiebreak?: number;
  metrics?: Record<string, number>;       // free-form, feeds Diagnostics
  clicks: number;
  durationMs: number;
}

export interface ScoreSpec {
  label: string;                          // "Survival", "Cells", "Time"
  direction: "asc" | "desc";              // asc = lower is better
  format: (n: number) => string;
}

export interface GameProps {
  onGameOver: (result: GameResult) => void;
  paused: boolean;                        // TRUE ONLY WHEN OFF-SCREEN
}

export interface GameHandle { reset(): void }

export interface GameDefinition {
  id: string;                             // permanent slug
  title: string;
  tagline: string;                        // <= 3 lines, <= 240 chars
  instructions: string;                   // exactly one line
  accentColor: string;
  verb: Verb;
  ending: Ending;
  expectedRunSeconds: [number, number];
  scoring: { primary: ScoreSpec; tiebreak?: ScoreSpec };
  resultLines: (r: GameResult) => string[];        // post-game overlay
  endMessage?: (r: GameResult) => string | null;   // replaces the magic number
  creatorHandle: string;
  origin: "core" | "agent" | "community";
  load: () => Promise<{ default: React.ComponentType<GameProps & React.RefAttributes<GameHandle>> }>;
}
