'use client';

import * as React from 'react';

/**
 * The particle field behind every page.
 *
 * Constraints it is written to respect:
 *   - It must cost almost nothing. Particle count scales with viewport area
 *     and is capped; the canvas is sized to the device pixel ratio once and
 *     only redrawn on resize.
 *   - It must stop when it is not visible. A background tab animating a
 *     canvas is a battery bug, so the loop is cancelled on `visibilitychange`.
 *   - It must disappear entirely for anyone who asked for reduced motion.
 *   - It must never swallow a click: `pointer-events: none`, always.
 */

interface Particle {
  x: number;
  y: number;
  z: number;      // 0.35..1 — parallax depth, also drives size and alpha
  vy: number;
  tw: number;     // twinkle phase
}

export default function Starfield({ density = 1 }: { density?: number }) {
  const ref = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let particles: Particle[] = [];
    let raf = 0;
    let running = true;
    let w = 0;
    let h = 0;

    const build = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(220, Math.round((w * h) / 11000) * density);
      particles = Array.from({ length: count }, () => {
        const z = 0.35 + Math.random() * 0.65;
        return {
          x: Math.random() * w,
          y: Math.random() * h,
          z,
          vy: 0.045 + z * 0.1,
          tw: Math.random() * Math.PI * 2,
        };
      });
    };

    let last = performance.now();

    const frame = (now: number) => {
      if (!running) return;
      // Normalised to 60fps so the drift is the same on a 144Hz panel.
      const dt = Math.min(3, (now - last) / 16.67);
      last = now;

      ctx.clearRect(0, 0, w, h);

      for (const p of particles) {
        p.y -= p.vy * dt;
        p.tw += 0.012 * dt;
        if (p.y < -4) {
          p.y = h + 4;
          p.x = Math.random() * w;
        }

        const twinkle = 0.62 + 0.38 * Math.sin(p.tw);
        const alpha = p.z * 0.5 * twinkle;
        const r = p.z * 1.25;

        // Two tints only, split by depth: near particles pick up the violet
        // of the page, far ones stay cold white-blue.
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle =
          p.z > 0.82
            ? `rgba(176, 156, 255, ${alpha.toFixed(3)})`
            : `rgba(205, 220, 255, ${(alpha * 0.8).toFixed(3)})`;
        ctx.fill();
      }

      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (raf) cancelAnimationFrame(raf);
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const stop = () => {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };

    const onVisibility = () => (document.hidden ? stop() : start());

    let resizeTimer: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        build();
      }, 180);
    };

    build();
    start();
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stop();
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [density]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-[1]"
    />
  );
}
