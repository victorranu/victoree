import type { MouseEvent as ReactMouseEvent, TouchEvent as ReactTouchEvent } from "react";
import { useRef, useEffect, useCallback, useState, useImperativeHandle, forwardRef } from "react";
import type { GameProps, GameHandle } from "../types";
import { BOARD_SIZE } from "../_shared/constants";

// ── Types ──────────────────────────────────────────────────────────────────────
interface Rect { x: number; y: number; w: number; h: number; }
interface Obstacle extends Rect { vx: number; vy: number; }

type GamePhase = "idle" | "playing" | "danger" | "over";

// ── Constants ──────────────────────────────────────────────────────────────────
const CANVAS_SIZE = BOARD_SIZE;
const PLAYER_SIZE = 20;
const BASE_SPEED = 1.6;
const SPEED_INCREMENT = 0.12;
const DANGER_DURATION = 2000;
const BG_COLOR = "#0f1117";
const BORDER_COLOR = "#2a2d3a";
const PLAYER_COLOR = "#e74c3c";
const PLAYER_GLOW = "rgba(231,76,60,0.45)";
const OBSTACLE_COLOR = "#3b82f6";
const OBSTACLE_GLOW = "rgba(59,130,246,0.35)";
const TEXT_COLOR = "#e2e4ea";

function aabbCollision(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function randomSign(): number { return Math.random() < 0.5 ? -1 : 1; }

function createObstacles(): Obstacle[] {
  const shapes = [{ w: 30, h: 30 }, { w: 50, h: 20 }, { w: 20, h: 45 }, { w: 40, h: 40 }];
  return shapes.map(({ w, h }) => {
    const margin = 80;
    return {
      x: margin + Math.random() * (CANVAS_SIZE - w - margin * 2),
      y: margin + Math.random() * (CANVAS_SIZE - h - margin * 2),
      w, h,
      vx: BASE_SPEED * randomSign() * (0.7 + Math.random() * 0.6),
      vy: BASE_SPEED * randomSign() * (0.7 + Math.random() * 0.6),
    };
  });
}

// ── Component ──────────────────────────────────────────────────────────────────
const Game = forwardRef<GameHandle, GameProps>(({ onGameOver, paused }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);

  const phaseRef = useRef<GamePhase>("idle");
  const playerRef = useRef<Rect>({
    x: CANVAS_SIZE / 2 - PLAYER_SIZE / 2,
    y: CANVAS_SIZE / 2 - PLAYER_SIZE / 2,
    w: PLAYER_SIZE, h: PLAYER_SIZE,
  });
  const obstaclesRef = useRef<Obstacle[]>(createObstacles());
  const draggingRef = useRef(false);
  const startTimeRef = useRef(0);
  const elapsedRef = useRef(0);
  const speedMultRef = useRef(1);
  const clicksRef = useRef(0);
  const gameOverFiredRef = useRef(false);
  const dangerStartRef = useRef(0);

  const pausedRef = useRef(paused);
  const pauseStartRef = useRef(0);

  const [phase, setPhase] = useState<GamePhase>("idle");

  // Keep pausedRef in sync and handle pause timing adjustments
  useEffect(() => {
    if (pausedRef.current !== paused) {
      if (paused) {
        pauseStartRef.current = performance.now();
      } else if (pauseStartRef.current > 0) {
        const pauseDuration = performance.now() - pauseStartRef.current;
        if (startTimeRef.current > 0) startTimeRef.current += pauseDuration;
        if (dangerStartRef.current > 0) dangerStartRef.current += pauseDuration;
        pauseStartRef.current = 0;
      }
      pausedRef.current = paused;
    }
  }, [paused]);

  // Enter 2s danger overlay (does NOT fire onGameOver yet)
  const enterDanger = useCallback(() => {
    draggingRef.current = false;
    phaseRef.current = "danger";
    setPhase("danger");
    dangerStartRef.current = performance.now();
  }, []);

  // Transition from danger -> over (fires onGameOver)
  const finalizeGameOver = useCallback(() => {
    if (gameOverFiredRef.current) return;
    gameOverFiredRef.current = true;
    phaseRef.current = "over";
    setPhase("over");
    const finalScore = parseFloat(elapsedRef.current.toFixed(3));
    onGameOver?.({
      score: finalScore,
      clicks: clicksRef.current,
      durationMs: Math.round(elapsedRef.current * 1000),
    });
  }, [onGameOver]);

  // ── Drawing ────────────────────────────────────────────────────────────────
  const draw = useCallback((ctx: CanvasRenderingContext2D) => {
    const p = phaseRef.current;

    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    ctx.strokeStyle = "rgba(255,255,255,0.03)"; ctx.lineWidth = 1;
    for (let i = 0; i <= CANVAS_SIZE; i += 40) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, CANVAS_SIZE); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(CANVAS_SIZE, i); ctx.stroke();
    }

    ctx.strokeStyle = BORDER_COLOR; ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, CANVAS_SIZE - 2, CANVAS_SIZE - 2);

    for (const o of obstaclesRef.current) {
      ctx.save(); ctx.shadowColor = OBSTACLE_GLOW; ctx.shadowBlur = 12;
      ctx.fillStyle = OBSTACLE_COLOR; ctx.fillRect(o.x, o.y, o.w, o.h); ctx.restore();
      ctx.fillStyle = "rgba(255,255,255,0.10)"; ctx.fillRect(o.x + 2, o.y + 2, o.w - 4, 3);
    }

    const pl = playerRef.current;
    ctx.save(); ctx.shadowColor = PLAYER_GLOW; ctx.shadowBlur = 16;
    ctx.fillStyle = PLAYER_COLOR; ctx.fillRect(pl.x, pl.y, pl.w, pl.h); ctx.restore();
    ctx.fillStyle = "rgba(255,255,255,0.15)"; ctx.fillRect(pl.x + 3, pl.y + 3, pl.w - 6, 3);

    if (timerRef.current) {
      const show = p === "playing" || p === "danger" || p === "over";
      timerRef.current.textContent = show ? `${elapsedRef.current.toFixed(1)}s` : "";
    }

    // Idle prompt
    if (p === "idle") {
      const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
      const fontPx = isMobile ? 16 : 20;
      const promptCenterY = CANVAS_SIZE / 2 - 60;
      ctx.save();
      ctx.fillStyle = "rgba(15,17,23,0.85)";
      ctx.fillRect(0, promptCenterY - 24, CANVAS_SIZE, 48);
      ctx.font = `700 ${fontPx}px -apple-system, 'Segoe UI', Roboto, sans-serif`;
      ctx.fillStyle = "#ffffff"; ctx.textAlign = "center";
      ctx.fillText("Click & hold the red square to begin", CANVAS_SIZE / 2, promptCenterY + 6);
      ctx.restore();
    }

    // Danger overlay
    if (p === "danger") {
      const elapsed = performance.now() - dangerStartRef.current;
      const pulse = 0.6 + 0.4 * Math.sin((elapsed / 350) * Math.PI * 2);

      ctx.save();
      ctx.fillStyle = `rgba(239,68,68,${0.12 * pulse})`;
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      ctx.strokeStyle = `rgba(239,68,68,${0.5 * pulse})`;
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, CANVAS_SIZE - 4, CANVAS_SIZE - 4);

      ctx.fillStyle = "rgba(15,17,23,0.8)";
      ctx.fillRect(0, CANVAS_SIZE / 2 - 40, CANVAS_SIZE, 80);

      ctx.globalAlpha = pulse;
      ctx.font = "bold 26px sans-serif";
      ctx.fillStyle = "#f59e0b";
      ctx.textAlign = "center";
      ctx.fillText("⚠️ DANGER!", CANVAS_SIZE / 2, CANVAS_SIZE / 2 - 8);
      ctx.globalAlpha = 1;

      ctx.font = "16px sans-serif";
      ctx.fillStyle = TEXT_COLOR;
      ctx.fillText(`Dendrite fusion at ${elapsedRef.current.toFixed(1)}s`, CANVAS_SIZE / 2, CANVAS_SIZE / 2 + 22);
      ctx.restore();
    }
  }, []);

  // ── Physics ────────────────────────────────────────────────────────────────
  const step = useCallback(() => {
    const mult = speedMultRef.current;
    for (const o of obstaclesRef.current) {
      o.x += o.vx * mult; o.y += o.vy * mult;
      if (o.x <= 0) { o.x = 0; o.vx = Math.abs(o.vx); }
      else if (o.x + o.w >= CANVAS_SIZE) { o.x = CANVAS_SIZE - o.w; o.vx = -Math.abs(o.vx); }
      if (o.y <= 0) { o.y = 0; o.vy = Math.abs(o.vy); }
      else if (o.y + o.h >= CANVAS_SIZE) { o.y = CANVAS_SIZE - o.h; o.vy = -Math.abs(o.vy); }
    }
  }, []);

  // ── Main loop ──────────────────────────────────────────────────────────────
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
        elapsedRef.current = (now - startTimeRef.current) / 1000;
        speedMultRef.current = 1 + elapsedRef.current * (SPEED_INCREMENT / BASE_SPEED);
        step();

        for (const o of obstaclesRef.current) {
          if (aabbCollision(playerRef.current, o)) {
            enterDanger();
            break;
          }
        }
      }

      if (phaseRef.current === "danger") {
        const elapsed = now - dangerStartRef.current;
        if (elapsed >= DANGER_DURATION) {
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
    [draw, step, enterDanger, finalizeGameOver]
  );

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) draw(ctx);
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [draw, loop]);

  // ── Input handling ─────────────────────────────────────────────────────────
  const getCanvasPos = (e: ReactMouseEvent | ReactTouchEvent): { cx: number; cy: number } => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const scale = CANVAS_SIZE / rect.width;
    const clientX = "touches" in e ? (e as ReactTouchEvent).touches[0].clientX : (e as ReactMouseEvent).clientX;
    const clientY = "touches" in e ? (e as ReactTouchEvent).touches[0].clientY : (e as ReactMouseEvent).clientY;
    return { cx: (clientX - rect.left) * scale, cy: (clientY - rect.top) * scale };
  };

  const hitPlayer = (cx: number, cy: number) => {
    const p = playerRef.current;
    const pad = 8;
    return cx >= p.x - pad && cx <= p.x + p.w + pad && cy >= p.y - pad && cy <= p.y + p.h + pad;
  };

  const handleDown = (e: ReactMouseEvent | ReactTouchEvent) => {
    if (pausedRef.current) return;
    const { cx, cy } = getCanvasPos(e);
    clicksRef.current++;
    if (phaseRef.current === "over" || phaseRef.current === "danger") return;
    if (hitPlayer(cx, cy)) {
      draggingRef.current = true;
      if (phaseRef.current === "idle") {
        phaseRef.current = "playing"; setPhase("playing");
        startTimeRef.current = performance.now(); speedMultRef.current = 1;
      }
    }
  };

  const handleMove = (e: ReactMouseEvent | ReactTouchEvent) => {
    if (pausedRef.current || !draggingRef.current || phaseRef.current !== "playing") return;
    const { cx, cy } = getCanvasPos(e);
    const half = PLAYER_SIZE / 2;
    playerRef.current.x = Math.max(0, Math.min(CANVAS_SIZE - PLAYER_SIZE, cx - half));
    playerRef.current.y = Math.max(0, Math.min(CANVAS_SIZE - PLAYER_SIZE, cy - half));
  };

  const handleUp = () => {
    if (pausedRef.current) return;
    if (draggingRef.current && phaseRef.current === "playing") {
      enterDanger();
    }
    draggingRef.current = false;
  };

  const reset = useCallback(() => {
    playerRef.current = {
      x: CANVAS_SIZE / 2 - PLAYER_SIZE / 2,
      y: CANVAS_SIZE / 2 - PLAYER_SIZE / 2,
      w: PLAYER_SIZE, h: PLAYER_SIZE,
    };
    obstaclesRef.current = createObstacles();
    elapsedRef.current = 0; speedMultRef.current = 1;
    draggingRef.current = false; clicksRef.current = 0;
    gameOverFiredRef.current = false; dangerStartRef.current = 0;
    phaseRef.current = "idle"; setPhase("idle");
    rafRef.current = requestAnimationFrame(loop);
  }, [loop]);

  useImperativeHandle(ref, () => ({ reset }), [reset]);

  return (
    <div style={{ width: "100%", maxWidth: CANVAS_SIZE, display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div
        ref={timerRef}
        className="game-timer"
        style={{
          minHeight: 28,
          color: "#ffffff",
          fontWeight: 700,
          fontSize: 22,
          fontFamily: "'SF Mono', 'Fira Code', 'Cascadia Code', ui-monospace, monospace",
          letterSpacing: "0.02em",
          marginBottom: 8,
        }}
      />
      <canvas
        ref={canvasRef} width={CANVAS_SIZE} height={CANVAS_SIZE}
        onMouseDown={handleDown} onMouseMove={handleMove}
        onMouseUp={handleUp} onMouseLeave={handleUp}
        onTouchStart={handleDown} onTouchMove={handleMove} onTouchEnd={handleUp}
        className="game-canvas"
        style={{
          width: "100%", maxWidth: CANVAS_SIZE, aspectRatio: "1 / 1",
          borderRadius: 8,
          cursor: phase === "over" || phase === "danger" ? "default" : draggingRef.current ? "grabbing" : "grab",
          boxShadow: "0 0 40px rgba(0,0,0,0.5)", touchAction: "none",
        }}
      />
    </div>
  );
});

Game.displayName = "DendriteDodgeGame";
export default Game;
