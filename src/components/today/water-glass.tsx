"use client";

import { useEffect, useId, useRef } from "react";

/**
 * The water glass. On each change the glass gives a small, slightly different hop, and the
 * water surface moves like real water in a glass that was just set down: it sloshes side to side
 * (the glass's natural "tilt" motion), bobs in the middle, carries a few fine ripples, then calms
 * to flat. One of several motions is picked at random each time, and every number is nudged a
 * little, so no two are quite the same. Once the glass is full it only hops.
 */

// Units: the glass is 100 by 100 in the drawing (stretched to fit); amplitudes are in those units.
type Motion = {
  slosh: number; // side-to-side tilt
  sloshHz: number;
  sloshDecay: number; // seconds for the motion to fade to about a third
  bob: number; // middle rises and falls
  bobHz: number;
  bobDecay: number;
  ripple: number; // small travelling ripples
  rippleWaves: number;
  rippleSpeed: number;
  rippleDecay: number;
};

const MOTIONS: Motion[] = [
  // Set down gently: mostly a slow slosh.
  { slosh: 5, sloshHz: 1.9, sloshDecay: 0.75, bob: 1.2, bobHz: 3.3, bobDecay: 0.4, ripple: 0.4, rippleWaves: 2.2, rippleSpeed: 0.9, rippleDecay: 0.5 },
  // Slid across the table: a strong tilt that rocks a few times.
  { slosh: 7, sloshHz: 1.6, sloshDecay: 0.95, bob: 0.8, bobHz: 3.1, bobDecay: 0.35, ripple: 0.3, rippleWaves: 2, rippleSpeed: 0.7, rippleDecay: 0.4 },
  // A firm tap: the middle bounces, with quick ripples.
  { slosh: 1.6, sloshHz: 2.2, sloshDecay: 0.5, bob: 3.6, bobHz: 3.6, bobDecay: 0.45, ripple: 0.7, rippleWaves: 2.6, rippleSpeed: 1.3, rippleDecay: 0.55 },
  // A wobble: slosh and bob together, slightly out of step.
  { slosh: 3.6, sloshHz: 2.0, sloshDecay: 0.7, bob: 2.4, bobHz: 3.0, bobDecay: 0.6, ripple: 0.5, rippleWaves: 2.4, rippleSpeed: 1, rippleDecay: 0.5 },
  // Barely touched: a soft shimmer.
  { slosh: 2, sloshHz: 2.3, sloshDecay: 0.5, bob: 0.8, bobHz: 3.4, bobDecay: 0.35, ripple: 0.8, rippleWaves: 3, rippleSpeed: 1.5, rippleDecay: 0.6 },
  // A small splash that rings out.
  { slosh: 3, sloshHz: 2.1, sloshDecay: 0.85, bob: 2.8, bobHz: 3.8, bobDecay: 0.5, ripple: 0.9, rippleWaves: 2.8, rippleSpeed: 1.2, rippleDecay: 0.7 },
];

const POINTS = 20;
const TAU = Math.PI * 2;
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const jitter = (v: number) => v * rand(0.78, 1.22);

function pick() {
  const m = MOTIONS[Math.floor(Math.random() * MOTIONS.length)];
  return {
    slosh: jitter(m.slosh),
    sloshHz: jitter(m.sloshHz),
    sloshDecay: jitter(m.sloshDecay),
    bob: jitter(m.bob),
    bobHz: jitter(m.bobHz),
    bobDecay: jitter(m.bobDecay),
    ripple: jitter(m.ripple),
    rippleWaves: jitter(m.rippleWaves),
    rippleSpeed: jitter(m.rippleSpeed),
    rippleDecay: jitter(m.rippleDecay),
    dir: Math.random() < 0.5 ? -1 : 1,
    p1: rand(-0.35, 0.35),
    p2: rand(-0.5, 0.5),
    p3: rand(0, TAU),
    dir3: Math.random() < 0.5 ? -1 : 1,
  };
}

/** The water as a closed shape: a smooth surface at `level` (0 = top) plus displacement, down to the bottom. */
function shape(level: number, disp: (u: number) => number = () => 0) {
  const pts: [number, number][] = [];
  for (let i = 0; i <= POINTS; i++) {
    const u = i / POINTS;
    pts.push([u * 100, Math.min(101, Math.max(-2, level + disp(u)))]);
  }
  // Smooth curve through the points: each point is a control point, midpoints are on the curve.
  let d = `M0 ${pts[0][1].toFixed(2)} `;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const mx = (x + pts[i + 1][0]) / 2;
    const my = (y + pts[i + 1][1]) / 2;
    d += `Q${x.toFixed(2)} ${y.toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)} `;
  }
  const last = pts[pts.length - 1];
  return d + `L100 ${last[1].toFixed(2)} L100 101 L0 101 Z`;
}

const levelOf = (value: number, target: number) => 100 - (Math.min(value, target) / target) * 100;

export function WaterGlass({ value, target, className = "" }: { value: number; target: number; className?: string }) {
  const gradId = "water-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const glassRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const levelRef = useRef(levelOf(value, target)); // the level drawn right now
  const frame = useRef(0);
  const first = useRef(true);

  useEffect(() => {
    const path = pathRef.current;
    const goal = levelOf(value, target);
    if (first.current || !path) {
      first.current = false;
      levelRef.current = goal;
      path?.setAttribute("d", shape(goal));
      return;
    }

    // The glass hops: a slightly different height, lean and timing each time.
    const glass = glassRef.current;
    if (glass) {
      glass.style.setProperty("--hop-y", `${rand(-7, -4).toFixed(1)}px`);
      glass.style.setProperty("--hop-tilt", `${rand(-2.2, 2.2).toFixed(2)}deg`);
      glass.style.setProperty("--hop-ms", `${Math.round(rand(480, 620))}ms`);
      glass.classList.remove("water-hop");
      void glass.offsetWidth;
      glass.classList.add("water-hop");
    }

    cancelAnimationFrame(frame.current);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      levelRef.current = goal;
      path.setAttribute("d", shape(goal));
      return;
    }

    const start = levelRef.current;
    const moving = value < target ? 1 : 0; // a full glass only hops
    const m = pick();
    const t0 = performance.now();

    const step = (now: number) => {
      const t = (now - t0) / 1000;
      // The level eases to its new height with a soft overshoot.
      const level = goal + (start - goal) * Math.exp(-t / 0.16) * Math.cos(TAU * 1.4 * t);
      const e1 = Math.exp(-t / m.sloshDecay);
      const e2 = Math.exp(-t / m.bobDecay);
      const e3 = Math.exp(-t / m.rippleDecay);
      const disp = (u: number) =>
        moving *
        (m.dir * m.slosh * e1 * Math.cos(Math.PI * u) * Math.sin(TAU * m.sloshHz * t + m.p1) +
          m.bob * e2 * Math.cos(TAU * u) * Math.sin(TAU * m.bobHz * t + m.p2) +
          m.ripple * e3 * Math.sin(TAU * (m.rippleWaves * u - m.dir3 * m.rippleSpeed * t) + m.p3) * Math.sin(Math.PI * u));
      levelRef.current = level;
      if (t < 3) {
        path.setAttribute("d", shape(level, disp));
        frame.current = requestAnimationFrame(step);
      } else {
        levelRef.current = goal;
        path.setAttribute("d", shape(goal));
      }
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [value, target]);

  return (
    <div ref={glassRef} className={`rounded-xl border-2 border-track relative overflow-hidden shrink-0 shadow-[0_0_26px_-6px_var(--water)] ${className}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 w-full h-full">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--water)" />
            <stop offset="1" stopColor="var(--water-2)" />
          </linearGradient>
        </defs>
        <path ref={pathRef} d={shape(levelOf(value, target))} fill={`url(#${gradId})`} />
      </svg>
    </div>
  );
}
