import type { PointerEvent as ReactPointerEvent } from "react";
import { useRef, useEffect, useCallback, useState, useImperativeHandle, forwardRef } from "react";
import type { GameProps, GameHandle } from "../types";
import { BOARD_SIZE } from "../_shared/constants";

// ── Types ──────────────────────────────────────────────────────────────────────
type GamePhase = "idle" | "playing" | "celebrating" | "over";
type PipeType = "straight" | "corner" | "t" | "cross";

interface Tile {
  type: PipeType;
  rotation: number; // 0=0°, 1=90°, 2=180°, 3=270°
}

// ── Constants ──────────────────────────────────────────────────────────────────
const GRID = 5;
const CANVAS_W = BOARD_SIZE;
const CANVAS_H = BOARD_SIZE;
const PAD = 50;
const CELL = (CANVAS_W - PAD * 2) / GRID;
const CELEBRATION_DURATION = 1500;

const BG = "#0f1117";
const BORDER_COLOR = "#2a2d3a";
const TEXT_COLOR = "#e2e4ea";
const PIPE_COLOR = "#334155";
const PIPE_CONNECTED = "#22c55e";
const TERMINAL_COLOR = "#f59e0b";
const CELEBRATION_COLOR = "#facc15";

const LEFT_TERMINAL_ROW = 2;
const RIGHT_TERMINAL_ROW = 2;

const DIRS = [0, 1, 2, 3];

function getConnections(tile: Tile): Set<number> {
  const base = new Set<number>();
  switch (tile.type) {
    case "straight": base.add(1); base.add(3); break;
    case "corner":   base.add(0); base.add(1); break;
    case "t":        base.add(0); base.add(1); base.add(3); break;
    case "cross":    base.add(0); base.add(1); base.add(2); base.add(3); break;
  }
  const rotated = new Set<number>();
  for (const d of base) {
    rotated.add((d + tile.rotation) % 4);
  }
  return rotated;
}

const OPPOSITE: Record<number, number> = { 0: 2, 1: 3, 2: 0, 3: 1 };
const DELTAS: Record<number, [number, number]> = {
  0: [-1, 0], 1: [0, 1], 2: [1, 0], 3: [0, -1],
};

function generatePuzzle(): Tile[][] {
  const types: PipeType[] = ["straight", "corner", "t", "cross"];
  const grid: Tile[][] = [];

  let attempts = 0;
  while (attempts < 100) {
    attempts++;
    for (let r = 0; r < GRID; r++) {
      grid[r] = [];
      for (let c = 0; c < GRID; c++) {
        const type = types[Math.floor(Math.random() * types.length)];
        const rotation = Math.floor(Math.random() * 4);
        grid[r][c] = { type, rotation };
      }
    }
    if (!checkConnected(grid)) {
      return grid;
    }
  }
  return grid;
}

function checkConnected(grid: Tile[][]): boolean {
  const startTile = grid[LEFT_TERMINAL_ROW][0];
  const startConns = getConnections(startTile);
  if (!startConns.has(3)) return false;

  const queue: [number, number][] = [[LEFT_TERMINAL_ROW, 0]];
  const visited = new Set<string>();
  visited.add(`${LEFT_TERMINAL_ROW},0`);

  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    if (r === RIGHT_TERMINAL_ROW && c === GRID - 1) {
      const endConns = getConnections(grid[r][c]);
      if (endConns.has(1)) return true;
    }

    const conns = getConnections(grid[r][c]);
    for (const dir of conns) {
      const [dr, dc] = DELTAS[dir];
      const nr = r + dr; const nc = c + dc;
      if (nr < 0 || nr >= GRID || nc < 0 || nc >= GRID) continue;
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;

      const neighborConns = getConnections(grid[nr][nc]);
      if (neighborConns.has(OPPOSITE[dir])) {
        visited.add(key);
        queue.push([nr, nc]);
      }
    }
  }
  return false;
}

function getConnectedCells(grid: Tile[][]): Set<string> {
  const visited = new Set<string>();
  const startTile = grid[LEFT_TERMINAL_ROW][0];
  if (!getConnections(startTile).has(3)) return visited;

  const queue: [number, number][] = [[LEFT_TERMINAL_ROW, 0]];
  visited.add(`${LEFT_TERMINAL_ROW},0`);

  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    const conns = getConnections(grid[r][c]);
    for (const dir of conns) {
      const [dr, dc] = DELTAS[dir];
      const nr = r + dr; const nc = c + dc;
      if (nr < 0 || nr >= GRID || nc < 0 || nc >= GRID) continue;
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;

      const neighborConns = getConnections(grid[nr][nc]);
      if (neighborConns.has(OPPOSITE[dir])) {
        visited.add(key);
        queue.push([nr, nc]);
      }
    }
  }
  return visited;
}

// ── Component ──────────────────────────────────────────────────────────────────
const Game = forwardRef<GameHandle, GameProps>(({ onGameOver, paused }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef(0);

  const phaseRef = useRef<GamePhase>("idle");
  const gridRef = useRef<Tile[][]>(generatePuzzle());
  const startTimeRef = useRef(0);
  const elapsedRef = useRef(0);
  const clicksRef = useRef(0);
  const gameOverFiredRef = useRef(false);
  const connectedCellsRef = useRef<Set<string>>(new Set());
  const celebrationStartRef = useRef(0);
  const lastTapRef = useRef(0);

  const pausedRef = useRef(paused);
  const pauseStartRef = useRef(0);

  const [, setPhase] = useState<GamePhase>("idle");

  useEffect(() => {
    if (pausedRef.current !== paused) {
      if (paused) {
        pauseStartRef.current = performance.now();
      } else if (pauseStartRef.current > 0) {
        const duration = performance.now() - pauseStartRef.current;
        if (startTimeRef.current > 0) startTimeRef.current += duration;
        if (celebrationStartRef.current > 0) celebrationStartRef.current += duration;
        pauseStartRef.current = 0;
      }
      pausedRef.current = paused;
    }
  }, [paused]);

  const endGame = useCallback(() => {
    if (gameOverFiredRef.current) return;
    gameOverFiredRef.current = true;
    phaseRef.current = "over";
    setPhase("over");
    const finalScore = parseFloat(elapsedRef.current.toFixed(3));
    onGameOver?.({
      score: finalScore,
      clicks: clicksRef.current,
      durationMs: Math.round(finalScore * 1000),
    });
  }, [onGameOver]);

  // ── Draw ───────────────────────────────────────────────────────────────────
  const draw = useCallback((ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const connected = connectedCellsRef.current;
    const isCelebrating = phaseRef.current === "celebrating";
    const solved = phaseRef.current === "over" || isCelebrating;

    let pulseAlpha = 1;
    if (isCelebrating) {
      const t = (performance.now() - celebrationStartRef.current) / 500;
      pulseAlpha = 0.6 + 0.4 * Math.sin(t * Math.PI * 2);
    }

    {
      const sepX = PAD + (GRID * CELL) / 2;
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(sepX, PAD);
      ctx.lineTo(sepX, PAD + GRID * CELL);
      ctx.stroke();
      ctx.restore();
    }

    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        const tile = gridRef.current[r][c];
        const x = PAD + c * CELL;
        const y = PAD + r * CELL;
        const isConnected = connected.has(`${r},${c}`);
        const isGlowing = solved && isConnected;

        ctx.fillStyle = isGlowing
          ? `rgba(250,204,21,${0.12 * pulseAlpha})`
          : isConnected ? "rgba(34,197,94,0.08)" : "rgba(255,255,255,0.02)";
        ctx.fillRect(x, y, CELL, CELL);

        ctx.strokeStyle = isGlowing
          ? `rgba(250,204,21,${0.5 * pulseAlpha})`
          : isConnected ? "rgba(34,197,94,0.3)" : BORDER_COLOR;
        ctx.lineWidth = isGlowing ? 2 : 1;
        ctx.strokeRect(x, y, CELL, CELL);

        const conns = getConnections(tile);
        const cx = x + CELL / 2;
        const cy = y + CELL / 2;
        const pipeW = 12;
        const pipeColor = isGlowing ? CELEBRATION_COLOR : isConnected ? PIPE_CONNECTED : PIPE_COLOR;

        ctx.strokeStyle = pipeColor;
        ctx.lineWidth = pipeW;
        ctx.lineCap = "round";

        ctx.beginPath();
        ctx.arc(cx, cy, pipeW / 2, 0, Math.PI * 2);
        ctx.fillStyle = pipeColor;
        ctx.fill();

        for (const d of DIRS) {
          if (!conns.has(d)) continue;
          const ex = d === 1 ? x + CELL : d === 3 ? x : cx;
          const ey = d === 2 ? y + CELL : d === 0 ? y : cy;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
      }
    }

    const leftTermY = PAD + LEFT_TERMINAL_ROW * CELL + CELL / 2;
    const rightTermY = PAD + RIGHT_TERMINAL_ROW * CELL + CELL / 2;

    const termColor = solved ? CELEBRATION_COLOR : TERMINAL_COLOR;

    ctx.fillStyle = termColor;
    ctx.beginPath();
    ctx.arc(PAD - 15, leftTermY, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "bold 16px sans-serif";
    ctx.fillStyle = BG;
    ctx.textAlign = "center";
    ctx.fillText("−", PAD - 15, leftTermY + 6);

    ctx.strokeStyle = termColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(PAD - 3, leftTermY);
    ctx.lineTo(PAD, leftTermY);
    ctx.stroke();

    ctx.fillStyle = termColor;
    ctx.beginPath();
    ctx.arc(PAD + GRID * CELL + 15, rightTermY, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = BG;
    ctx.fillText("+", PAD + GRID * CELL + 15, rightTermY + 6);

    ctx.strokeStyle = termColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(PAD + GRID * CELL, rightTermY);
    ctx.lineTo(PAD + GRID * CELL + 3, rightTermY);
    ctx.stroke();

    ctx.save();
    ctx.fillStyle = "rgba(15,17,23,0.8)";
    ctx.fillRect(0, 0, CANVAS_W, 32);
    ctx.font = "bold 14px monospace";
    ctx.fillStyle = TEXT_COLOR;
    ctx.textAlign = "center";
    ctx.fillText(`${elapsedRef.current.toFixed(1)}s`, CANVAS_W / 2, 22);
    ctx.restore();

    if (phaseRef.current === "idle") {
      const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
      const fontPx = isMobile ? 15 : 19;
      ctx.save();
      ctx.fillStyle = "rgba(15,17,23,0.85)";
      ctx.fillRect(0, CANVAS_H / 2 - 32, CANVAS_W, 64);
      ctx.font = `700 ${fontPx}px sans-serif`;
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText("Tap a tile to rotate it — connect the circuit!", CANVAS_W / 2, CANVAS_H / 2 + 6);
      ctx.restore();
    }

    if (isCelebrating) {
      ctx.save();
      ctx.fillStyle = `rgba(15,17,23,${0.5 * pulseAlpha})`;
      ctx.fillRect(0, CANVAS_H / 2 - 40, CANVAS_W, 80);
      ctx.font = "bold 22px sans-serif";
      ctx.fillStyle = CELEBRATION_COLOR;
      ctx.textAlign = "center";
      ctx.fillText("⚡ Complete!", CANVAS_W / 2, CANVAS_H / 2 - 8);
      ctx.font = "14px sans-serif";
      ctx.fillStyle = TEXT_COLOR;
      ctx.fillText("Lithium ions are intercalating!", CANVAS_W / 2, CANVAS_H / 2 + 18);
      ctx.restore();
    }

    if (solved) {
      ctx.save();
      ctx.strokeStyle = CELEBRATION_COLOR;
      ctx.lineWidth = 4;
      ctx.strokeRect(PAD - 2, PAD - 2, GRID * CELL + 4, GRID * CELL + 4);
      ctx.restore();
    }
  }, []);

  // ── Loop ───────────────────────────────────────────────────────────────────
  const loop = useCallback((now: number) => {
    if (pausedRef.current) {
      if (phaseRef.current !== "over") {
        rafRef.current = requestAnimationFrame(loop);
      }
      return;
    }

    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;

    if (phaseRef.current === "playing") {
      elapsedRef.current = (now - startTimeRef.current) / 1000;
    }

    if (phaseRef.current === "celebrating") {
      const elapsed = now - celebrationStartRef.current;
      if (elapsed >= CELEBRATION_DURATION) {
        endGame();
        draw(ctx);
        return;
      }
    }

    draw(ctx);

    if (phaseRef.current !== "over") {
      rafRef.current = requestAnimationFrame(loop);
    }
  }, [draw, endGame]);

  useEffect(() => {
    connectedCellsRef.current = getConnectedCells(gridRef.current);
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) draw(ctx);
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [draw, loop]);

  const handlePointerDown = useCallback((e: ReactPointerEvent) => {
    if (pausedRef.current) return;
    e.preventDefault();
    if (phaseRef.current === "over" || phaseRef.current === "celebrating") return;

    const now = Date.now();
    if (now - lastTapRef.current < 150) return;
    lastTapRef.current = now;

    const rect = canvasRef.current!.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;

    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;

    const col = Math.floor((cx - PAD) / CELL);
    const row = Math.floor((cy - PAD) / CELL);

    if (row < 0 || row >= GRID || col < 0 || col >= GRID) return;

    if (phaseRef.current === "idle") {
      phaseRef.current = "playing";
      setPhase("playing");
      startTimeRef.current = performance.now();
    }

    clicksRef.current++;

    const tile = gridRef.current[row][col];
    tile.rotation = (tile.rotation + 1) % 4;

    connectedCellsRef.current = getConnectedCells(gridRef.current);

    if (checkConnected(gridRef.current)) {
      phaseRef.current = "celebrating";
      setPhase("celebrating");
      celebrationStartRef.current = performance.now();
    }
  }, []);

  const reset = useCallback(() => {
    gridRef.current = generatePuzzle();
    elapsedRef.current = 0;
    clicksRef.current = 0;
    gameOverFiredRef.current = false;
    connectedCellsRef.current = getConnectedCells(gridRef.current);
    lastTapRef.current = 0;
    celebrationStartRef.current = 0;
    phaseRef.current = "idle";
    setPhase("idle");
    rafRef.current = requestAnimationFrame(loop);
  }, [loop]);

  useImperativeHandle(ref, () => ({ reset }), [reset]);

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_W}
      height={CANVAS_H}
      onPointerDown={handlePointerDown}
      className="game-canvas"
      style={{
        width: "100%",
        maxWidth: CANVAS_W,
        borderRadius: 8,
        boxShadow: "0 0 40px rgba(0,0,0,0.5)",
        touchAction: "none",
        cursor: "pointer",
      }}
    />
  );
});

Game.displayName = "ElectrolyteFlowGame";
export default Game;
