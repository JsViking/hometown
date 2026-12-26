// The shops seen through their windows. Each room is three painted pictures one behind another (the far wall, the counters, whatever stands by the glass) in a box with a floor and a lit ceiling; the shader finds where the line of sight meets them.
import { mirrors } from './around';
import * as THREE from 'three/webgpu';
import { rng } from './map';
import { EVENING } from './hour';
import { T } from './util';
import { OVERCAST } from './weather';
import { sight } from './rooms';
import type { Face } from './places';

const WIDE = 6.4, TALL = 3.2, PX = 200, W = WIDE * PX, H = TALL * PX;
type Pen = ReturnType<typeof pen>;
/** Draws in metres, up is up. */
function pen(g: CanvasRenderingContext2D, seed: number) {
  const r = rng(seed), pick = <A>(a: readonly A[]) => a[(r() * a.length) | 0];
  const X = (x: number) => x * PX, Y = (y: number) => H - y * PX;
  const rect = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(X(x), Y(y + h), w * PX, h * PX); };
  const oval = (x: number, y: number, a: number, b: number, c: string, turn = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(X(x), Y(y), a * PX, b * PX, turn, 0, 7); g.fill(); };
  const poly = (p: [number, number][], c: string) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.fill(); };
  /** Shade from the first colour at the top to the second at the foot. */
  const fall = (x: number, y: number, w: number, h: number, a: string, b: string) => { const k = g.createLinearGradient(0, Y(y + h), 0, Y(y)); k.addColorStop(0, a); k.addColorStop(1, b); g.fillStyle = k; g.fillRect(X(x), Y(y + h), w * PX, h * PX); };
  /** Something round and upright: light on the left, dark at the edges. */
  const round = (x: number, y: number, w: number, h: number) => { const k = g.createLinearGradient(X(x), 0, X(x + w), 0); k.addColorStop(0, 'rgba(0,0,0,.4)'); k.addColorStop(0.3, 'rgba(255,255,255,.28)'); k.addColorStop(0.55, 'rgba(0,0,0,0)'); k.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = k; g.fillRect(X(x), Y(y + h), w * PX, h * PX); };
  const text = (t: string, x: number, y: number, h: number, c: string, font = '700', align: CanvasTextAlign = 'center') => { g.fillStyle = c; g.font = `${font} ${h * PX}px Arial, sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, X(x), Y(y)); };
  const line = (p: [number, number][], w: number, c: string) => { g.strokeStyle = c; g.lineWidth = w * PX; g.lineCap = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); };
  return { g, r, pick, rect, oval, poly, fall, round, text, line };
}

const BRIGHT = ['#c8281e', '#e0a51c', '#2c6cb0', '#3f8f3a', '#e9e4d8', '#d9702a', '#7a2d6b', '#f0d24a', '#8c1d22', '#1f3f7a', '#d8c39a', '#5b3a22'];
type Goods = (p: Pen, x: number, y: number, h: number) => number;
/** A few packets of one kind side by side; returns the width taken. */
const packets: Goods = (p, x, y, h) => {
  const kind = (p.r() * 5) | 0, c = p.pick(BRIGHT), d = p.pick(BRIGHT), n = 2 + ((p.r() * 4) | 0), w = [0.1, 0.075, 0.075, 0.13, 0.085][kind], t = Math.min(h * 0.9, [0.24, 0.27, 0.13, 0.2, 0.2][kind] * (0.85 + p.r() * 0.3));
  for (let i = 0; i < n; i++) {
    const a = x + i * w, b = w * 0.92;
    if (kind === 1) { p.rect(a + b * 0.1, y, b * 0.8, t * 0.68, c); p.rect(a + b * 0.33, y + t * 0.66, b * 0.34, t * 0.26, c); p.rect(a + b * 0.3, y + t * 0.9, b * 0.4, t * 0.1, d); p.rect(a + b * 0.1, y + t * 0.18, b * 0.8, t * 0.28, '#efe9da'); p.round(a + b * 0.1, y, b * 0.8, t * 0.68); }
    else if (kind === 2) { p.rect(a, y, b, t * 0.86, c); p.rect(a + 0.004, y + t * 0.84, b - 0.008, t * 0.16, d); p.rect(a, y + t * 0.2, b, t * 0.42, '#eee7d6'); p.round(a, y, b, t); }
    else if (kind === 3) { p.poly([[a, y], [a + b, y], [a + b * 0.95, y + t], [a + b * 0.05, y + t]], c); p.oval(a + b / 2, y + t * 0.55, b * 0.33, t * 0.2, d); p.rect(a + b * 0.05, y + t * 0.93, b * 0.9, t * 0.05, '#f2eee4'); p.round(a, y, b, t); }
    else { p.rect(a, y, b, t, c); p.rect(a, y + t * 0.58, b, t * 0.2, d); p.rect(a + b * 0.15, y + t * 0.18, b * 0.7, t * 0.24, '#f0ebdd'); p.rect(a + b - 0.006, y, 0.006, t, 'rgba(0,0,0,.35)'); }
  }
  return n * w + 0.012;
};
const BREAD = ['#c98237', '#b86a26', '#d99a4c', '#8a4a1e', '#a65c24', '#dba75e'];
const loaves: Goods = (p, x, y, h) => {
  const kind = (p.r() * 4) | 0, c = p.pick(BREAD), n = 3 + ((p.r() * 3) | 0), w = [0.2, 0.13, 0.09, 0.16][kind], t = Math.min(h * 0.85, [0.12, 0.09, 0.075, 0.15][kind]);
  for (let row = kind === 3 ? 0 : 1; row >= 0; row--) for (let i = 0; i < n - row; i++) {
    const a = x + (i + 0.5 + row * 0.5) * w, b = y + t * 0.5 + row * t * 0.72;
    p.oval(a, b, w * 0.52, t * 0.52, '#5f3112'); p.oval(a, b + t * 0.05, w * 0.48, t * 0.46, c); p.oval(a - w * 0.08, b + t * 0.2, w * 0.28, t * 0.18, 'rgba(255,226,160,.45)');
    if (kind !== 2) for (const q of [-0.2, 0, 0.2]) p.line([[a + q * w - 0.012, b + t * 0.02], [a + q * w + 0.014, b + t * 0.34]], 0.009, 'rgba(250,222,170,.75)');
  }
  return n * w + 0.05;
};
const boxes: Goods = (p, x, y, h) => {
  const n = 2 + ((p.r() * 5) | 0), w = 0.045 + p.r() * 0.07, t = Math.min(h * 0.88, 0.09 + p.r() * 0.13), c = p.pick(['#2f7fc1', '#2f9a55', '#d2452f', '#e29a2a', '#7d4fa0', '#1f9aa0']);
  for (let i = 0; i < n; i++) { const a = x + i * w; p.rect(a, y, w * 0.93, t, '#f3f4f1'); p.rect(a, y + t * 0.62, w * 0.93, t * 0.2, c); p.rect(a + w * 0.12, y + t * 0.3, w * 0.55, t * 0.09, '#9aa3a8'); p.rect(a + w * 0.89, y, w * 0.04, t, 'rgba(0,0,0,.3)'); }
  return n * w + 0.01;
};
const shoes: Goods = (p, x, y) => {
  const c = p.pick(['#2a1a12', '#5c3219', '#15161a', '#8c5a2e', '#7a1f22', '#d8d2c4']), boot = p.r() < 0.35;
  for (const q of [0, 0.13]) { const a = x + q; p.poly([[a, y + 0.012], [a + 0.24, y + 0.012], [a + 0.24, y + 0.045], [a + 0.13, y + 0.1], [a + 0.09, y + (boot ? 0.27 : 0.11)], [a, y + (boot ? 0.27 : 0.12)]], c); p.rect(a, y, 0.24, 0.016, '#0d0b0a'); p.line([[a + 0.1, y + 0.09], [a + 0.21, y + 0.05]], 0.007, 'rgba(255,255,255,.3)'); }
  return 0.42;
};
const jugs: Goods = (p, x, y, h) => {
  const n = 2 + ((p.r() * 3) | 0), w = 0.1, t = Math.min(h * 0.85, 0.22), c = p.pick(['#f3f1e8', '#f3f1e8', '#e6a92c', '#b9481f', '#8f9f3a']);
  for (let i = 0; i < n; i++) { const a = x + i * w; p.rect(a + 0.008, y, w * 0.84, t * 0.8, c); p.rect(a + 0.022, y + t * 0.8, w * 0.56, t * 0.2, p.pick(['#3f8f3a', '#2c6cb0', '#c8281e'])); p.rect(a + 0.008, y + t * 0.22, w * 0.84, t * 0.3, 'rgba(70,130,70,.55)'); p.round(a + 0.008, y, w * 0.84, t); }
  return n * w + 0.02;
};
/** Shelves full of goods from x0 to x1, the boards at the heights given; `tag` colours the price strip. */
function shelves(p: Pen, x0: number, x1: number, at: number[], top: number, goods: Goods, back: string, board: string, tag?: string) {
  p.rect(x0, at[0] - 0.05, x1 - x0, top - at[0] + 0.05, back);
  at.forEach((y, i) => {
    const h = (at[i + 1] ?? top) - y - 0.05;
    p.fall(x0, y, x1 - x0, h + 0.05, 'rgba(0,0,0,.5)', 'rgba(0,0,0,.08)');
    for (let x = x0 + 0.03; ;) { const probe = goods(p, x, y, h); x += probe; if (x > x1 - 0.42) break; }
    p.fall(x0, y + h * 0.55, x1 - x0, h * 0.45 + 0.05, 'rgba(0,0,0,.42)', 'rgba(0,0,0,0)');
    p.rect(x0, y - 0.035, x1 - x0, 0.035, board);
    if (tag) for (let x = x0 + 0.05; x < x1 - 0.1; x += 0.13 + p.r() * 0.1) p.rect(x, y - 0.034, 0.07, 0.03, tag);
  });
  for (const x of [x0, x1 - 0.035]) { p.rect(x, at[0] - 0.05, 0.035, top - at[0] + 0.05, board); p.rect(x + 0.028, at[0] - 0.05, 0.007, top - at[0] + 0.05, 'rgba(0,0,0,.4)'); }
}
/** A tall cold cabinet with its own light behind glass doors. */
function fridge(p: Pen, x: number, w: number, head: string, name: string, goods: Goods = packets) {
  p.rect(x, 0, w, 2.15, '#d7dadb'); p.rect(x + 0.04, 0.2, w - 0.08, 1.66, '#f4f8fa');
  for (const y of [0.24, 0.56, 0.88, 1.2, 1.52]) { for (let a = x + 0.06; a < x + w - 0.34;) a += goods(p, a, y, 0.28); p.rect(x + 0.04, y - 0.02, w - 0.08, 0.018, '#aab3b8'); }
  p.rect(x + 0.04, 1.8, w - 0.08, 0.05, '#ffffff'); p.rect(x, 1.87, w, 0.28, head); p.text(name, x + w / 2, 2.01, 0.13, '#ffffff');
  const n = Math.round(w / 0.7); for (let i = 0; i <= n; i++) p.rect(x + ((w - 0.03) * i) / n, 0.18, 0.03, 1.7, '#8d969b'); for (let i = 0; i < n; i++) { p.rect(x + ((w - 0.03) * (i + 1)) / n - 0.05, 0.8, 0.018, 0.5, '#40474b'); p.poly([[x + (w * (i + 0.15)) / n, 0.22], [x + (w * (i + 0.35)) / n, 0.22], [x + (w * (i + 0.75)) / n, 1.84], [x + (w * (i + 0.55)) / n, 1.84]], 'rgba(255,255,255,.13)'); }
  p.rect(x, 0, w, 0.18, '#565d61');
}
/** A glass counter with trays inside. */
function counter(p: Pen, x: number, w: number, foot: string, inside: Goods, h = 1.25) {
  p.rect(x, 0, w, 0.5, foot); p.fall(x, 0, w, 0.5, 'rgba(255,255,255,.12)', 'rgba(0,0,0,.35)'); for (let a = x + 0.6; a < x + w - 0.1; a += 0.6) p.rect(a, 0.05, 0.008, 0.42, 'rgba(0,0,0,.35)');
  p.rect(x, 0.5, w, h - 0.5, '#e9ddc4'); p.fall(x, 0.5, w, h - 0.5, '#fff6de', '#b9a684');
  for (const y of [0.53, 0.5 + (h - 0.5) * 0.52]) { p.rect(x, y - 0.02, w, 0.022, '#c9ced0'); for (let a = x + 0.04; a < x + w - 0.42;) { p.rect(a + 0.01, y + 0.005, 0.07, 0.05, '#fdfdf6'); a += inside(p, a, y, (h - 0.5) * 0.42) + 0.03; } }
  p.poly([[x + w * 0.1, 0.5], [x + w * 0.2, 0.5], [x + w * 0.34, h], [x + w * 0.24, h]], 'rgba(255,255,255,.16)');
  p.rect(x, h - 0.03, w, 0.045, '#aeb5b8'); p.rect(x, 0.48, w, 0.03, '#8b9296'); for (const a of [x, x + w - 0.025]) p.rect(a, 0.5, 0.025, h - 0.5, '#9aa2a6');
}
const till = (p: Pen, x: number, y: number) => { p.rect(x, y, 0.36, 0.1, '#2b2f33'); p.rect(x + 0.14, y + 0.1, 0.05, 0.1, '#3a3f44'); p.rect(x, y + 0.17, 0.36, 0.25, '#1d2125'); p.rect(x + 0.02, y + 0.19, 0.32, 0.21, '#5f9fc0'); for (let i = 0; i < 4; i++) p.rect(x + 0.04, y + 0.34 - i * 0.035, 0.14 + p.r() * 0.12, 0.014, '#e8f3f7'); };
const fruit = (p: Pen, x: number, y: number, w: number) => {
  const c = p.pick([['#c4231c', '#e0533a'], ['#e88a1a', '#f5b04a'], ['#7fae2c', '#a9cf52'], ['#e6c52a', '#f6e27a'], ['#6b2548', '#94466f'], ['#d8402a', '#ee7a5a'], ['#4d7f2a', '#76a849'], ['#b98a52', '#d5ae7c']]), k = 0.034 + p.r() * 0.018;
  p.rect(x, y, w, 0.2, '#3a2413');
  for (let j = 0; j < 4; j++) for (let a = x + k + (j % 2) * k; a < x + w - k * 0.7; a += k * 1.85) { const b = y + 0.15 + j * k * 1.15 + Math.sin(((a - x) / w) * Math.PI) * 0.04; if (j > 1 && Math.abs(a - x - w / 2) > w * (0.52 - j * 0.09)) continue; p.oval(a, b, k, k * 0.95, 'rgba(0,0,0,.45)'); p.oval(a, b + 0.003, k * 0.92, k * 0.88, c[0]); p.oval(a - k * 0.25, b + k * 0.3, k * 0.4, k * 0.34, c[1]); }
  for (let i = 0; i < 2; i++) { p.rect(x, y + i * 0.085, w, 0.07, i ? '#c79a5e' : '#b88a4e'); p.rect(x, y + i * 0.085, w, 0.01, 'rgba(0,0,0,.35)'); }
  p.rect(x + w * 0.32, y + 0.12, w * 0.36, 0.13, '#fbfaf2'); p.rect(x + w * 0.37, y + 0.2, w * 0.24, 0.018, '#3c4146'); p.text(String(60 + ((p.r() * 30) | 0) * 10), x + w / 2, y + 0.158, 0.06, '#c3221b');
};
const plant = (p: Pen, x: number, y: number, h: number) => { p.poly([[x - 0.12, y + 0.24], [x + 0.12, y + 0.24], [x + 0.09, y], [x - 0.09, y]], '#8d5033'); for (let i = 0; i < 26; i++) { const a = (p.r() - 0.5) * 2.3, l = h * (0.45 + p.r() * 0.55), c = p.pick(['#2f6a2c', '#3f8238', '#23521f', '#5a9a48']), tx = x + Math.sin(a) * l * 0.62, ty = y + 0.24 + Math.cos(a) * l * 0.85; p.line([[x, y + 0.24], [tx, ty]], 0.007, '#2c5426'); p.oval(tx, ty, 0.075, 0.028, c, -a - 0.6); } };

/** Racks of numbered cells with parcels: cardboard, and bags of the shop's own colours. */
const parcels = (p: Pen, x: number, w: number, bags: string[], mark: string) => {
  const cols = Math.round(w / 0.52), d = w / cols, rows = 5, h = 0.41; p.rect(x, 0.08, w, rows * h + 0.04, '#e9ebee');
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = x + i * d, y = 0.12 + j * h; p.fall(a + 0.02, y, d - 0.04, h - 0.04, 'rgba(20,24,34,.62)', 'rgba(20,24,34,.22)');
    for (let q = a + 0.035; q < a + d - 0.16;) {
      const b = Math.min(0.12 + p.r() * 0.2, a + d - 0.03 - q), t = (h - 0.09) * (0.45 + p.r() * 0.5), c = p.r() < 0.5 ? p.pick(['#b98d57', '#c79c66', '#a97c48']) : p.pick(bags);
      p.rect(q, y, b, t, c); p.fall(q, y, b, t, 'rgba(255,255,255,.14)', 'rgba(0,0,0,.25)'); if (b > 0.1) { p.rect(q + b * 0.2, y + t * 0.42, b * 0.55, t * 0.3, '#f7f7f4'); p.rect(q + b * 0.26, y + t * 0.5, b * 0.4, t * 0.06, '#2a2d30'); } q += b + 0.012;
    }
    p.rect(a, y - 0.035, d, 0.035, '#f6f7f8'); p.rect(a + d * 0.32, y - 0.034, d * 0.36, 0.032, mark); p.rect(a, y, 0.018, h, '#cdd1d6');
  }
  p.rect(x + w - 0.018, 0.08, 0.018, rows * h + 0.04, '#cdd1d6');
};
/** The desk where parcels are handed out, with a scanner and a screen, and fitting rooms behind curtains beside it. */
const handing = (p: Pen, main: string, dark: string, name: string) => {
  p.rect(0.3, 0, 3.1, 1, '#f3f4f6'); p.rect(0.3, 0.12, 3.1, 0.62, main); p.fall(0.3, 0, 3.1, 1, 'rgba(255,255,255,.12)', 'rgba(0,0,0,.28)'); p.text(name, 1.85, 0.43, 0.32, '#ffffff', '800'); p.rect(0.26, 1, 3.18, 0.05, '#cfd4d8');
  till(p, 0.7, 1.05); till(p, 2.5, 1.05); p.rect(1.5, 1.05, 0.42, 0.26, '#b98d57'); p.rect(1.68, 1.05, 0.06, 0.26, '#d8c08c'); p.rect(1.55, 1.31, 0.3, 0.12, '#c79c66');
  for (const x of [4.15, 5.2]) { p.rect(x, 0, 0.95, 2.2, '#e4e6ea'); p.rect(x + 0.05, 0.12, 0.85, 1.96, main); for (let i = 0; i < 8; i++) p.fall(x + 0.05 + i * 0.106, 0.12, 0.05, 1.96, 'rgba(0,0,0,.12)', 'rgba(0,0,0,.4)'); p.rect(x, 2.08, 0.95, 0.04, '#8f979b'); p.rect(x, 2.12, 0.95, 0.2, dark); p.text('ПРИМЕРОЧНАЯ', x + 0.475, 2.215, 0.095, '#ffffff'); }
};
/** A tooth: a crown with two hollows and two roots. */
const tooth = (p: Pen, x: number, y: number, k: number, c: string) => { p.oval(x - 0.22 * k, y + 0.2 * k, 0.27 * k, 0.3 * k, c); p.oval(x + 0.22 * k, y + 0.2 * k, 0.27 * k, 0.3 * k, c); p.rect(x - 0.3 * k, y - 0.1 * k, 0.6 * k, 0.45 * k, c); p.poly([[x - 0.45 * k, y + 0.1 * k], [x - 0.02 * k, y + 0.1 * k], [x - 0.08 * k, y - 0.2 * k], [x - 0.2 * k, y - 0.6 * k], [x - 0.3 * k, y - 0.55 * k]], c); p.poly([[x + 0.45 * k, y + 0.1 * k], [x + 0.02 * k, y + 0.1 * k], [x + 0.08 * k, y - 0.2 * k], [x + 0.2 * k, y - 0.6 * k], [x + 0.3 * k, y - 0.55 * k]], c); };

const KINDS = ['bakery', 'grocery', 'magnit', 'kitchen', 'pharmacy', 'farm', 'greens', 'shoes', 'post', 'salon', 'ozon', 'wildberries', 'dentist'] as const;
export type Kind = (typeof KINDS)[number];
/** The far wall, the middle row, what stands by the window; the last two on clear ground. */
const DRAW: Record<Kind, [(p: Pen) => void, (p: Pen) => void, (p: Pen) => void]> = {
  bakery: [(p) => {
    p.rect(0, 0, WIDE, TALL, '#c9a878'); for (let y = 0; y < TALL; y += 0.075) for (let x = (Math.round(y / 0.075) % 2) * 0.11; x < WIDE; x += 0.22) p.rect(x, y, 0.21, 0.066, p.pick(['#b98f62', '#c39a6b', '#ae8257', '#c9a377']));
    shelves(p, 0.15, 2.35, [0.95, 1.3, 1.65, 2], 2.35, loaves, '#6b4526', '#8d5f35', '#fbf5e4'); shelves(p, 4.35, 6.25, [0.95, 1.3, 1.65, 2], 2.35, loaves, '#6b4526', '#8d5f35', '#fbf5e4');
    // the oven, and the price list over it in chalk
    p.rect(2.55, 0, 1.6, 1.68, '#9ba1a4'); p.fall(2.55, 0, 1.6, 1.68, 'rgba(255,255,255,.35)', 'rgba(0,0,0,.3)'); for (const y of [0.3, 0.74, 1.18]) { p.rect(2.65, y, 1.15, 0.36, '#1d1512'); p.fall(2.69, y + 0.04, 1.07, 0.28, '#ffb648', '#a34812'); for (let i = 0; i < 6; i++) p.oval(2.8 + i * 0.17, y + 0.12, 0.075, 0.05, '#8a4a1a'); p.rect(2.7, y + 0.37, 1.05, 0.02, '#e4e8ea'); p.oval(3.98, y + 0.24, 0.035, 0.035, '#33383b'); }
    p.rect(2.5, 1.82, 1.7, 0.95, '#5e3d22'); p.rect(2.55, 1.87, 1.6, 0.85, '#20241f'); p.text('ВЫПЕЧКА', 3.35, 2.6, 0.13, '#f3e6bd');
    ['Хлеб', 'Батон', 'Слойка', 'Пирожок', 'Кофе'].forEach((t, i) => { p.text(t, 2.64, 2.43 - i * 0.115, 0.085, '#e9ede4', '400', 'left'); p.text(String([55, 48, 70, 60, 120][i]), 4.05, 2.43 - i * 0.115, 0.085, '#f0c97a', '700', 'right'); });
  }, (p) => {
    counter(p, 0.35, 3.5, '#6d4629', loaves); counter(p, 4.15, 1.5, '#6d4629', loaves); till(p, 3.35, 1.27);
    p.rect(4.35, 1.26, 0.46, 0.42, '#33373a'); p.rect(4.39, 1.52, 0.38, 0.12, '#a9b0b4'); p.rect(4.44, 1.3, 0.28, 0.14, '#0f1112'); p.rect(4.52, 1.3, 0.1, 0.08, '#f3f0e8'); for (let i = 0; i < 4; i++) p.rect(4.92 + i * 0.09, 1.27, 0.075, 0.12 + (i % 2) * 0.1, '#e8dcc4');
  }, (p) => {
    for (const [x, w] of [[0.3, 0.62], [1.7, 0.55], [3.3, 0.7], [5.1, 0.6]]) { p.poly([[x, 0.72], [x + w, 0.72], [x + w * 0.92, 0.5], [x + w * 0.08, 0.5]], '#8a5b2c'); for (let i = 0; i < 9; i++) p.line([[x + (w * i) / 8, 0.71], [x + (w * (i + (i < 4 ? 0.6 : -0.6))) / 8, 0.52]], 0.01, '#b98445'); const n = Math.floor(w / 0.12); for (let i = 0; i < n; i++) { const a = x + 0.07 + i * 0.12, c = p.pick(BREAD); p.oval(a, 0.78, 0.05, 0.16, '#5f3112', 0.25); p.oval(a, 0.785, 0.042, 0.15, c, 0.25); for (const q of [-0.07, 0, 0.07]) p.line([[a - 0.02, 0.78 + q], [a + 0.025, 0.8 + q]], 0.008, '#f0d29a'); } p.rect(x, 0.69, w, 0.035, '#9d6c36'); }
  }],
  grocery: [(p) => {
    p.rect(0, 0, WIDE, TALL, '#d9d8cf'); fridge(p, 0.1, 1.4, '#1f5fa8', 'НАПИТКИ'); fridge(p, 1.55, 1.4, '#2b8f57', 'МОЛОКО', jugs); shelves(p, 3.1, 4.7, [0.15, 0.5, 0.85, 1.2, 1.55, 1.9], 2.25, packets, '#c9c4b6', '#e8e6dd', '#ffe25a'); shelves(p, 4.75, 6.35, [0.15, 0.5, 0.85, 1.2, 1.55, 1.9], 2.25, packets, '#c9c4b6', '#e8e6dd', '#ffe25a');
    p.rect(3.1, 2.33, 3.25, 0.3, '#7b2c22'); p.text('БАКАЛЕЯ', 4.72, 2.48, 0.18, '#f6ecd2');
  }, (p) => {
    const cold: Goods = (q, x, y) => { const c = q.pick(['#a5382c', '#c7614a', '#7c2820', '#e8c66a', '#f0dca0']); for (let i = 0; i < 3; i++) { q.oval(x + 0.09 + i * 0.13, y + 0.07, 0.085, 0.065, '#4a1712', -0.3); q.oval(x + 0.09 + i * 0.13, y + 0.074, 0.076, 0.057, c, -0.3); q.oval(x + 0.07 + i * 0.13, y + 0.09, 0.03, 0.014, 'rgba(255,255,255,.4)', -0.3); } return 0.44; };
    counter(p, 0.2, 2.6, '#8f2a22', cold); counter(p, 3.9, 2.2, '#8f2a22', cold); till(p, 2.35, 1.27); p.rect(4.3, 1.27, 0.4, 0.08, '#d3d7d8'); p.rect(4.33, 1.35, 0.34, 0.02, '#8f979b'); p.rect(4.48, 1.35, 0.03, 0.3, '#b9bec0'); p.rect(4.37, 1.6, 0.25, 0.13, '#22272a'); p.text('0.450', 4.5, 1.665, 0.07, '#7df0a0');
  }, (p) => { for (let i = 0; i < 6; i++) { if (i === 3) continue; fruit(p, 0.15 + i * 1.02, 0.62, 0.62); p.rect(0.2 + i * 1.02, 0, 0.04, 0.62, '#6d4c2a'); p.rect(0.68 + i * 1.02, 0, 0.04, 0.62, '#6d4c2a'); fruit(p, 0.15 + i * 1.02, 0.2, 0.62); } }],
  magnit: [(p) => {
    p.rect(0, 0, WIDE, TALL, '#eceeee'); p.rect(0, 2.3, WIDE, 0.42, '#d3121b'); p.text('МОЛОКО', 1.05, 2.51, 0.22, '#ffffff'); p.text('ОВОЩИ', 3.2, 2.51, 0.22, '#ffffff'); p.text('БАКАЛЕЯ', 5.3, 2.51, 0.22, '#ffffff');
    fridge(p, 0.02, 2.1, '#a30d15', '', jugs); for (const x of [2.15, 3.55, 4.95]) shelves(p, x, x + 1.4, [0.12, 0.46, 0.8, 1.14, 1.48, 1.82], 2.18, packets, '#dcdfe0', '#f3f4f4', '#ffd83a');
  }, (p) => { for (const x of [0.25, 3.45]) { shelves(p, x, x + 2.3, [0.12, 0.44, 0.76, 1.08, 1.4], 1.68, packets, '#cfd3d5', '#eef0f0', '#ffd83a'); p.rect(x, 1.68, 2.3, 0.16, '#d3121b'); p.text(x < 1 ? 'НИЗКАЯ ЦЕНА' : 'СКИДКА', x + 1.15, 1.76, 0.11, '#fff6d6'); } }, (p) => {
    // tills with belts, a numbered lamp over each, baskets
    for (const [i, x] of [0.3, 2.45, 4.6].entries()) { p.rect(x, 0, 1.35, 0.8, '#d5d8da'); p.rect(x, 0.1, 1.35, 0.22, '#d3121b'); p.fall(x, 0, 1.35, 0.8, 'rgba(255,255,255,.2)', 'rgba(0,0,0,.35)'); p.rect(x - 0.02, 0.8, 1.39, 0.05, '#2a2d30'); for (let a = x + 0.08; a < x + 0.65;) a += packets(p, a, 0.85, 0.2); till(p, x + 0.86, 0.9); p.rect(x + 1.2, 0.8, 0.035, 1.3, '#8e979c'); p.rect(x + 1.05, 2, 0.34, 0.34, '#1b7f3f'); p.text(String(i + 1), x + 1.22, 2.17, 0.26, '#ffffff'); }
    for (let i = 0; i < 6; i++) { p.poly([[1.83, 0.02 + i * 0.09], [2.23, 0.02 + i * 0.09], [2.28, 0.17 + i * 0.09], [1.78, 0.17 + i * 0.09]], i % 2 ? '#c31019' : '#a50c14'); p.rect(1.78, 0.155 + i * 0.09, 0.5, 0.018, '#e5474e'); }
  }],
  kitchen: [(p) => {
    p.rect(0, 0, WIDE, TALL, '#dcd6c9'); const set = (x: number, w: number, low: string, high: string, top: string) => {
      const n = Math.round(w / 0.6), d = w / n; p.rect(x, 0, w, 0.1, '#26282a'); p.rect(x, 0.92, w, 0.55, '#f1eee6'); for (let a = x; a < x + w; a += 0.12) p.rect(a, 0.92, 0.006, 0.55, '#cfc9bb'); for (const y of [1.06, 1.2, 1.34]) p.rect(x, y, w, 0.006, '#cfc9bb');
      for (let i = 0; i < n; i++) { p.rect(x + i * d, 0.1, d, 0.78, low); p.fall(x + i * d, 0.1, d, 0.78, 'rgba(255,255,255,.16)', 'rgba(0,0,0,.2)'); p.rect(x + i * d + 0.08, 0.8, d - 0.16, 0.018, '#c9cdce'); p.rect(x + i * d, 0.1, 0.007, 0.78, 'rgba(0,0,0,.45)'); if (i !== 1) { p.rect(x + i * d, 1.47, d, 0.78, high); p.fall(x + i * d, 1.47, d, 0.78, 'rgba(255,255,255,.2)', 'rgba(0,0,0,.12)'); p.rect(x + i * d, 1.47, 0.007, 0.78, 'rgba(0,0,0,.4)'); p.rect(x + i * d + 0.08, 1.5, d - 0.16, 0.016, '#c9cdce'); } }
      p.rect(x + d, 0.16, d, 0.6, '#17191b'); p.rect(x + d + 0.07, 0.22, d - 0.14, 0.34, '#33302e'); p.rect(x + d + 0.05, 0.64, d - 0.1, 0.02, '#d5d9da'); p.poly([[x + d, 1.5], [x + 2 * d, 1.5], [x + d * 1.7, 1.72], [x + d * 1.3, 1.72]], '#a9b0b3'); p.rect(x + d * 1.32, 1.72, d * 0.36, 0.7, '#b9bfc2'); p.fall(x, 1.25, w, 0.22, 'rgba(255,228,160,.75)', 'rgba(255,228,160,0)'); p.rect(x - 0.02, 0.88, w + 0.04, 0.045, top);
      p.line([[x + d * 2.5, 0.92], [x + d * 2.5, 1.18], [x + d * 2.62, 1.22], [x + d * 2.68, 1.12]], 0.022, '#d9dddf'); p.rect(x + d * 1.2, 0.925, 0.18, 0.12, '#b3261e'); };
    set(0.15, 2.9, '#3c5a4c', '#e9e4d6', '#5d4630'); set(3.35, 2.9, '#efece4', '#a9794a', '#2f3133');
  }, (p) => { p.rect(1.5, 0.72, 2.2, 0.06, '#a5713f'); for (const x of [1.6, 3.52]) p.rect(x, 0, 0.07, 0.72, '#7d532c'); for (const x of [1.15, 2.2, 3.7]) { p.rect(x, 0.44, 0.42, 0.05, '#40594d'); p.rect(x, 0.49, 0.05, 0.5, '#2e4238'); p.rect(x, 0.8, 0.4, 0.2, '#40594d'); for (const q of [0, 0.37]) p.rect(x + q, 0, 0.035, 0.45, '#2b2320'); } p.oval(2.6, 0.86, 0.17, 0.08, '#e8e4da'); for (let i = 0; i < 5; i++) p.oval(2.48 + i * 0.06, 0.92, 0.045, 0.045, p.pick(['#c4231c', '#e88a1a', '#7fae2c'])); for (const x of [2.1, 3.1]) { p.rect(x, 2.1, 0.01, 1.1, '#26282a'); p.poly([[x - 0.17, 1.9], [x + 0.18, 1.9], [x + 0.06, 2.12], [x - 0.05, 2.12]], '#c98a2c'); p.oval(x + 0.005, 1.9, 0.12, 0.025, '#fff0c4'); } }, (p) => { plant(p, 5.7, 0, 1); }],
  pharmacy: [(p) => {
    p.rect(0, 0, WIDE, TALL, '#eef3ef'); for (let i = 0; i < 4; i++) { const x = 0.05 + i * 1.6; shelves(p, x, x + 1.5, [0.95, 1.2, 1.45, 1.7, 1.95], 2.2, boxes, '#cfe0d6', '#ffffff', '#8fd0a8'); for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { p.rect(x + j * 0.5, 0.08 + k * 0.28, 0.49, 0.27, '#f7faf8'); p.rect(x + j * 0.5 + 0.17, 0.2 + k * 0.28, 0.15, 0.02, '#7d8a84'); p.rect(x + j * 0.5, 0.08 + k * 0.28, 0.49, 0.012, 'rgba(0,0,0,.25)'); } }
    p.rect(0, 2.28, WIDE, 0.36, '#159150'); p.text('ЛЕКАРСТВА', 1.7, 2.46, 0.2, '#ffffff'); p.text('ВИТАМИНЫ', 4.9, 2.46, 0.2, '#ffffff'); p.rect(3.2, 2.32, 0.09, 0.28, '#ffffff'); p.rect(3.105, 2.415, 0.28, 0.09, '#ffffff');
  }, (p) => { counter(p, 0.2, 5.9, '#1c8a4e', boxes, 1.1); for (let x = 0.25; x < 6; x += 1.45) { p.rect(x, 1.1, 0.035, 0.95, '#b8c2be'); p.rect(x + 0.04, 1.35, 1.36, 0.68, 'rgba(214,236,228,.2)'); } p.rect(0.25, 2.03, 5.83, 0.05, '#b8c2be'); till(p, 2.6, 1.12); }, () => {}],
  farm: [(p) => { p.rect(0, 0, WIDE, TALL, '#d9cba6'); fridge(p, 0.1, 2.1, '#2e7d3a', 'МОЛОЧНОЕ', jugs); shelves(p, 2.4, 4.3, [0.2, 0.6, 1, 1.4, 1.8], 2.2, jugs, '#8a6238', '#a87a48', '#fff7dc'); fridge(p, 4.45, 1.9, '#8f2a22', 'МЯСО'); p.rect(0.2, 2.4, 6, 0.42, '#6b4526'); p.text('СВОЁ · ДОМАШНЕЕ · СВЕЖЕЕ', 3.2, 2.61, 0.24, '#f7e9bd'); }, (p) => { counter(p, 0.4, 5.3, '#7c5530', jugs); till(p, 2.8, 1.27); for (let i = 0; i < 9; i++) { const x = 0.7 + i * 0.6; p.line([[x, 2.35], [x, 2.62]], 0.008, '#4a3a2a'); p.oval(x, 2.15, 0.045, 0.2, '#6d231a'); p.oval(x - 0.012, 2.17, 0.014, 0.15, '#a84a36'); } p.rect(0.4, 2.62, 5.3, 0.035, '#5a4126'); }, () => {}],
  greens: [(p) => { p.rect(0, 0, WIDE, TALL, '#cfd8b4'); for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) fruit(p, 0.06 + i * 0.8, 0.35 + j * 0.46, 0.72); p.rect(0, 2.42, WIDE, 0.36, '#2a7d2c'); p.text('ОВОЩИ', 1.6, 2.6, 0.22, '#fff8d8'); p.text('ФРУКТЫ', 4.8, 2.6, 0.22, '#fff8d8'); }, (p) => { for (let i = 0; i < 7; i++) { if (i === 4) continue; p.rect(0.12 + i * 0.9, 0, 0.78, 0.55, '#7a5430'); p.rect(0.12 + i * 0.9, 0.26, 0.78, 0.02, '#4a3018'); fruit(p, 0.12 + i * 0.9, 0.55, 0.78); } p.rect(3.75, 0, 0.75, 0.9, '#8a6a42'); till(p, 3.95, 0.9); }, () => {}],
  shoes: [(p) => { p.rect(0, 0, WIDE, TALL, '#b7a88c'); shelves(p, 0.05, 2.1, [0.4, 0.8, 1.2, 1.6], 2, shoes, '#4d3826', '#7a5a3a'); shelves(p, 3.7, 6.3, [0.4, 0.8, 1.2, 1.6], 2, shoes, '#4d3826', '#7a5a3a'); p.rect(2.2, 0.95, 1.4, 1.35, '#e2ddcf'); for (let j = 0; j < 7; j++) for (let i = 0; i < 12; i++) { const x = 2.29 + i * 0.11, y = 2.18 - j * 0.18; p.oval(x, y, 0.022, 0.022, p.pick(['#b9923c', '#9aa1a5', '#c7ccce'])); p.rect(x - 0.006, y - 0.09, 0.012, 0.08, '#8d9498'); } p.text('КЛЮЧИ', 2.9, 2.45, 0.17, '#5a1c14'); }, (p) => { p.rect(0.3, 0, 2.7, 1, '#6b4a2e'); p.fall(0.3, 0, 2.7, 1, 'rgba(255,255,255,.12)', 'rgba(0,0,0,.4)'); p.rect(0.26, 1, 2.78, 0.05, '#a98658'); p.rect(0.6, 1.05, 0.5, 0.2, '#2f5a4a'); p.rect(0.7, 1.25, 0.12, 0.25, '#2f5a4a'); p.oval(0.98, 1.36, 0.13, 0.13, '#8f979b'); p.oval(0.98, 1.36, 0.05, 0.05, '#2b2f33'); shoes(p, 1.6, 1.05, 0.3); shoes(p, 2.3, 1.05, 0.3); }, () => {}],
  post: [(p) => { p.rect(0, 0, WIDE, TALL, '#e4e8ec'); p.rect(0, 2.3, WIDE, 0.35, '#1b4fa0'); p.text('ПИСЬМА · ПОСЫЛКИ', 3.2, 2.475, 0.2, '#ffffff'); for (const x of [0.1, 3.4]) { p.rect(x, 0.2, 2.9, 1.95, '#8c9299'); for (const y of [0.24, 0.74, 1.24, 1.74]) { p.fall(x, y, 2.9, 0.45, 'rgba(0,0,0,.45)', 'rgba(0,0,0,.1)'); for (let a = x + 0.05; a < x + 2.5;) { const w = 0.2 + p.r() * 0.25, h = 0.14 + p.r() * 0.24; p.rect(a, y, w, h, p.pick(['#b98d57', '#c79c66', '#a97c48', '#eceeef'])); p.rect(a + w * 0.44, y, w * 0.12, h, '#d8c08c'); p.rect(a + w * 0.08, y + h * 0.55, w * 0.28, h * 0.25, '#f6f6f2'); a += w + 0.03; } p.rect(x, y - 0.03, 2.9, 0.03, '#cfd4d8'); } } }, (p) => { p.rect(0.1, 0, 6.1, 1.05, '#d3d9df'); p.rect(0.1, 0.35, 6.1, 0.2, '#1b4fa0'); p.fall(0.1, 0, 6.1, 1.05, 'rgba(255,255,255,.1)', 'rgba(0,0,0,.35)'); p.rect(0.05, 1.05, 6.2, 0.05, '#7d8890'); for (const [i, x] of [0.3, 2.3, 4.3].entries()) { p.rect(x, 1.1, 0.03, 0.95, '#9aa5ad'); p.rect(x + 1.6, 1.1, 0.03, 0.95, '#9aa5ad'); p.rect(x, 2.03, 1.63, 0.22, '#1b4fa0'); p.text(`Окно ${i + 1}`, x + 0.8, 2.14, 0.13, '#ffffff'); till(p, x + 0.9, 1.1); } }, () => {}],
  salon: [(p) => { p.rect(0, 0, WIDE, TALL, '#e6d3cb'); for (let i = 0; i < 4; i++) { const x = 0.25 + i * 1.6; p.rect(x - 0.04, 0.86, 1.13, 1.38, '#b58a4a'); p.fall(x, 0.9, 1.05, 1.3, '#d5e2e6', '#8fa1a6'); p.poly([[x + 0.1, 0.9], [x + 0.35, 0.9], [x + 0.8, 2.2], [x + 0.55, 2.2]], 'rgba(255,255,255,.35)'); for (let k = 0; k < 6; k++) p.oval(x + 0.05 + k * 0.19, 2.33, 0.045, 0.045, '#fff6dc'); p.rect(x - 0.05, 0.74, 1.15, 0.05, '#f7f2ee'); for (let a = x; a < x + 0.8;) a += boxes(p, a, 0.79, 0.2); } }, (p) => { for (let i = 0; i < 3; i++) { const x = 0.55 + i * 2; p.rect(x + 0.25, 0.08, 0.07, 0.4, '#b9bfc2'); p.oval(x + 0.285, 0.05, 0.26, 0.05, '#8f979b'); p.rect(x, 0.45, 0.57, 0.14, '#5a1f2c'); p.rect(x + 0.04, 0.59, 0.49, 0.6, '#74293a'); p.fall(x + 0.04, 0.59, 0.49, 0.6, 'rgba(255,255,255,.2)', 'rgba(0,0,0,.25)'); p.rect(x - 0.05, 0.68, 0.07, 0.08, '#2a2326'); p.rect(x + 0.55, 0.68, 0.07, 0.08, '#2a2326'); p.rect(x + 0.16, 1.2, 0.25, 0.14, '#5a1f2c'); } }, (p) => { plant(p, 5.3, 0, 0.9); }],
  ozon: [(p) => { p.rect(0, 0, WIDE, TALL, '#eef2f8'); p.rect(0, 2.3, WIDE, 0.4, '#005bff'); p.text('OZON', 1.6, 2.5, 0.27, '#ffffff', '900'); p.text('ПУНКТ ВЫДАЧИ', 4.6, 2.5, 0.22, '#ffffff'); parcels(p, 0.1, 3.05, ['#005bff', '#1f6dff', '#f1117e', '#e9edf5'], '#005bff'); parcels(p, 3.25, 3.05, ['#005bff', '#1f6dff', '#f1117e', '#e9edf5'], '#005bff'); }, (p) => handing(p, '#005bff', '#0a3fa6', 'OZON'), () => {}],
  wildberries: [(p) => { p.rect(0, 0, WIDE, TALL, '#f3edf5'); p.rect(0, 2.3, WIDE, 0.4, '#8b1a9e'); p.text('wildberries', 1.7, 2.5, 0.27, '#ffffff', '800'); p.text('ВЫДАЧА ЗАКАЗОВ', 4.7, 2.5, 0.2, '#ffffff'); parcels(p, 0.1, 3.05, ['#8b1a9e', '#cb11ab', '#5a1a86', '#eee7f0'], '#cb11ab'); parcels(p, 3.25, 3.05, ['#8b1a9e', '#cb11ab', '#5a1a86', '#eee7f0'], '#cb11ab'); }, (p) => handing(p, '#a3159f', '#4b1177', 'wildberries'), (p) => { p.rect(5.2, 0.4, 0.9, 0.08, '#6a2a8e'); p.rect(5.25, 0, 0.05, 0.4, '#8f979b'); p.rect(6, 0, 0.05, 0.4, '#8f979b'); }],
  dentist: [(p) => {
    p.rect(0, 0, WIDE, TALL, '#e9f3f5'); p.rect(0, 0, WIDE, 0.95, '#cfe5ea'); p.rect(0, 0.95, WIDE, 0.03, '#2a93ad');
    tooth(p, 1.15, 1.95, 0.62, '#2a93ad'); tooth(p, 1.15, 1.95, 0.52, '#ffffff'); p.text('ЗУБНОЙ МИР', 2.95, 2.05, 0.31, '#1f7f99', '800'); p.text('стоматология', 2.95, 1.72, 0.17, '#4d8d9c', '400');
    // doors of two surgeries, diplomas between them
    for (const [x, n] of [[4.55, 1], [5.55, 2]]) { p.rect(x - 0.05, 0, 0.9, 2.15, '#b9ced3'); p.rect(x, 0, 0.8, 2.1, '#f8fbfb'); p.rect(x + 0.2, 1.05, 0.4, 0.8, '#bcdfe6'); p.rect(x + 0.68, 0.95, 0.07, 0.03, '#7f8a8e'); p.text(`КАБИНЕТ ${n}`, x + 0.4, 2.3, 0.12, '#1f7f99'); }
    for (let i = 0; i < 5; i++) { const x = 1.95 + i * 0.46; p.rect(x, 1.12, 0.36, 0.27, '#a98548'); p.rect(x + 0.025, 1.145, 0.31, 0.22, '#fbf8ec'); p.rect(x + 0.08, 1.29, 0.2, 0.02, '#8f3a2a'); for (let k = 0; k < 3; k++) p.rect(x + 0.07, 1.25 - k * 0.03, 0.22, 0.007, '#8d9498'); }
  }, (p) => {
    // reception, chairs for those who wait
    p.rect(0.5, 0, 2.9, 1.06, '#ffffff'); p.rect(0.5, 0.2, 2.9, 0.07, '#2a93ad'); p.fall(0.5, 0, 2.9, 1.06, 'rgba(255,255,255,.1)', 'rgba(30,70,80,.35)'); tooth(p, 1.95, 0.68, 0.34, '#2a93ad'); p.rect(0.46, 1.06, 2.98, 0.05, '#9fb6bc'); till(p, 0.9, 1.11); p.rect(2.75, 1.11, 0.24, 0.17, '#f1f1ec'); plant(p, 3.2, 1.1, 0.4);
    for (let i = 0; i < 4; i++) { const x = 4 + i * 0.56; p.rect(x, 0.43, 0.5, 0.08, '#2a8ba3'); p.rect(x + 0.02, 0.55, 0.46, 0.42, '#349cb5'); p.fall(x + 0.02, 0.55, 0.46, 0.42, 'rgba(255,255,255,.2)', 'rgba(0,0,0,.2)'); p.rect(x + 0.05, 0, 0.03, 0.43, '#9aa5a9'); p.rect(x + 0.42, 0, 0.03, 0.43, '#9aa5a9'); }
  }, (p) => { plant(p, 0.5, 0, 1); }],
};

let pictures: THREE.DataArrayTexture | undefined;
function paintAll() {
  if (pictures) return pictures;
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!, data = new Uint8Array(W * H * 4 * KINDS.length * 3);
  c.width = W; c.height = H;
  KINDS.forEach((k, i) => DRAW[k].forEach((draw, j) => { g.clearRect(0, 0, W, H); draw(pen(g, 100 + i * 7 + j)); data.set(g.getImageData(0, 0, W, H).data, (i * 3 + j) * W * H * 4); }));
  const t = pictures = new THREE.DataArrayTexture(data, W, H, KINDS.length * 3);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

let shared: THREE.MeshStandardNodeMaterial | undefined;
function hallGlass() {
  if (shared) return shared;
  const { attribute, vec2, vec3, float, mix, step, smoothstep, texture, int, fract, floor, abs, max, min } = T;
  const m = shared = new THREE.MeshStandardNodeMaterial({ roughness: 0.05, metalness: 0.2 }), all = paintAll();
  const spot = attribute('spot', 'vec4'), room = attribute('room', 'vec4'), kind = attribute('kind', 'vec2'), { d } = sight(), slope = d.xy.div(d.z).toVar();
  const w = room.x, h = room.y, deep = room.z, middle = room.w, close = spot.z, thick = spot.w, first = kind.x.add(0.5).floor().mul(3);
  const look = (n: number, x: any, y: any) => texture(all, vec2(x.div(WIDE), float(1).sub(y.div(TALL)).clamp(0.002, 0.998))).depth(int(first.add(n + 0.5)));
  const safe = (v: any) => mix(float(-1), float(1), step(0, v)).mul(abs(v).max(0.0001)), at = (z: any) => spot.xy.add(slope.mul(z));
  // the wall at the side, the floor or ceiling, the far wall: whichever comes first
  const zx = mix(float(0), w, step(0, slope.x)).sub(spot.x).div(safe(slope.x)).max(0), zy = mix(float(0), h, step(0, slope.y)).sub(spot.y).div(safe(slope.y)).max(0), z = min(deep, min(zx, zy)).toVar(), p = at(z).toVar();
  const far = at(deep), hy = far.y.clamp(0, 3.18), back = look(0, far.x, hy).rgb, aside = look(0, zx.mul(mix(float(1), float(-1), step(0, slope.x))).add(1.7), at(zx).y.clamp(0, 3.18)).rgb.mul(0.78);
  // tiles with a faint shine of the far wall, white ceiling with square lamps
  const near = smoothstep(26, 9, T.positionWorld.distance(T.cameraPosition)), tile = abs(fract(vec2(p.x, z).div(0.6)).sub(0.5)), joint = step(0.488, max(tile.x, tile.y)).mul(near), chess = fract(floor(p.x.div(0.6)).add(floor(z.div(0.6))).mul(0.5)).mul(0.1);
  const mirrored = look(0, p.x, deep.sub(z).mul(0.45).clamp(0, 2.4)).rgb, floors = mix(vec3(0.42, 0.4, 0.36).sub(chess).mul(joint.mul(0.35).oneMinus()), mirrored, 0.2);
  const cell = abs(fract(vec2(p.x.div(1.8), z.div(1.8))).sub(0.5)), lamp = step(max(cell.x, cell.y), 0.165), panel = mix(vec3(0.58, 0.58, 0.55).mul(joint.mul(0.25).oneMinus()), vec3(1.9, 1.86, 1.7), lamp);
  const flat = step(zy, min(zx, deep)), side = step(zx, min(zy, deep));
  let c = mix(mix(back, aside, side), mix(floors, panel, step(0, slope.y)), flat).mul(mix(float(1), float(0.78), z.div(14).min(1)));
  /** One of the painted rows standing in the room, with the shadow at its foot and a flat top where it has one. */
  const stand = (n: number, depth: any, top: any) => {
    const q = at(depth), a = look(n, q.x, q.y.clamp(0, 3.18)), here = step(depth, z).mul(step(0.01, depth)).mul(step(0, q.y)).mul(step(q.y, 3.18));
    const under = smoothstep(0.9, 0, abs(z.sub(depth.add(0.3)))).mul(flat).mul(step(slope.y, 0)); c = c.mul(under.mul(0.45).mul(step(0.01, depth)).oneMinus());
    if (top) { const zt = top.sub(spot.y).div(min(slope.y, float(-0.0001))), x = at(zt).x, on = step(depth, zt).mul(step(zt, depth.add(0.65))).mul(step(zt, z)).mul(step(slope.y, -0.0002)).mul(look(n, x, top.sub(0.06)).a); c = mix(c, vec3(0.44, 0.42, 0.38), on.mul(step(0.01, top))); }
    c = mix(c, a.rgb, a.a.mul(here));
  };
  stand(1, middle, thick); stand(2, close, null);
  m.colorNode = vec3(0.035, 0.042, 0.048);
  m.emissiveNode = c.mul(vec3(1, 0.95, 0.86)).mul(EVENING ? 1 : 0.78).mul(OVERCAST.mul(0.15).oneMinus()).mul(d.z.mul(0.6).add(0.4));
  return mirrors(m, 2.4);
}

/** A room behind a wall: `s0` to `s1` along it, the height of its floor, how high and deep it is, where the middle row and the things by the glass stand; `top` is the height of a counter seen from above. */
export interface Hall { kind: Kind; s0: number; s1: number; floor?: number; high?: number; deep?: number; middle?: number; close?: number; top?: number }
const TOP: Partial<Record<Kind, number>> = { bakery: 1.26, grocery: 1.26, farm: 1.26, pharmacy: 1.11, post: 1.1, kitchen: 0.78, shoes: 1.05, ozon: 1.05, wildberries: 1.05, dentist: 1.1 };
export class Halls {
  private data = { position: [] as number[], normal: [] as number[], spot: [] as number[], room: [] as number[], kind: [] as number[] };
  /** The pane from s0 to s1 and y0 to y1, `o` metres before the wall. */
  pane(f: Face, s0: number, s1: number, y0: number, y1: number, o: number, r: Hall) {
    const { floor = 0.15, high = 2.95, deep = 4.2, middle = 1.9, close = 0.35 } = r, A = this.data;
    for (const [s, y] of [[s0, y0], [s1, y0], [s1, y1], [s0, y0], [s1, y1], [s0, y1]]) {
      const [x, z] = f.at(s, o); A.position.push(x, y, z); A.normal.push(f.n[0], 0, f.n[1]);
      A.spot.push(s - r.s0, y - floor, close, r.top ?? TOP[r.kind] ?? 0); A.room.push(r.s1 - r.s0, high, deep, middle); A.kind.push(KINDS.indexOf(r.kind), 0);
    }
  }
  build(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry(), size = { position: 3, normal: 3, spot: 4, room: 4, kind: 2 } as const;
    for (const k of Object.keys(size) as (keyof typeof size)[]) g.setAttribute(k, new THREE.Float32BufferAttribute(this.data[k], size[k]));
    const mesh = new THREE.Mesh(g, hallGlass()); mesh.receiveShadow = true; scene.add(mesh);
  }
}
