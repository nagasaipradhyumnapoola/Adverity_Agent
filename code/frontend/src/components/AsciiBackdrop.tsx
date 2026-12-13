import React, { useEffect, useRef } from "react";

interface AsciiBackdropProps {
  variant?: "light" | "dark";
  density?: number;
  className?: string;
}

const GLYPHS = [" ", " ", ".", "·", ":", "~", "≈", "°", "+", "/"];

/**
 * Organic animated ASCII contour & wind-ripple backdrop.
 * Gently responds to scroll depth without competing with foreground typography.
 */
export const AsciiBackdrop: React.FC<AsciiBackdropProps> = ({
  variant = "light",
  density = 1,
  className = "",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let scrollPhase = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onScroll = () => {
      scrollPhase = window.scrollY * 0.0022;
    };

    resize();
    onScroll();
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", onScroll, { passive: true });

    let t = 0;
    const cellW = Math.round(18 / density);
    const cellH = Math.round(22 / density);

    const render = () => {
      t += 0.016;
      ctx.clearRect(0, 0, width, height);
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.textBaseline = "middle";

      const cols = Math.ceil(width / cellW);
      const rows = Math.ceil(height / cellH);

      for (let r = 0; r < rows; r++) {
        const y = r * cellH + cellH * 0.5;
        for (let c = 0; c < cols; c++) {
          const x = c * cellW + cellW * 0.5;
          const wave =
            Math.sin(c * 0.11 + t + scrollPhase) * 0.5 +
            Math.cos(r * 0.14 - t * 0.7 + c * 0.04) * 0.5;
          const norm = (wave + 1) * 0.5;
          const gIdx = Math.min(
            GLYPHS.length - 1,
            Math.max(0, Math.floor(norm * GLYPHS.length))
          );
          const ch = GLYPHS[gIdx];
          if (ch === " ") continue;

          const edgeFadeX = Math.sin((c / Math.max(1, cols)) * Math.PI);
          const edgeFadeY = Math.sin((r / Math.max(1, rows)) * Math.PI);
          const alpha =
            (variant === "light" ? 0.11 : 0.14) *
            (0.45 + norm * 0.55) *
            Math.max(0.25, edgeFadeX * 0.8 + edgeFadeY * 0.2);

          if (variant === "light") {
            ctx.fillStyle =
              norm > 0.78
                ? `rgba(217, 122, 74, ${alpha * 1.45})`
                : `rgba(20, 20, 20, ${alpha})`;
          } else {
            ctx.fillStyle =
              norm > 0.76
                ? `rgba(249, 185, 138, ${alpha * 1.45})`
                : `rgba(250, 249, 246, ${alpha * 0.85})`;
          }
          ctx.fillText(ch, x, y);
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
    };
  }, [variant, density]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    />
  );
};
