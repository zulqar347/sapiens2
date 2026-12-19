import type { Build } from "@/lib/builds";
import { PHASES } from "@/lib/how";

/** Card art for the spiral, drawn on a 1024×640 canvas: a colour field, a photo panel and a big condensed headline.
 *  Until a card's photo has loaded, an illustrated panel (one motif per kind) stands in. */
export const ART_W = 1024;
export const ART_H = 640;

const NIGHT = "#1c2b28";
const PAPER = "#f7faf9";
const INDIGO = "#15534b";
const LIME = "#3ab394";
const CORAL = "#23786b";
const LAV = "#dce8e4";

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function rand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return (s % 10000) / 10000;
  };
}

function font(ctx: CanvasRenderingContext2D, weight: number, size: number, stretch: CanvasFontStretch = "condensed", family = "Archivo") {
  if ("fontStretch" in ctx) ctx.fontStretch = stretch;
  ctx.font = `${weight} ${size}px "${family}", system-ui, sans-serif`;
}
const mono = (ctx: CanvasRenderingContext2D, size: number, weight = 500) => {
  if ("fontStretch" in ctx) ctx.fontStretch = "normal";
  ctx.font = `${weight} ${size}px "JetBrains Mono", ui-monospace, monospace`;
};

function tracked(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, track: number) {
  let cx = x;
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + track;
  }
}
function trackedW(ctx: CanvasRenderingContext2D, text: string, track: number) {
  let w = 0;
  const chars = [...text];
  chars.forEach((ch, i) => (w += ctx.measureText(ch).width + (i < chars.length - 1 ? track : 0)));
  return w;
}
function fit(ctx: CanvasRenderingContext2D, lines: string[], weight: number, start: number, maxW: number, stretch: CanvasFontStretch, tr: number) {
  let size = start;
  while (size > 20) {
    font(ctx, weight, size, stretch);
    if (lines.every((l) => trackedW(ctx, l, tr * size) <= maxW)) break;
    size -= 2;
  }
  return size;
}

/* ───────── the illustrated panel (one motif per kind, varied by seed) ───────── */

function dots(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string, step = 26) {
  ctx.fillStyle = col;
  for (let yy = y + step / 2; yy < y + h; yy += step) for (let xx = x + step / 2; xx < x + w; xx += step) {
    ctx.beginPath(); ctx.arc(xx, yy, 1.6, 0, Math.PI * 2); ctx.fill();
  }
}

function panelAgent(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, b: Build) {
  const r = rand(b.seed);
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, "#1b4642"); g.addColorStop(1, "#091110");
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  dots(ctx, x, y, w, h, "rgba(220,232,228,.12)");
  // the agent: a glowing orb with orbit rings
  const ox = x + w * (0.72 + r() * 0.1), oy = y + h * 0.5, R = Math.min(w, h) * 0.26;
  const og = ctx.createRadialGradient(ox - R * 0.3, oy - R * 0.35, R * 0.05, ox, oy, R * 1.6);
  og.addColorStop(0, "#ffffff"); og.addColorStop(0.25, LAV); og.addColorStop(0.6, "rgba(21,83,75,.55)"); og.addColorStop(1, "rgba(21,83,75,0)");
  ctx.fillStyle = og; ctx.beginPath(); ctx.arc(ox, oy, R * 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(220,232,228,.35)"; ctx.lineWidth = 1.5;
  for (let k = 1; k <= 2; k++) { ctx.beginPath(); ctx.ellipse(ox, oy, R * (1.25 + k * 0.32), R * (0.5 + k * 0.14), -0.35, 0, Math.PI * 2); ctx.stroke(); }
  // incoming items as message bars, one picked out
  const rows = 4 + Math.floor(r() * 2);
  const pick = Math.floor(r() * rows);
  const bx = x + w * 0.07, bw = w * 0.44, bh = Math.min(30, h / (rows * 1.9));
  for (let i = 0; i < rows; i++) {
    const by = y + h * 0.18 + i * bh * 1.75;
    const ww = bw * (0.55 + r() * 0.45);
    rr(ctx, bx, by, ww, bh, bh / 2);
    ctx.fillStyle = i === pick ? LIME : "rgba(220,232,228,.14)";
    ctx.fill();
    if (i === pick) {
      ctx.strokeStyle = LIME; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(bx + ww + 10, by + bh / 2); ctx.quadraticCurveTo(ox - R * 1.4, by + bh / 2, ox - R * 0.9, oy); ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = "rgba(220,232,228,.35)";
      ctx.beginPath(); ctx.arc(bx + bh / 2, by + bh / 2, bh * 0.22, 0, Math.PI * 2); ctx.fill();
    }
  }
  mono(ctx, Math.max(14, h * 0.05));
  ctx.fillStyle = "rgba(220,232,228,.6)";
  ctx.fillText(`agent://${b.name.toLowerCase().replace(/[^a-z]+/g, "-")}`, bx, y + h - h * 0.08);
}

function panelOps(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, b: Build) {
  const r = rand(b.seed);
  ctx.fillStyle = NIGHT; ctx.fillRect(x, y, w, h);
  // window chrome
  ctx.fillStyle = "rgba(255,255,255,.06)"; ctx.fillRect(x, y, w, h * 0.1);
  [CORAL, "#3ab394", LIME].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + 24 + i * 22, y + h * 0.05, 6, 0, Math.PI * 2); ctx.fill(); });
  const fs = Math.max(13, Math.min(22, h * 0.052));
  mono(ctx, fs);
  const verbs = ["passed", "passed", "logged", "approved", "passed", "waiting"];
  const lines = Math.floor((h * 0.72) / (fs * 1.75));
  let id = 140 + Math.floor(r() * 700);
  for (let i = 0; i < lines; i++) {
    const ly = y + h * 0.2 + i * fs * 1.75;
    const v = verbs[Math.floor(r() * verbs.length)];
    ctx.fillStyle = "rgba(247,250,249,.38)";
    ctx.fillText(`run ${String(id++).padStart(4, "0")}`, x + 26, ly);
    ctx.fillStyle = v === "waiting" ? CORAL : LIME;
    ctx.fillText(v === "waiting" ? "● waiting" : `✓ ${v}`, x + 26 + fs * 6.2, ly);
    ctx.fillStyle = "rgba(247,250,249,.12)";
    rr(ctx, x + 26 + fs * 13, ly - fs * 0.7, (w - fs * 13 - 52) * (0.3 + r() * 0.7), fs * 0.6, fs * 0.3); ctx.fill();
  }
  // score bar
  const pct = 0.82 + r() * 0.16;
  rr(ctx, x + 26, y + h - h * 0.1, w - 52, h * 0.035, h * 0.017); ctx.fillStyle = "rgba(247,250,249,.1)"; ctx.fill();
  rr(ctx, x + 26, y + h - h * 0.1, (w - 52) * pct, h * 0.035, h * 0.017); ctx.fillStyle = LIME; ctx.fill();
}

function panelMulti(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, b: Build) {
  const r = rand(b.seed);
  ctx.fillStyle = "#f2f8f6"; ctx.fillRect(x, y, w, h);
  dots(ctx, x, y, w, h, "rgba(28,43,40,.08)", 30);
  const labels = ["Plan", "Do", "Check", "Ask"];
  const n = 3 + Math.floor(r() * 2);
  const pts = Array.from({ length: n }, (_, i) => ({
    x: x + w * (0.16 + (0.68 * i) / (n - 1)),
    y: y + h * (0.32 + (i % 2) * 0.32 + (r() - 0.5) * 0.08),
  }));
  ctx.strokeStyle = NIGHT; ctx.lineWidth = 2.5;
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i], c = pts[i + 1];
    ctx.beginPath(); ctx.moveTo(a.x, a.y);
    ctx.bezierCurveTo(a.x + w * 0.12, a.y, c.x - w * 0.12, c.y, c.x, c.y); ctx.stroke();
  }
  // a loop back from the reviewer
  ctx.setLineDash([7, 7]); ctx.strokeStyle = CORAL;
  const L = pts[n - 1], F = pts[0];
  ctx.beginPath(); ctx.moveTo(L.x, L.y + 30); ctx.bezierCurveTo(L.x, y + h * 0.96, F.x, y + h * 0.96, F.x, F.y + 30); ctx.stroke();
  ctx.setLineDash([]);
  const R = Math.min(w, h) * 0.1;
  pts.forEach((p, i) => {
    ctx.fillStyle = i === n - 1 ? CORAL : i === 0 ? INDIGO : NIGHT;
    ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2); ctx.fill();
    font(ctx, 760, R * 0.62, "condensed");
    ctx.fillStyle = i === n - 1 ? NIGHT : PAPER; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(labels[i % labels.length], p.x, p.y + 1);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  });
}

function panelSystems(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, b: Build) {
  const r = rand(b.seed);
  ctx.fillStyle = "#f7fbff"; ctx.fillRect(x, y, w, h);
  const cx = x + w * 0.5, cy = y + h * 0.52;
  const tiles = ["CRM", "ERP", "DW", "Chat", "Mail", "Docs"];
  const n = 4 + Math.floor(r() * 3);
  const T = Math.min(w, h) * 0.17;
  const pos = tiles.slice(0, n).map((t, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2 + r() * 0.2;
    return { t, x: cx + Math.cos(a) * w * 0.33, y: cy + Math.sin(a) * h * 0.32 };
  });
  ctx.strokeStyle = "rgba(28,43,40,.35)"; ctx.lineWidth = 2;
  pos.forEach((p) => { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(p.x, p.y); ctx.stroke(); });
  pos.forEach((p, i) => {
    rr(ctx, p.x - T / 2, p.y - T / 2, T, T, T * 0.24);
    ctx.fillStyle = i === 0 ? INDIGO : "#ffffff"; ctx.fill();
    ctx.strokeStyle = "rgba(28,43,40,.25)"; ctx.stroke();
    mono(ctx, T * 0.26, 600);
    ctx.fillStyle = i === 0 ? PAPER : "#1c2b28"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(p.t, p.x, p.y);
  });
  // the hub with a lock: scoped access
  const H = T * 1.1;
  ctx.fillStyle = "#1c2b28"; ctx.beginPath(); ctx.arc(cx, cy, H * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = LAV; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy - H * 0.08, H * 0.16, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = LAV; rr(ctx, cx - H * 0.24, cy - H * 0.08, H * 0.48, H * 0.34, 5); ctx.fill();
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
}

const PANELS = [panelAgent, panelOps, panelMulti, panelSystems];

/* ───────── photos ───────── */
const photos = new Map<string, HTMLImageElement>();
/** Starts loading every photo once; calls onEach(src) as each one is ready to draw (call redraw from it). */
export function loadPhotos(srcs: string[], onEach: (src: string) => void) {
  srcs.forEach((src) => {
    if (photos.has(src)) return;
    const im = new Image();
    im.src = src;
    // decode() decodes off the main thread; drawn undecoded, the canvas would decode it on the main thread
    im.decode().then(() => { photos.set(src, im); onEach(src); }, () => {});
  });
}
function photoPanel(ctx: CanvasRenderingContext2D, im: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / im.naturalWidth, h / im.naturalHeight);
  const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
  ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  // a light navy grade so twelve different photographers read as one set
  ctx.fillStyle = "rgba(28,43,40,.16)";
  ctx.fillRect(x, y, w, h);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, "rgba(247,250,249,.06)"); g.addColorStop(1, "rgba(9,17,16,.22)");
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}

/* ───────── the brand pill: dot + name ───────── */
function pill(ctx: CanvasRenderingContext2D, name: string, right: number, cy: number, size: number, ink: string, bg: string) {
  font(ctx, 800, size, "condensed");
  const tr = -0.02 * size;
  const tw = trackedW(ctx, name, tr);
  const oR = size * 0.36, iR = oR * 0.42, gap = size * 0.28;
  const sx = right - (oR * 2 + gap + tw);
  ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(sx + oR, cy, oR, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(sx + oR, cy, iR, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = ink; ctx.textBaseline = "middle";
  tracked(ctx, name, sx + oR * 2 + gap, cy + size * 0.04, tr);
  ctx.textBaseline = "alphabetic";
  return oR * 2 + gap + tw;
}

export function drawCardArt(canvas: HTMLCanvasElement, b: Build) {
  const k = PHASES[b.kind];
  const ctx = canvas.getContext("2d")!;
  const W = ART_W, H = ART_H, m = 30;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = k.colour; ctx.fillRect(0, 0, W, H);
  const im = photos.get(b.photo);
  const panel = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, bb: Build) =>
    im ? photoPanel(c, im, x, y, w, h) : PANELS[bb.kind](c, x, y, w, h, bb);
  const clipPanel = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.save(); rr(ctx, x, y, w, h, r); ctx.clip(); panel(ctx, x, y, w, h, b); ctx.restore();
  };

  if (b.layout === "band") {
    clipPanel(m, 168, W - m * 2, H - m - 168, 20);
    const size = fit(ctx, b.headline, 800, 70, 640, "condensed", -0.025);
    font(ctx, 800, size, "condensed");
    const lh = size * 0.94;
    const top = (168 - b.headline.length * lh) / 2 + lh * 0.8;
    ctx.fillStyle = k.ink;
    b.headline.forEach((l, i) => tracked(ctx, l, 42, top + i * lh, -0.025 * size));
    pill(ctx, b.name, W - 40, 64, 34, k.ink, k.colour);
  } else if (b.layout === "side") {
    clipPanel(250, m, W - m - 250, H - m * 2, 20);
    const up = b.headline.map((l) => l.toUpperCase());
    const size = fit(ctx, up, 900, 112, H - m * 2 - 16, "extra-condensed", -0.02);
    font(ctx, 900, size, "extra-condensed");
    const lh = size * 0.88;
    ctx.save(); ctx.translate(38, H - 34); ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = k.ink;
    up.forEach((l, i) => tracked(ctx, l, 0, size * 0.82 + i * lh, -0.02 * size));
    ctx.restore();
    // pill on its own chip so it reads over any panel
    font(ctx, 800, 30, "condensed");
    const pw = trackedW(ctx, b.name, -0.6) + 70;
    rr(ctx, W - 56 - pw, 50, pw, 54, 27); ctx.fillStyle = k.colour; ctx.fill();
    pill(ctx, b.name, W - 56 - 22, 77, 30, k.ink, k.colour);
  } else {
    const pad = 18;
    ctx.save(); rr(ctx, pad, pad, W - pad * 2, H - pad * 2, 22); ctx.clip();
    panel(ctx, pad, pad, W - pad * 2, H - pad * 2, b);
    const g = ctx.createLinearGradient(0, H * 0.4, 0, H);
    g.addColorStop(0, "rgba(28,43,40,0)"); g.addColorStop(1, "rgba(28,43,40,.78)");
    ctx.fillStyle = g; ctx.fillRect(pad, pad, W - pad * 2, H - pad * 2);
    ctx.restore();
    const size = fit(ctx, b.headline, 800, 76, W - pad * 2 - 96, "condensed", -0.03);
    font(ctx, 800, size, "condensed");
    const lh = size * 0.92;
    const first = H - 62 - (b.headline.length - 1) * lh;
    ctx.fillStyle = "#ffffff";
    b.headline.forEach((l, i) => tracked(ctx, l, 58, first + i * lh, -0.03 * size));
    font(ctx, 800, 30, "condensed");
    const pw = trackedW(ctx, b.name, -0.6) + 70;
    rr(ctx, W - 40 - pw, 40, pw, 54, 27); ctx.fillStyle = k.colour; ctx.fill();
    pill(ctx, b.name, W - 40 - 22, 67, 30, k.ink, k.colour);
  }
}
