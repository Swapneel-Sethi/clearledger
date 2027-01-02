"use client";

import { useEffect, useRef } from "react";

/* Animated ClearLedger lockup. Rebuilt from the reference clip:
   white two-arc swirl on dark. The word slides out from behind the mark while
   the mark moves left to centre the lockup; letters turn from grey to white
   left to right. Hold, then the word slides back and the mark returns to
   centre. 6 s loop. Geometry and timing are sampled from the clip. */

const WORD = "ClearLedger";

// Clip-space geometry (the reference frame is 1920x1080).
const MARK_R = 57; // outer radius at rest
const STROKE = 22.5;
const A0 = 344; // arc start angle, degrees clockwise from +x
const A1 = 476; // 132 degree arc; the second arc is +180
const CX_START = 959.5; // mark centre x, mark-only phase
const CX_FINAL = 728.5; // mark centre x, full lockup
const GAP = 48; // mark edge to word left edge at rest
const FS = 82.5; // word font size
const BASELINE = 30.5; // word baseline below mark centre
const MASK_GAP = 42; // word stays hidden until it clears mark edge + this
const BOX_H = 132; // lockup box height in clip units
const PAD = 3;
const LOOP = 6;
const DIMCOL = 92; // grey level while the word is still dim

// Spiral centre radius (clip units) along the arc, sampled from the clip.
const SPIRAL = [
  [344, 32.0], [360, 33.4], [375, 34.9], [385, 35.9], [395, 36.9],
  [405, 38.0], [415, 39.4], [425, 41.0], [435, 42.5], [445, 44.2],
  [455, 45.8], [465, 46.5], [476, 46.2],
];

// Motion curves sampled from the clip at 30 fps.
// mark = how far the mark still is from its final x (1 = centred, 0 = final).
const MARK_IN = [1.0, 0.9957, 0.9913, 0.987, 0.9784, 0.9654, 0.9481, 0.9221, 0.8918, 0.8485, 0.7944, 0.723, 0.6364, 0.524, 0.4069, 0.3117, 0.2338, 0.1732, 0.1255, 0.0909, 0.0649, 0.0433, 0.0303, 0.0173, 0.013, 0.0087, 0.0043, 0.0043, 0.0043, 0.0]; // frames 21..50
const MARK_OUT = [0.0, 0.0043, 0.0043, 0.0087, 0.013, 0.0216, 0.0346, 0.0519, 0.0779, 0.1169, 0.171, 0.2468, 0.3463, 0.4762, 0.619, 0.7251, 0.8095, 0.8745, 0.9177, 0.9481, 0.9697, 0.987, 0.9957, 1.0, 1.0]; // frames 111..135
// word = how far the word still sits behind its final slot (1 = hidden).
const WORD_IN = [0.8913, 0.7826, 0.6486, 0.5036, 0.3841, 0.2899, 0.2138, 0.1558, 0.1123, 0.0761, 0.0507, 0.0362, 0.0217, 0.0145, 0.0109, 0.0072, 0.0036, 0.0036, 0.0]; // frames 32..50
const WORD_OUT = [0.0, 0.0036, 0.0072, 0.0109, 0.0217, 0.0362, 0.058, 0.0906, 0.1377, 0.2065, 0.3007, 0.4203, 0.5797, 0.7536, 0.8913, 1.0]; // frames 112..127

const FONT = `700 ${FS}px Inter, "Inter Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;

function curve(tbl, f, f0) {
  const x = f - f0;
  if (x <= 0) return tbl[0];
  const i = Math.floor(x);
  if (i >= tbl.length - 1) return tbl[tbl.length - 1];
  const u = x - i;
  return tbl[i] + (tbl[i + 1] - tbl[i]) * u;
}

function markFrac(f) {
  if (f <= 21) return 1;
  if (f < 50) return curve(MARK_IN, f, 21);
  if (f <= 111) return 0;
  if (f < 134) return curve(MARK_OUT, f, 111);
  return 1;
}

function wordFrac(f) {
  if (f < 32) return 1;
  if (f < 50) return curve(WORD_IN, f, 32);
  if (f <= 112) return 0;
  if (f < 127) return curve(WORD_OUT, f, 112);
  return 1;
}

// The mark swells a little before the word slides out and dips a little
// after the word slides back.
function pulse(t) {
  if (t < 0.5) return 1 + 0.055 * Math.sin((Math.PI * t) / 0.5);
  if (t >= 4.7 && t < 5.17) return 1 - 0.04 * Math.sin((Math.PI * (t - 4.7)) / 0.47);
  return 1;
}

// On exit the word dims to grey before it slides back.
function dim(t) {
  const a = 109 / 30;
  const b = 119 / 30;
  if (t <= a) return 1;
  if (t >= b) return 0.36;
  return 1 - ((1 - 0.36) * (t - a)) / (b - a);
}

function spiralR(a) {
  if (a <= SPIRAL[0][0]) return SPIRAL[0][1];
  for (let i = 1; i < SPIRAL.length; i++) {
    if (a <= SPIRAL[i][0]) {
      const [a0, r0] = SPIRAL[i - 1];
      const [a1, r1] = SPIRAL[i];
      return r0 + ((r1 - r0) * (a - a0)) / (a1 - a0);
    }
  }
  return SPIRAL[SPIRAL.length - 1][1];
}

// Two thick spiral arcs, 180 degree symmetry, butt ends.
function drawMark(ctx, cx, cy, scale) {
  const rad = Math.PI / 180;
  for (let k = 0; k < 2; k++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(k * Math.PI);
    ctx.scale(scale, scale);
    ctx.beginPath();
    const steps = 44;
    for (let i = 0; i <= steps; i++) {
      const a = A0 + ((A1 - A0) * i) / steps;
      const r = spiralR(a);
      const x = r * Math.cos(a * rad);
      const y = r * Math.sin(a * rad);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineWidth = STROKE;
    ctx.lineCap = "butt";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#fff";
    ctx.stroke();
    ctx.restore();
  }
}

export default function LogoAnim({ className = "logo-anim" }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const t0 = performance.now();
    let geo = null;
    let raf = 0;
    let last = 0;
    let onScreen = true;

    function measure() {
      ctx.font = FONT;
      const letters = [];
      let w = 0;
      for (const ch of WORD) {
        const adv = ctx.measureText(ch).width;
        letters.push({ ch, x: w });
        w += adv;
      }
      // Smaller lockup on phones so the header keeps one line.
      const cssH = window.matchMedia("(max-width: 767px)").matches ? 32 : 40;
      const S = cssH / BOX_H;
      const lockupW = 2 * PAD + 2 * MARK_R + GAP + w;
      canvas.style.width = `${Math.round(lockupW * S)}px`;
      canvas.style.height = `${cssH}px`;
      canvas.width = Math.round(lockupW * S * dpr);
      canvas.height = Math.round(BOX_H * S * dpr);
      geo = { letters, W: w, S, lockupW };
      paint(reduce.matches ? 2.7 : ((performance.now() - t0) / 1000) % LOOP);
    }

    function paint(t) {
      const g = geo;
      if (!g) return;
      const { letters, W, S, lockupW } = g;
      const k = S * dpr;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, lockupW, BOX_H);

      const f = t * 30;
      const mf = markFrac(f);
      const wf = wordFrac(f);
      const mc = CX_FINAL + (CX_START - CX_FINAL) * mf; // mark centre x, clip space
      const lx = (x) => x - CX_FINAL + PAD + MARK_R; // clip x -> local x

      drawMark(ctx, lx(mc), BOX_H / 2, pulse(t));

      // Word: right edge starts hidden behind the mark and slides into place.
      const Rf = CX_FINAL + MARK_R + GAP + W;
      const travel = 0.65 * W;
      const right = Rf - travel * wf;
      const left = right - W;
      const boundary = mc + MARK_R + MASK_GAP;
      if (right <= boundary) return;

      ctx.save();
      ctx.beginPath();
      ctx.rect(lx(boundary), 0, lockupW, BOX_H);
      ctx.clip();
      ctx.font = FONT;
      ctx.textBaseline = "alphabetic";
      const by = BOX_H / 2 + BASELINE;
      const gmul = dim(t);
      for (let i = 0; i < letters.length; i++) {
        const lvl = Math.min(1, Math.max(0, (t - (0.98 + i * 0.085)) / 0.22));
        const v = Math.round(Math.min(255, (DIMCOL + (255 - DIMCOL) * lvl) * gmul));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillText(letters[i].ch, lx(left) + letters[i].x, by);
      }
      ctx.restore();
    }

    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (!onScreen || reduce.matches) return;
      if (now - last < 32) return;
      last = now;
      paint(((now - t0) / 1000) % LOOP);
    }

    window.addEventListener("resize", measure);
    const io = new IntersectionObserver((entries) => {
      onScreen = entries[0]?.isIntersecting ?? true;
      if (onScreen) paint(reduce.matches ? 2.7 : ((performance.now() - t0) / 1000) % LOOP);
    });
    io.observe(canvas);
    const onReduce = () => paint(reduce.matches ? 2.7 : ((performance.now() - t0) / 1000) % LOOP);
    reduce.addEventListener?.("change", onReduce);

    measure();
    document.fonts?.ready.then(measure).catch(() => {});
    document.fonts?.load?.(FONT).then(measure).catch(() => {});
    raf = requestAnimationFrame(frame);

    return () => {
      window.removeEventListener("resize", measure);
      cancelAnimationFrame(raf);
      io.disconnect();
      reduce.removeEventListener?.("change", onReduce);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
