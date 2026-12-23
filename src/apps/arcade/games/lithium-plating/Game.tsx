import { useRef, useEffect, useCallback, useState, useImperativeHandle, forwardRef } from "react";
import type { GameProps, GameHandle } from "../types";

// ── Types ──────────────────────────────────────────────────────────────────────
type GamePhase = "idle" | "playing" | "result" | "over";

// ── Constants ──────────────────────────────────────────────────────────────────
const COLS = 10;
const ROWS = 20;
const DESKTOP_CELL = 28;
const GAME_DURATION = 60;
const FALL_INTERVAL = 300;
const RESULT_DURATION = 2000;

const BG = "#0f1117";
const GRID_LINE = "rgba(255,255,255,0.04)";
const BORDER_COLOR = "#2a2d3a";
const TEXT_COLOR = "#e2e4ea";
const MUTED = "#6b7280";

const SWIPE_THRESHOLD = 25;
const TAP_THRESHOLD = 10;
const SWIPE_DISTANCE_PER_COLUMN = 40;
const SWIPE_DISTANCE_PER_ROW = 30;
const HARD_DROP_DISTANCE = 240;

const TETROMINOES: { shape: number[][]; color: string }[] = [
  { shape: [[0,0],[0,1],[0,2],[0,3]], color: "#06b6d4" },
  { shape: [[0,0],[0,1],[1,0],[1,1]], color: "#eab308" },
  { shape: [[0,0],[0,1],[0,2],[1,1]], color: "#a855f7" },
  { shape: [[0,1],[0,2],[1,0],[1,1]], color: "#22c55e" },
  { shape: [[0,0],[0,1],[1,1],[1,2]], color: "#ef4444" },
  { shape: [[0,0],[1,0],[1,1],[1,2]], color: "#3b82f6" },
  { shape: [[0,2],[1,0],[1,1],[1,2]], color: "#f97316" },
];

type Grid = (string | null)[][];

function createGrid(): Grid {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function randomPiece() {
  const idx = Math.floor(Math.random() * TETROMINOES.length);
  const t = TETROMINOES[idx];
  return { shape: t.shape.map((r) => [...r]), color: t.color, row: 0, col: Math.floor(COLS / 2) - 1 };
}

function rotateCW(shape: number[][]): number[][] {
  const maxR = Math.max(...shape.map((s) => s[0]));
  return shape.map(([r, c]) => [c, maxR - r]);
}

function isValid(shape: number[][], row: number, col: number, grid: Grid): boolean {
  for (const [dr, dc] of shape) {
    const r = row + dr; const c = col + dc;
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
    if (grid[r][c] !== null) return false;
  }
  return true;
}

function lockPiece(piece: { shape: number[][]; color: string; row: number; col: number }, grid: Grid) {
  for (const [dr, dc] of piece.shape) {
    const r = piece.row + dr; const c = piece.col + dc;
    if (r >= 0 && r < ROWS && c >= 0 && c < COLS) grid[r][c] = piece.color;
  }
}

function clearRows(grid: Grid): number {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (grid[r].every((c) => c !== null)) {
      grid.splice(r, 1);
      grid.unshift(Array(COLS).fill(null));
      cleared++; r++;
    }
  }
  return cleared;
}

function calcCellSize(): number {
  const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
  if (!isMobile) return DESKTOP_CELL;
  const heightFit = Math.floor((window.innerHeight * 0.72) / ROWS);
  const widthFit = Math.floor(window.innerWidth / COLS);
  return Math.min(widthFit, heightFit);
}

const GAME_KEYS = new Set([
  "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ",
  "j", "J", "l", "L", "i", "I", "k", "K",
]);

// ── Component ──────────────────────────────────────────────────────────────────
const Game = forwardRef<GameHandle, GameProps>(({ onGameOver, paused }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef(0);
  const phaseRef = useRef<GamePhase>("idle");
  const gridRef = useRef<Grid>(createGrid());
  const pieceRef = useRef(randomPiece());
  const scoreRef = useRef(0);
  const clicksRef = useRef(0);
  const startTimeRef = useRef(0);
  const lastFallRef = useRef(0);
  const gameOverFiredRef = useRef(false);
  const lastActionRef = useRef(0);
  const touchStartRef = useRef({ x: 0, y: 0, t: 0 });

  const resultStartRef = useRef(0);
  const isShortRef = useRef(false);

  const pausedRef = useRef(paused);
  const pauseStartRef = useRef(0);

  const [phase, setPhase] = useState<GamePhase>("idle");
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [displayScore, setDisplayScore] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const [cellSize, setCellSize] = useState(calcCellSize);

  useEffect(() => {
    const update = () => {
      setIsMobile(window.innerWidth < 768 || "ontouchstart" in window);
      setCellSize(calcCellSize());
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    if (pausedRef.current !== paused) {
      if (paused) {
        pauseStartRef.current = performance.now();
      } else if (pauseStartRef.current > 0) {
        const duration = performance.now() - pauseStartRef.current;
        if (startTimeRef.current > 0) startTimeRef.current += duration;
        if (lastFallRef.current > 0) lastFallRef.current += duration;
        if (resultStartRef.current > 0) resultStartRef.current += duration;
        pauseStartRef.current = 0;
      }
      pausedRef.current = paused;
    }
  }, [paused]);

  const canvasW = cellSize * COLS;
  const canvasH = cellSize * ROWS;

  // Fire onGameOver after result phase
  const finalizeGameOver = useCallback(() => {
    if (gameOverFiredRef.current) return;
    gameOverFiredRef.current = true;
    phaseRef.current = "over";
    setPhase("over");
    const durationMs = startTimeRef.current > 0 ? Math.round(performance.now() - startTimeRef.current) : 60000;
    onGameOver?.({
      score: scoreRef.current,
      clicks: clicksRef.current,
      durationMs,
      metrics: { isShort: isShortRef.current ? 1 : 0 },
    });
  }, [onGameOver]);

  // Enter 2s result overlay
  const enterResult = useCallback((isShort: boolean) => {
    if (isShort) scoreRef.current = 0;
    setDisplayScore(scoreRef.current);
    isShortRef.current = isShort;
    phaseRef.current = "result";
    setPhase("result");
    resultStartRef.current = performance.now();
  }, []);

  const spawnPiece = useCallback(() => {
    const p = randomPiece();
    if (!isValid(p.shape, p.row, p.col, gridRef.current)) {
      enterResult(true);
      return;
    }
    pieceRef.current = p;
  }, [enterResult]);

  const moveDown = useCallback(() => {
    const p = pieceRef.current;
    if (isValid(p.shape, p.row + 1, p.col, gridRef.current)) {
      p.row++;
    } else {
      lockPiece(p, gridRef.current);
      const cleared = clearRows(gridRef.current);
      scoreRef.current += cleared;
      setDisplayScore(scoreRef.current);
      spawnPiece();
    }
  }, [spawnPiece]);

  const hardDrop = useCallback(() => {
    const p = pieceRef.current;
    while (isValid(p.shape, p.row + 1, p.col, gridRef.current)) p.row++;
    lockPiece(p, gridRef.current);
    const cleared = clearRows(gridRef.current);
    scoreRef.current += cleared;
    setDisplayScore(scoreRef.current);
    spawnPiece();
  }, [spawnPiece]);

  const moveHorz = useCallback((dir: -1 | 1, count: number = 1) => {
    const p = pieceRef.current;
    for (let i = 0; i < count; i++) {
      if (isValid(p.shape, p.row, p.col + dir, gridRef.current)) p.col += dir;
      else break;
    }
  }, []);

  const softDropN = useCallback((rows: number) => {
    const p = pieceRef.current;
    let moved = 0;
    for (let i = 0; i < rows; i++) {
      if (isValid(p.shape, p.row + 1, p.col, gridRef.current)) { p.row++; moved++; }
      else break;
    }
    if (moved === 0) {
      lockPiece(p, gridRef.current);
      const cleared = clearRows(gridRef.current);
      scoreRef.current += cleared;
      setDisplayScore(scoreRef.current);
      spawnPiece();
    }
  }, [spawnPiece]);

  const rotate = useCallback(() => {
    const p = pieceRef.current;
    const rotated = rotateCW(p.shape);
    if (isValid(rotated, p.row, p.col, gridRef.current)) p.shape = rotated;
    else if (isValid(rotated, p.row, p.col - 1, gridRef.current)) { p.shape = rotated; p.col--; }
    else if (isValid(rotated, p.row, p.col + 1, gridRef.current)) { p.shape = rotated; p.col++; }
  }, []);

  // ── Drawing ────────────────────────────────────────────────────────────────
  const draw = useCallback((ctx: CanvasRenderingContext2D) => {
    const cs = cellSize;
    const cw = cs * COLS;
    const ch = cs * ROWS;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, cw, ch);

    ctx.strokeStyle = GRID_LINE; ctx.lineWidth = 1;
    for (let c = 0; c <= COLS; c++) { ctx.beginPath(); ctx.moveTo(c*cs,0); ctx.lineTo(c*cs,ch); ctx.stroke(); }
    for (let r = 0; r <= ROWS; r++) { ctx.beginPath(); ctx.moveTo(0,r*cs); ctx.lineTo(cw,r*cs); ctx.stroke(); }

    const grid = gridRef.current;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c]) {
          ctx.fillStyle = grid[r][c]!;
          ctx.fillRect(c*cs+1, r*cs+1, cs-2, cs-2);
          ctx.fillStyle = "rgba(255,255,255,0.1)";
          ctx.fillRect(c*cs+2, r*cs+2, cs-4, 2);
        }
      }
    }

    if (phaseRef.current === "playing" || phaseRef.current === "idle") {
      const p = pieceRef.current;
      let ghostRow = p.row;
      while (isValid(p.shape, ghostRow+1, p.col, grid)) ghostRow++;
      if (ghostRow !== p.row) {
        ctx.globalAlpha = 0.2;
        for (const [dr,dc] of p.shape) { ctx.fillStyle = p.color; ctx.fillRect((p.col+dc)*cs+1,(ghostRow+dr)*cs+1,cs-2,cs-2); }
        ctx.globalAlpha = 1;
      }
      for (const [dr,dc] of p.shape) {
        ctx.fillStyle = p.color; ctx.fillRect((p.col+dc)*cs+1,(p.row+dr)*cs+1,cs-2,cs-2);
        ctx.fillStyle = "rgba(255,255,255,0.15)"; ctx.fillRect((p.col+dc)*cs+2,(p.row+dr)*cs+2,cs-4,2);
      }
    }

    ctx.strokeStyle = BORDER_COLOR; ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, cw-2, ch-2);

    const labelSize = isMobile
      ? Math.max(14, Math.min(16, Math.floor(cs * 0.55)))
      : Math.max(16, Math.min(18, Math.floor(cs * 0.6)));
    ctx.save();
    ctx.font = `700 ${labelSize}px sans-serif`;
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.fillText("CATHODE", cw/2, labelSize + 2);
    ctx.fillText("ANODE", cw/2, ch - 4);
    ctx.restore();

    if (phaseRef.current === "idle") {
      const minPx = isMobile ? 14 : 18;
      const maxPx = isMobile ? 16 : 20;
      const fontPx = Math.max(minPx, Math.min(maxPx, Math.floor(cs * 0.5)));
      const lineGap = Math.round(fontPx * 1.3);
      const line1 = "60 seconds to clear rows";
      const line2 = isMobile ? "Tap to start!" : "Press any key to start!";
      ctx.save();
      ctx.fillStyle = "rgba(15,17,23,0.85)";
      ctx.fillRect(0, ch/2 - lineGap, cw, lineGap * 2 + 8);
      ctx.font = `700 ${fontPx}px sans-serif`;
      ctx.fillStyle = "#ffffff"; ctx.textAlign = "center";
      ctx.fillText(line1, cw/2, ch/2);
      ctx.fillText(line2, cw/2, ch/2 + lineGap);
      ctx.restore();
    }

    if (phaseRef.current === "result") {
      const elapsed = performance.now() - resultStartRef.current;
      const pulse = 0.6 + 0.4 * Math.sin((elapsed / 400) * Math.PI * 2);

      if (isShortRef.current) {
        ctx.save();
        ctx.fillStyle = `rgba(239,68,68,${0.15 * pulse})`;
        ctx.fillRect(0, 0, cw, ch);
        ctx.strokeStyle = `rgba(239,68,68,${0.6 * pulse})`;
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, cw-4, ch-4);

        ctx.fillStyle = "rgba(15,17,23,0.8)";
        ctx.fillRect(0, ch/2 - 35, cw, 70);
        ctx.font = `bold ${Math.max(16, Math.floor(cs*0.7))}px sans-serif`;
        ctx.fillStyle = "#ef4444";
        ctx.textAlign = "center";
        ctx.globalAlpha = pulse;
        ctx.fillText("🔥 BATTERY INTERNAL SHORT! 🔥", cw/2, ch/2 + 8);
        ctx.globalAlpha = 1;
        ctx.restore();
      } else {
        ctx.save();
        ctx.fillStyle = `rgba(34,197,94,${0.1 * pulse})`;
        ctx.fillRect(0, 0, cw, ch);
        ctx.strokeStyle = `rgba(34,197,94,${0.5 * pulse})`;
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, cw-4, ch-4);

        ctx.fillStyle = "rgba(15,17,23,0.8)";
        ctx.fillRect(0, ch/2 - 45, cw, 90);
        ctx.font = `bold ${Math.max(16, Math.floor(cs*0.7))}px sans-serif`;
        ctx.fillStyle = "#22c55e";
        ctx.textAlign = "center";
        ctx.fillText("⚡ Battery Charged!", cw/2, ch/2 - 5);
        ctx.font = `bold ${Math.max(14, Math.floor(cs*0.55))}px sans-serif`;
        ctx.fillStyle = TEXT_COLOR;
        ctx.fillText(`${scoreRef.current * 10} Lithium Intercalated`, cw/2, ch/2 + 25);
        ctx.restore();
      }
    }
  }, [cellSize, isMobile]);

  // ── Game loop ──────────────────────────────────────────────────────────────
  const loop = useCallback(
    (now: number) => {
      if (pausedRef.current) {
        if (phaseRef.current !== "over") {
          rafRef.current = requestAnimationFrame(loop);
        }
        return;
      }

      const ctx = canvasRef.current?.getContext("2d");
      if (!ctx) return;

      if (phaseRef.current === "playing") {
        const elapsed = (now - startTimeRef.current) / 1000;
        const remaining = Math.max(0, GAME_DURATION - elapsed);
        setTimeLeft(Math.ceil(remaining));

        if (remaining <= 0) {
          enterResult(false);
          draw(ctx);
          rafRef.current = requestAnimationFrame(loop);
          return;
        }

        if (now - lastFallRef.current >= FALL_INTERVAL) {
          lastFallRef.current = now;
          moveDown();
        }
      }

      if (phaseRef.current === "result") {
        const elapsed = now - resultStartRef.current;
        if (elapsed >= RESULT_DURATION) {
          finalizeGameOver();
          draw(ctx);
          return;
        }
      }

      draw(ctx);

      if (phaseRef.current !== "over") {
        rafRef.current = requestAnimationFrame(loop);
      }
    },
    [draw, moveDown, enterResult, finalizeGameOver]
  );

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) draw(ctx);
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [draw, loop]);

  const startGame = useCallback(() => {
    if (phaseRef.current !== "idle") return;
    phaseRef.current = "playing";
    setPhase("playing");
    startTimeRef.current = performance.now();
    lastFallRef.current = performance.now();
  }, []);

  const doAction = useCallback((cb: () => void) => {
    if (pausedRef.current) return;
    const now = Date.now();
    if (now - lastActionRef.current < 80) return;
    lastActionRef.current = now;
    if (phaseRef.current === "idle") { startGame(); return; }
    if (phaseRef.current !== "playing") return;
    clicksRef.current++;
    cb();
  }, [startGame]);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (pausedRef.current) return;
    e.preventDefault();
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
  }, []);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    if (pausedRef.current) return;
    e.preventDefault();
    const start = touchStartRef.current;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    const absDx = Math.abs(dx); const absDy = Math.abs(dy);

    if (absDx < TAP_THRESHOLD && absDy < TAP_THRESHOLD) {
      doAction(rotate);
    } else if (absDx > SWIPE_THRESHOLD && absDx > absDy) {
      const cols = Math.max(1, Math.min(COLS, Math.floor(absDx / SWIPE_DISTANCE_PER_COLUMN)));
      const dir: -1 | 1 = dx < 0 ? -1 : 1;
      doAction(() => moveHorz(dir, cols));
    } else if (dy > SWIPE_THRESHOLD && absDy > absDx) {
      if (dy >= HARD_DROP_DISTANCE) {
        doAction(hardDrop);
      } else {
        const rows = Math.max(1, Math.floor(dy / SWIPE_DISTANCE_PER_ROW));
        doAction(() => softDropN(rows));
      }
    }
  }, [doAction, rotate, moveHorz, softDropN, hardDrop]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (GAME_KEYS.has(e.key)) e.preventDefault();
      if (phaseRef.current === "idle") { startGame(); return; }
      if (phaseRef.current !== "playing") return;
      clicksRef.current++;
      switch (e.key) {
        case "ArrowLeft": case "j": case "J": moveHorz(-1); break;
        case "ArrowRight": case "l": case "L": moveHorz(1); break;
        case "ArrowUp": case "i": case "I": rotate(); break;
        case "ArrowDown": case "k": case "K": moveDown(); break;
        case " ": hardDrop(); break;
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [startGame, moveHorz, rotate, moveDown, hardDrop]);

  const reset = useCallback(() => {
    gridRef.current = createGrid();
    pieceRef.current = randomPiece();
    scoreRef.current = 0; clicksRef.current = 0;
    gameOverFiredRef.current = false;
    startTimeRef.current = 0; lastFallRef.current = 0; lastActionRef.current = 0;
    resultStartRef.current = 0; isShortRef.current = false;
    phaseRef.current = "idle";
    setPhase("idle"); setTimeLeft(GAME_DURATION); setDisplayScore(0);
    rafRef.current = requestAnimationFrame(loop);
  }, [loop]);

  useImperativeHandle(ref, () => ({ reset }), [reset]);

  const timerUrgent = phase === "playing" && timeLeft <= 10;

  return (
    <div className="flex flex-col items-center gap-1 w-full">
      <div className="flex justify-between w-full items-end px-1" style={{ maxWidth: canvasW }}>
        <div>
          <div
            className="uppercase tracking-wider font-bold whitespace-nowrap"
            style={{ color: MUTED, fontSize: isMobile ? 11 : 13 }}
          >
            Ions Stored
          </div>
          <div className="font-mono font-bold"
            style={{ fontSize: isMobile ? 20 : 32, color: TEXT_COLOR, lineHeight: 1 }}>
            {displayScore * 10}
          </div>
        </div>
        <div className="text-right">
          <div
            className="uppercase tracking-wider font-bold whitespace-nowrap"
            style={{ color: timerUrgent ? "#ef4444" : MUTED, fontSize: isMobile ? 11 : 13 }}
          >
            Charging Timer
          </div>
          <div className="font-mono font-bold"
            style={{ fontSize: isMobile ? 20 : 32, color: timerUrgent ? "#ef4444" : TEXT_COLOR, lineHeight: 1 }}>
            {timeLeft}s
          </div>
        </div>
      </div>

      <canvas ref={canvasRef} width={canvasW} height={canvasH}
        onTouchStart={isMobile ? handleTouchStart : undefined}
        onTouchEnd={isMobile ? handleTouchEnd : undefined}
        onClick={() => { if (!isMobile && phaseRef.current === "idle") startGame(); }}
        style={{ width: canvasW, maxWidth: "100%", borderRadius: 8, boxShadow: "0 0 40px rgba(0,0,0,0.5)", touchAction: "none" }}
      />

      {isMobile && (
        <div style={{ color: "#ffffff", fontSize: 10, textAlign: "center" }}>
          Swipe ← → ↓ to move · Tap to rotate
        </div>
      )}
    </div>
  );
});

Game.displayName = "LithiumPlatingGame";
export default Game;
