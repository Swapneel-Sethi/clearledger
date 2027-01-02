"use client";

import { useEffect, useRef } from "react";

/* Dot-matrix LED headline: type-on, hold, erase, loop.
   Look follows the reference clip: green phosphor on near-black, chunky 5x7
   matrix glyphs, scanline stripes, ghost grid, glow, block cursor. */

const GLYPHS = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".####"],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  J: ["..###", "....#", "....#", "....#", "....#", "#...#", ".###."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
};

const WIDE_LINES = ["FROM SCATTERED", "STATEMENTS TO ONE", "CLEAR EVERYDAY", "DECISION."];
const NARROW_LINES = ["FROM", "SCATTERED", "STATEMENTS", "TO ONE", "CLEAR", "EVERYDAY", "DECISION."];

const GW = 5; // glyph cells wide
const GH = 7; // glyph cells tall
const PITCH = 6; // cells per char: 5 glyph + 1 gap
const CELL_RATIO = 1.2; // cell height / width
const LINE_GAP = 2; // extra cells between lines

// Sampled from the reference clip.
const GREEN = [92, 216, 128];
const GHOST = "rgb(11, 31, 18)";

function rand(a, b, c) {
  let n = (a * 374761393 + b * 668265263 + c * 2246822519) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return ((n >>> 0) % 1000) / 1000;
}

export default function LedHeadline() {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap) return;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const lit = document.createElement("canvas");
    const lctx = lit.getContext("2d");
    if (!ctx || !lctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const t0 = performance.now();
    let geo = null;
    let raf = 0;
    let lastPaint = 0;
    let onScreen = true;

    function measure() {
      const w = wrap.clientWidth;
      if (!w) return;
      const lines = w < 480 ? NARROW_LINES : WIDE_LINES;
      const pad = Math.round(Math.max(14, Math.min(26, w * 0.04)));
      const maxCols = Math.max(...lines.map((l) => l.length * PITCH - 1));
      const cw = (w - pad * 2) / maxCols;
      const ch = cw * CELL_RATIO;
      const lineH = GH * ch;
      const gap = LINE_GAP * ch;
      const contentH = lines.length * lineH + (lines.length - 1) * gap;
      const h = Math.ceil(contentH + pad * 2);

      canvas.style.height = `${h}px`;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      lit.width = canvas.width;
      lit.height = canvas.height;

      geo = { w, h, pad, cw, ch, lineH, gap, lines, total: lines.reduce((n, l) => n + l.length, 0) };
      paint(performance.now());
    }

    function paint(now) {
      const g = geo;
      if (!g) return;
      const { w, h, pad, cw, ch, lineH, gap, lines, total } = g;

      // Timeline in seconds. Full -> hold -> erase -> blank -> type -> full.
      const typeDur = total * 0.07;
      const holdDur = 2.0;
      const eraseDur = total * 0.028;
      const gapDur = 0.8;
      const loop = holdDur + eraseDur + gapDur + typeDur;
      const t = (now - t0) / 1000;
      const tt = reduce.matches ? 0 : t % loop;

      const blinkOn = Math.floor(t / 0.55) % 2 === 0;
      let count, cursorOn;
      if (tt < holdDur) {
        count = total;
        cursorOn = blinkOn;
      } else if (tt < holdDur + eraseDur) {
        const p = (tt - holdDur) / eraseDur;
        count = Math.max(0, Math.floor(total * (1 - p)));
        cursorOn = true;
      } else if (tt < holdDur + eraseDur + gapDur) {
        count = 0;
        cursorOn = blinkOn;
      } else {
        const p = (tt - holdDur - eraseDur - gapDur) / typeDur;
        count = Math.min(total, Math.floor(p * total));
        cursorOn = true;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      lctx.clearRect(0, 0, w, h);

      // Unlit dot grid behind the full text band of every line.
      ctx.fillStyle = GHOST;
      const gx = Math.max(0.5, cw * 0.14);
      const gy = Math.max(0.6, ch * 0.16);
      for (let li = 0; li < lines.length; li++) {
        const y0 = pad + li * (lineH + gap);
        const cols = lines[li].length * PITCH - 1;
        for (let c = 0; c < cols; c++) {
          for (let r = 0; r < GH; r++) {
            ctx.fillRect(pad + c * cw + gx, y0 + r * ch + gy, cw - gx * 2, ch - gy * 2);
          }
        }
      }

      // Lit cells for the characters typed so far, with cell-level flicker.
      const tick = Math.floor(t * 12);
      let k = 0;
      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        const y0 = pad + li * (lineH + gap);
        for (let ci = 0; ci < line.length; ci++, k++) {
          if (k >= count) break;
          const rows = GLYPHS[line[ci]] || GLYPHS[" "];
          const x0 = pad + ci * PITCH * cw;
          for (let r = 0; r < GH; r++) {
            const row = rows[r];
            for (let c = 0; c < GW; c++) {
              if (row[c] !== "#") continue;
              const n = rand(li * 200 + ci, r * GW + c, tick);
              const f = n < 0.1 ? 0.5 : n < 0.2 ? 0.78 : 1;
              lctx.fillStyle = `rgb(${Math.round(GREEN[0] * f)},${Math.round(GREEN[1] * f)},${Math.round(GREEN[2] * f)})`;
              lctx.fillRect(x0 + c * cw, y0 + r * ch, cw + 0.6, ch + 0.6);
            }
          }
        }
      }

      // Block cursor at the next character slot.
      if (cursorOn) {
        let left = count;
        let li = 0;
        let col;
        for (; li < lines.length; li++) {
          if (left < lines[li].length) break;
          left -= lines[li].length;
        }
        if (li >= lines.length) {
          li = lines.length - 1;
          col = lines[li].length;
        } else {
          col = left;
        }
        const y0 = pad + li * (lineH + gap);
        const x0 = pad + col * PITCH * cw;
        lctx.fillStyle = `rgb(${GREEN[0]},${GREEN[1]},${GREEN[2]})`;
        lctx.fillRect(x0, y0, cw * 1.6, lineH);
      }

      // Scanline stripes cut out of the lit layer.
      lctx.globalCompositeOperation = "destination-out";
      lctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      const period = Math.max(2.2, 2.6);
      for (let y = 0; y < h; y += period) lctx.fillRect(0, y, w, 1);
      lctx.globalCompositeOperation = "source-over";

      // Glow behind, sharp pixels on top.
      ctx.shadowColor = "rgba(70, 225, 120, 0.75)";
      ctx.shadowBlur = cw * dpr * 2.2;
      ctx.drawImage(lit, 0, 0, w, h);
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
      ctx.drawImage(lit, 0, 0, w, h);
    }

    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (!onScreen || now - lastPaint < 55) return;
      lastPaint = now;
      paint(now);
    }

    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    const io = new IntersectionObserver((entries) => {
      onScreen = entries[0]?.isIntersecting ?? true;
      if (onScreen) paint(performance.now());
    });
    io.observe(canvas);
    const onReduce = () => paint(performance.now());
    reduce.addEventListener?.("change", onReduce);

    measure();
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      reduce.removeEventListener?.("change", onReduce);
    };
  }, []);

  return (
    <h1 className="hero-headline">
      <span className="sr-only">From scattered statements to one clear everyday decision.</span>
      <span className="led-terminal" aria-hidden="true" ref={wrapRef}>
        <span className="led-bar">
          <i />
          <i />
          <i />
        </span>
        <canvas ref={canvasRef} className="led-canvas" />
      </span>
    </h1>
  );
}
