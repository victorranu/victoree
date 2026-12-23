import type { PointerEvent as ReactPointerEvent } from "react";
import { useRef, useEffect, useCallback, useState, useImperativeHandle, forwardRef } from "react";
import type { GameProps, GameHandle } from "../types";
import { BOARD_SIZE } from "../_shared/constants";

// ── Types ──────────────────────────────────────────────────────────────────────
type GamePhase = "idle" | "playing" | "transition" | "result" | "over";

// ── Constants ──────────────────────────────────────────────────────────────────
const CYCLE_DURATION = 10_000;
const TARGET_PCT = 80.0;
const SAFETY_PCT = 100.0;
const TRANSITION_DURATION = 1200;
const RESULT_DURATION = 2000;
const MIN_PLAY_MS = 300;

const BG = "#0f1117";
const BORDER_COLOR = "#2a2d3a";
const TEXT_COLOR = "#e2e4ea";
const MUTED = "#6b7280";
const BAR_BG = "rgba(255,255,255,0.06)";
const BAR_FILL_NORMAL = "#3b82f6";
const BAR_FILL_DANGER = "#ef4444";
const BAR_FILL_SUCCESS = "#22c55e";

const CANVAS_W = 400;
const CANVAS_H = 500;

// ── Component ──────────────────────────────────────────────────────────────────
const Game = forwardRef<GameHandle, GameProps>(({ onGameOver, paused }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef(0);

  const phaseRef = useRef<GamePhase>("idle");
  const cycleStartRef = useRef(0);
  const gameStartRef = useRef(0);
  const percentRef = useRef(0);
  const cellsChargedRef = useRef(0);
  const finalOffsetRef = useRef(0);
  const stoppedPctRef = useRef(0);
  const clicksRef = useRef(0);
  const gameOverFiredRef = useRef(false);
  const safetyCutoffRef = useRef(false);
  const lastTapRef = useRef(0);

  const transitionStartRef = useRef(0);
  const resultStartRef = useRef(0);

  const pausedRef = useRef(paused);
  const pauseStartRef = useRef(0);

  const [, setTick] = useState(0);
  const forceUpdate = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (pausedRef.current !== paused) {
      if (paused) {
        pauseStartRef.current = performance.now();
      } else if (pauseStartRef.current > 0) {
        const duration = performance.now() - pauseStartRef.current;
        if (cycleStartRef.current > 0) cycleStartRef.current += duration;
        if (gameStartRef.current > 0) gameStartRef.current += duration;
        if (transitionStartRef.current > 0) transitionStartRef.current += duration;
        if (resultStartRef.current > 0) resultStartRef.current += duration;
        pauseStartRef.current = 0;
      }
      pausedRef.current = paused;
    }
  }, [paused]);

  // Enter 2s result phase
  const enterResult = useCallback((offset: number, isSafetyCutoff: boolean, stoppedAt: number) => {
    safetyCutoffRef.current = isSafetyCutoff;
    finalOffsetRef.current = parseFloat(offset.toFixed(1));
    stoppedPctRef.current = stoppedAt;
    phaseRef.current = "result";
    resultStartRef.current = performance.now();
    forceUpdate();
  }, [forceUpdate]);

  // Transition from result -> over (fires onGameOver)
  const finalizeGameOver = useCallback(() => {
    if (gameOverFiredRef.current) return;
    gameOverFiredRef.current = true;
    phaseRef.current = "over";
    forceUpdate();
    onGameOver?.({
      score: cellsChargedRef.current,
      tiebreak: finalOffsetRef.current,
      metrics: { cutoff: safetyCutoffRef.current ? 1 : 0, offset: finalOffsetRef.current },
      clicks: clicksRef.current,
      durationMs: gameStartRef.current > 0 ? Math.round(performance.now() - gameStartRef.current) : 0,
    });
  }, [onGameOver, forceUpdate]);

  const startNextCell = useCallback(() => {
    phaseRef.current = "playing";
    percentRef.current = 0;
    cycleStartRef.current = performance.now();
    forceUpdate();
  }, [forceUpdate]);

  const handleStop = useCallback(() => {
    if (pausedRef.current || phaseRef.current !== "playing") return;
    if (performance.now() - gameStartRef.current < MIN_PLAY_MS) return;

    clicksRef.current++;
    const now = performance.now();
    const elapsed = now - cycleStartRef.current;
    const pct = Math.min(SAFETY_PCT, (elapsed / CYCLE_DURATION) * SAFETY_PCT);
    const displayed = parseFloat(pct.toFixed(1));

    if (displayed === TARGET_PCT) {
      cellsChargedRef.current++;
      phaseRef.current = "transition";
      transitionStartRef.current = performance.now();
      forceUpdate();
    } else {
      const offset = Math.abs(displayed - TARGET_PCT);
      enterResult(offset, false, displayed);
    }
  }, [enterResult, forceUpdate]);

  // ── Draw ───────────────────────────────────────────────────────────────────
  const draw = useCallback((ctx: CanvasRenderingContext2D) => {
    const phase = phaseRef.current;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    ctx.strokeStyle = BORDER_COLOR;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, CANVAS_W - 2, CANVAS_H - 2);

    const barX = 40;
    const barW = CANVAS_W - 80;
    const barH = 44;
    const barY = 220;

    // Cells charged counter
    ctx.save();
    ctx.font = "bold 13px sans-serif";
    ctx.fillStyle = MUTED;
    ctx.textAlign = "center";
    ctx.fillText("CELLS FAST CHARGED", CANVAS_W / 2, 50);
    ctx.font = "bold 48px 'SF Mono', monospace";
    ctx.fillStyle = TEXT_COLOR;
    ctx.fillText(`${cellsChargedRef.current}`, CANVAS_W / 2, 100);
    ctx.restore();

    // Transition (success between cells)
    if (phase === "transition") {
      const elapsed = performance.now() - transitionStartRef.current;
      const progress = Math.min(1, elapsed / TRANSITION_DURATION);

      ctx.fillStyle = BAR_BG;
      ctx.beginPath(); ctx.roundRect(barX, barY, barW, barH, 8); ctx.fill();
      ctx.fillStyle = BAR_FILL_SUCCESS;
      const drainW = barW * (TARGET_PCT / SAFETY_PCT) * (1 - Math.max(0, (progress - 0.6) / 0.4));
      ctx.beginPath(); ctx.roundRect(barX, barY, Math.max(0, drainW), barH, 8); ctx.fill();

      ctx.save();
      ctx.font = "bold 28px sans-serif";
      ctx.fillStyle = BAR_FILL_SUCCESS;
      ctx.textAlign = "center";
      const alpha = progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3;
      ctx.globalAlpha = alpha;
      ctx.fillText("✓ CELL CHARGED", CANVAS_W / 2, barY - 30);
      ctx.globalAlpha = 1;
      ctx.restore();

      ctx.save();
      ctx.font = "bold 36px 'SF Mono', monospace";
      ctx.fillStyle = BAR_FILL_SUCCESS;
      ctx.textAlign = "center";
      ctx.globalAlpha = alpha;
      ctx.fillText("80.0%", CANVAS_W / 2, barY + barH + 50);
      ctx.globalAlpha = 1;
      ctx.restore();
      return;
    }

    // Result banner
    if (phase === "result") {
      const elapsed = performance.now() - resultStartRef.current;
      const pulse = 0.7 + 0.3 * Math.sin((elapsed / 400) * Math.PI * 2);

      ctx.fillStyle = BAR_BG;
      ctx.beginPath(); ctx.roundRect(barX, barY, barW, barH, 8); ctx.fill();
      const frozenW = Math.max(0, barW * (stoppedPctRef.current / SAFETY_PCT));
      if (frozenW > 0) {
        ctx.fillStyle = safetyCutoffRef.current ? BAR_FILL_DANGER : "#f59e0b";
        ctx.beginPath(); ctx.roundRect(barX, barY, frozenW, barH, 8); ctx.fill();
      }

      const targetX = barX + barW * (TARGET_PCT / SAFETY_PCT);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(targetX, barY - 8); ctx.lineTo(targetX, barY + barH + 8); ctx.stroke();
      ctx.setLineDash([]);

      const msgY = barY + barH + 50;
      ctx.save();
      ctx.textAlign = "center";

      if (safetyCutoffRef.current) {
        ctx.globalAlpha = pulse;
        ctx.font = "bold 24px sans-serif";
        ctx.fillStyle = "#f59e0b";
        ctx.fillText("⚡ SAFETY CUTOFF", CANVAS_W / 2, msgY);
        ctx.globalAlpha = 1;
        ctx.font = "14px sans-serif";
        ctx.fillStyle = TEXT_COLOR;
        ctx.fillText("Overcharge protection at 100%", CANVAS_W / 2, msgY + 25);
        ctx.fillStyle = MUTED;
        ctx.fillText("Off by 20.0%", CANVAS_W / 2, msgY + 48);
      } else {
        ctx.globalAlpha = pulse;
        ctx.font = "bold 24px sans-serif";
        ctx.fillStyle = BAR_FILL_DANGER;
        ctx.fillText("✗ MISSED", CANVAS_W / 2, msgY);
        ctx.globalAlpha = 1;
        ctx.font = "15px sans-serif";
        ctx.fillStyle = TEXT_COLOR;
        ctx.fillText(`Stopped at ${stoppedPctRef.current.toFixed(1)}% (target: 80.0%)`, CANVAS_W / 2, msgY + 25);
        ctx.fillStyle = MUTED;
        ctx.fillText(`Off by ${finalOffsetRef.current.toFixed(1)}%`, CANVAS_W / 2, msgY + 48);
      }
      ctx.restore();
      return;
    }

    if (phase === "playing") {
      ctx.save();
      ctx.font = "bold 12px sans-serif";
      ctx.fillStyle = MUTED;
      ctx.textAlign = "center";
      ctx.fillText("▲ CHARGING — STOP AT 80.0%", CANVAS_W / 2, barY - 55);
      ctx.restore();
    }

    const pct = percentRef.current;
    const displayedPct = pct.toFixed(1);
    ctx.save();
    ctx.font = "bold 48px 'SF Mono', monospace";
    ctx.fillStyle = pct >= 85 ? BAR_FILL_DANGER : TEXT_COLOR;
    ctx.textAlign = "center";
    ctx.fillText(`${displayedPct}%`, CANVAS_W / 2, barY - 15);
    ctx.restore();

    ctx.fillStyle = BAR_BG;
    ctx.beginPath(); ctx.roundRect(barX, barY, barW, barH, 8); ctx.fill();

    const fillFraction = pct / SAFETY_PCT;
    const fillW = Math.max(0, barW * fillFraction);
    if (fillW > 0) {
      ctx.fillStyle = pct >= 85 ? BAR_FILL_DANGER : pct >= 75 ? "#f59e0b" : BAR_FILL_NORMAL;
      ctx.beginPath(); ctx.roundRect(barX, barY, fillW, barH, 8); ctx.fill();
    }

    const targetX = barX + barW * (TARGET_PCT / SAFETY_PCT);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(targetX, barY - 8); ctx.lineTo(targetX, barY + barH + 8); ctx.stroke();
    ctx.setLineDash([]);

    ctx.save();
    ctx.font = "bold 11px monospace";
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.fillText("80.0%", targetX, barY + barH + 22);
    ctx.restore();

    if (phase === "playing") {
      const btnW = 160;
      const btnH = 56;
      const btnX = CANVAS_W / 2 - btnW / 2;
      const btnY = barY + barH + 50;
      ctx.fillStyle = "#ef4444";
      ctx.beginPath(); ctx.roundRect(btnX, btnY, btnW, btnH, 10); ctx.fill();
      ctx.font = "bold 22px sans-serif";
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.fillText("STOP", CANVAS_W / 2, btnY + 37);
    }

    if (phase === "idle") {
      const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
      const fontPx = isMobile ? 16 : 20;
      ctx.save();
      ctx.fillStyle = "rgba(15,17,23,0.85)";
      ctx.fillRect(0, CANVAS_H / 2 - 32, CANVAS_W, 64);
      ctx.font = `700 ${fontPx}px sans-serif`;
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText("Tap to start charging", CANVAS_W / 2, CANVAS_H / 2 + 6);
      ctx.restore();
    }
  }, []);

  // ── Game loop ──────────────────────────────────────────────────────────────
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
      const elapsed = now - cycleStartRef.current;
      const pct = Math.min(SAFETY_PCT, (elapsed / CYCLE_DURATION) * SAFETY_PCT);
      percentRef.current = pct;

      if (pct >= SAFETY_PCT) {
        enterResult(20.0, true, 100.0);
        draw(ctx);
        rafRef.current = requestAnimationFrame(loop);
        return;
      }
    }

    if (phaseRef.current === "transition") {
      const elapsed = now - transitionStartRef.current;
      if (elapsed >= TRANSITION_DURATION) startNextCell();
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
  }, [draw, enterResult, startNextCell, finalizeGameOver]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) draw(ctx);
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [draw, loop]);

  const handlePointerDown = useCallback((e: ReactPointerEvent) => {
    if (pausedRef.current) return;
    e.preventDefault();
    const now = Date.now();
    if (now - lastTapRef.current < 150) return;
    lastTapRef.current = now;

    if (phaseRef.current === "idle") {
      phaseRef.current = "playing";
      percentRef.current = 0;
      cycleStartRef.current = performance.now();
      gameStartRef.current = performance.now();
      forceUpdate();
      return;
    }
    if (phaseRef.current === "playing") {
      handleStop();
    }
  }, [handleStop, forceUpdate]);

  const reset = useCallback(() => {
    phaseRef.current = "idle";
    percentRef.current = 0;
    cellsChargedRef.current = 0;
    finalOffsetRef.current = 0;
    stoppedPctRef.current = 0;
    clicksRef.current = 0;
    gameOverFiredRef.current = false;
    safetyCutoffRef.current = false;
    transitionStartRef.current = 0;
    resultStartRef.current = 0;
    gameStartRef.current = 0;
    lastTapRef.current = 0;
    forceUpdate();
    rafRef.current = requestAnimationFrame(loop);
  }, [loop, forceUpdate]);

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
        maxWidth: BOARD_SIZE,
        borderRadius: 8,
        boxShadow: "0 0 40px rgba(0,0,0,0.5)",
        touchAction: "none",
        cursor: "pointer",
      }}
    />
  );
});

Game.displayName = "FastChargerGame";
export default Game;
