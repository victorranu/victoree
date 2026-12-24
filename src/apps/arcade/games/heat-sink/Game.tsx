import type { PointerEvent as ReactPointerEvent } from "react";
import { useRef, useEffect, useCallback, useImperativeHandle, forwardRef } from "react";
import type { GameProps, GameHandle } from "../types";
import { BOARD_SIZE } from "../_shared/constants";

// The arcade version of the example game in api/_lib/forge-example.ts. Same rules and numbers.

interface Cell { x: number; y: number; heat: number; speed: number; flash: number; }
type GamePhase = "idle" | "playing" | "runaway" | "over";

const GRID = 3;
const PAD = 60;
const GAP = 16;
const CELL_SIZE = (BOARD_SIZE - PAD * 2 - GAP * (GRID - 1)) / GRID;
const MAX_HEAT = 100;
const COOL_TO = 8;
const START_RATE = 9;      // degrees a second
const RATE_GROWTH = 0.75;  // added every second
const RUNAWAY_MS = 1500;   // shared/arcade.ts counts on this
const MAX_STEP_S = 0.05;   // a stutter must not overheat the pack

const BG_COLOR = "#0f1117";
const TEXT_COLOR = "#e2e4ea";
const FONT = "system-ui, sans-serif";

function createCells(): Cell[] {
  return Array.from({ length: GRID * GRID }, (_, i) => ({
    x: PAD + (i % GRID) * (CELL_SIZE + GAP),
    y: PAD + Math.floor(i / GRID) * (CELL_SIZE + GAP),
    heat: 10 + Math.random() * 25,
    speed: 0.7 + Math.random() * 0.6,
    flash: 0,
  }));
}

/** Blue when cool, red when hot. */
function heatColor(heat: number): string {
  const t = Math.min(1, heat / MAX_HEAT);
  return `hsl(${210 - 210 * t}, 80%, ${38 + 14 * t}%)`;
}

const Game = forwardRef<GameHandle, GameProps>(({ onGameOver, paused }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cellsRef = useRef<Cell[]>(createCells());
  const phaseRef = useRef<GamePhase>("idle");
  const timeRef = useRef(0);
  const runawayMsRef = useRef(0);
  const clicksRef = useRef(0);

  const draw = useCallback((ctx: CanvasRenderingContext2D) => {
    const phase = phaseRef.current;
    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, BOARD_SIZE, BOARD_SIZE);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (const cell of cellsRef.current) {
      ctx.fillStyle = heatColor(cell.heat);
      ctx.beginPath();
      ctx.roundRect(cell.x, cell.y, CELL_SIZE, CELL_SIZE, 18);
      ctx.fill();
      if (cell.flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${cell.flash * 0.6})`;
        ctx.fill();
      }
      if (phase !== "idle" && cell.heat >= MAX_HEAT) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 6;
        ctx.stroke();
      }
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 38px ${FONT}`;
      ctx.fillText(`${Math.floor(cell.heat)}°`, cell.x + CELL_SIZE / 2, cell.y + CELL_SIZE / 2);
    }

    ctx.font = `700 30px ${FONT}`;
    ctx.fillStyle = phase === "runaway" || phase === "over" ? "#ff8f85" : TEXT_COLOR;
    ctx.fillText(phase === "idle" ? "Tap a cell to begin" : `${timeRef.current.toFixed(1)}s`, BOARD_SIZE / 2, 32);
    if (phase === "runaway" || phase === "over")
      ctx.fillText("Thermal runaway!", BOARD_SIZE / 2, BOARD_SIZE - 28);
  }, []);

  const step = useCallback((dt: number) => {
    if (phaseRef.current === "playing") {
      timeRef.current += dt;
      const rate = START_RATE + timeRef.current * RATE_GROWTH;
      for (const cell of cellsRef.current) {
        cell.heat = Math.min(MAX_HEAT, cell.heat + rate * cell.speed * dt);
        cell.flash = Math.max(0, cell.flash - dt * 4);
        if (cell.heat >= MAX_HEAT) phaseRef.current = "runaway";
      }
    } else if (phaseRef.current === "runaway") {
      runawayMsRef.current += dt * 1000;
      if (runawayMsRef.current >= RUNAWAY_MS) {
        phaseRef.current = "over";
        onGameOver({
          score: parseFloat(timeRef.current.toFixed(3)),
          clicks: clicksRef.current,
          durationMs: Math.round(timeRef.current * 1000),
        });
      }
    }
  }, [onGameOver]);

  useEffect(() => {
    const ctx = canvasRef.current!.getContext("2d")!;
    draw(ctx);
    if (paused) return;
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      step(Math.min(MAX_STEP_S, Math.max(0, now - last) / 1000));
      last = now;
      draw(ctx);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [draw, step, paused]);

  const handleDown = (e: ReactPointerEvent) => {
    if (paused || phaseRef.current === "runaway" || phaseRef.current === "over") return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * BOARD_SIZE) / rect.width;
    const y = ((e.clientY - rect.top) * BOARD_SIZE) / rect.height;
    const hit = cellsRef.current.find(
      (c) => x >= c.x && x <= c.x + CELL_SIZE && y >= c.y && y <= c.y + CELL_SIZE,
    );
    if (!hit) return;
    clicksRef.current++;
    phaseRef.current = "playing";
    hit.heat = COOL_TO;
    hit.flash = 1;
  };

  useImperativeHandle(ref, () => ({
    reset() {
      cellsRef.current = createCells();
      phaseRef.current = "idle";
      timeRef.current = 0;
      runawayMsRef.current = 0;
      clicksRef.current = 0;
    },
  }), []);

  return (
    <canvas
      ref={canvasRef} width={BOARD_SIZE} height={BOARD_SIZE}
      onPointerDown={handleDown}
      style={{ width: "100%", maxWidth: BOARD_SIZE, aspectRatio: "1 / 1", borderRadius: 8, cursor: "pointer", touchAction: "none" }}
    />
  );
});

Game.displayName = "HeatSinkGame";
export default Game;
