"use client";

import { useEffect, useRef } from "react";

/* Dot-matrix LED headline: hold, erase, blank, type-on, loop.
   Look and pacing follow the reference clip (ascii_type_on.mp4): green
   phosphor on near-black, chunky 5x7 matrix glyphs, scanline stripes, ghost
   grid, glow, steady cells, glyph-sized blinking block cursor. */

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
const CELL_RATIO = 1.35; // cell height / width (sampled from the reference clip)
const LINE_GAP = 2; // extra cells between lines

// Sampled from the reference clip.
const GREEN = [92, 216, 128];
const GHOST = "rgb(11, 31, 18)";
const GREEN_CSS = `rgb(${GREEN[0]},${GREEN[1]},${GREEN[2]})`;

// Timeline sampled frame by frame from the reference clip (30 fps, 8 s).
const HOLD_DUR = 2.0; // full text, cursor blinks after the last character
const ERASE_STEP = 0.056; // seconds per character, cursor eats each slot
const BLANK_DUR = 1.0; // empty screen, cursor blinks at the start
const TYPE_STEP = 0.115; // seconds per character, cursor always on
const BLINK_STEP = 0.5; // cursor half period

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

      // Timeline in seconds: hold -> erase (cursor eats each slot) -> blank ->
      // type-on (cursor stays on) -> hold.
      const typeDur = total * TYPE_STEP;
      const eraseDur = total * ERASE_STEP;
      const loop = HOLD_DUR + eraseDur + BLANK_DUR + typeDur;
      const t = (now - t0) / 1000;
      const tt = reduce.matches ? 0 : t % loop;

      const blinkOn = Math.floor(t / BLINK_STEP) % 2 === 0;
      let count, cursorOn;
      if (tt < HOLD_DUR) {
        count = total;
        cursorOn = blinkOn;
      } else if (tt < HOLD_DUR + eraseDur) {
        // The cursor covers the last remaining character, then moves back one
        // slot per step, like the reference clip.
        const p = (tt - HOLD_DUR) / eraseDur;
        count = Math.max(0, total - 1 - Math.floor(p * total));
        cursorOn = true;
      } else if (tt < HOLD_DUR + eraseDur + BLANK_DUR) {
        count = 0;
        cursorOn = blinkOn;
      } else {
        const p = (tt - HOLD_DUR - eraseDur - BLANK_DUR) / typeDur;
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

      // Lit cells for the characters typed so far. Cells stay steady, like the
      // reference clip; only the cursor blinks.
      let k = 0;
      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        const y0 = pad + li * (lineH + gap);
        for (let ci = 0; ci < line.length; ci++, k++) {
          if (k >= count) break;
          const rows = GLYPHS[line[ci]] || GLYPHS[" "];
          const x0 = pad + ci * PITCH * cw;
          lctx.fillStyle = GREEN_CSS;
          for (let r = 0; r < GH; r++) {
            const row = rows[r];
            for (let c = 0; c < GW; c++) {
              if (row[c] !== "#") continue;
              lctx.fillRect(x0 + c * cw, y0 + r * ch, cw + 0.6, ch + 0.6);
            }
          }
        }
      }

      // Block cursor at the next character slot: one glyph cell block wide and
      // tall, like the reference clip.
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
        lctx.fillStyle = GREEN_CSS;
        lctx.fillRect(x0, y0, cw * GW + 0.6, lineH + 0.6);
      }

      // Scanline stripes cut out of the lit layer.
      lctx.globalCompositeOperation = "destination-out";
      lctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      const period = Math.max(1.4, ch * 0.285); // scanline spacing from the clip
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
      if (!onScreen || now - lastPaint < 33) return;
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
