// Procedural PBR textures, painted once at load: nothing to download.
import * as THREE from 'three';
let seed = 11;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };

function finish(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// greyscale height -> tangent normal map
function normal(c, k) {
  const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data;
  const [o, g] = cv(w, h), im = g.createImageData(w, h), H = (x, y) => s[(((y + h) % h) * w + (x + w) % w) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x - 1, y) - H(x + 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    im.data[i] = (dx / l * .5 + .5) * 255; im.data[i + 1] = (-dy / l * .5 + .5) * 255; im.data[i + 2] = (1 / l * .5 + .5) * 255; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return finish(o, false);
}
function speckle(g, w, h, n, cols, r0, r1, a = 1) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = a * (.3 + rnd() * .7); g.fillStyle = cols[Math.floor(rnd() * cols.length)];
    const r = r0 + rnd() * (r1 - r0); g.beginPath(); g.ellipse(rnd() * w, rnd() * h, r, r * (.6 + rnd() * .5), rnd() * 3, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}
function blotch(g, w, h, n, cols, r0, r1, a) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, r = r0 + rnd() * (r1 - r0), c = cols[Math.floor(rnd() * cols.length)];
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      if (x + ox + r < 0 || x + ox - r > w || y + oy + r < 0 || y + oy - r > h) continue;
      const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); q.addColorStop(0, c); q.addColorStop(1, c.slice(0, 7) + '00');
      g.globalAlpha = a; g.fillStyle = q; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  g.globalAlpha = 1;
}
const plain = (w, col, h = w) => { const [c, g] = cv(w, h); g.fillStyle = col; g.fillRect(0, 0, w, h); return [c, g]; };

export function plaster() {
  const [c, g] = plain(512, '#f4f2ed'); blotch(g, 512, 512, 40, ['#dcd8ce', '#ffffff', '#e6e2d8'], 60, 170, .3);
  const [b, k] = plain(512, '#808080'); speckle(k, 512, 512, 9000, ['#6c6c6c', '#949494'], .6, 2, .5); blotch(k, 512, 512, 40, ['#6a6a6a', '#9a9a9a'], 20, 60, .3);
  return { map: finish(c), normalMap: normal(b, .8) };
}
// planks run along v
export function wood(base, dark, light, planks, gap = 3) {
  const [c, g] = plain(512, base), [b, k] = plain(512, '#a0a0a0'), pw = 512 / planks;
  for (let p = 0; p < planks; p++) {
    g.globalAlpha = .22 * rnd(); g.fillStyle = rnd() > .5 ? dark : light; g.fillRect(p * pw, 0, pw, 512);
    for (let i = 0; i < 46; i++) {
      const x = p * pw + rnd() * pw, amp = 1 + rnd() * 5, ph = rnd() * 6, f = 1 + Math.floor(rnd() * 2);
      for (const [q, col, a] of [[g, rnd() > .3 ? dark : light, .1 + rnd() * .28], [k, '#777777', .3]]) {
        q.globalAlpha = a; q.strokeStyle = col; q.lineWidth = .5 + rnd() * 1.6; q.beginPath();
        for (let y = 0; y <= 512; y += 16) q.lineTo(Math.min((p + 1) * pw, Math.max(p * pw, x + Math.sin(y / 512 * Math.PI * 2 * f + ph) * amp)), y);
        q.stroke();
      }
    }
    if (gap) for (const [q, col] of [[g, '#120a06'], [k, '#000000']]) { q.globalAlpha = .85; q.fillStyle = col; q.fillRect(p * pw, 0, gap, 512); }
  }
  g.globalAlpha = k.globalAlpha = 1;
  return { map: finish(c), normalMap: normal(b, 1.6) };
}
export function granite(base, cols) {
  const [c, g] = plain(512, base); speckle(g, 512, 512, 14000, cols, .5, 1.9, .8);
  return { map: finish(c) };
}
// herringbone block paving, as laid at the gate
export function paving() {
  const [c, g] = plain(512, '#7d8080'), [b, k] = plain(512, '#202020'), u = 32;
  const brick = (x, y, w, h) => {
    const v = 138 + Math.floor(rnd() * 46);
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
      g.fillStyle = `rgb(${v},${v + 1},${v - 2})`; g.fillRect(x + ox + 1.5, y + oy + 1.5, w - 3, h - 3);
      k.fillStyle = '#b0b0b0'; k.fillRect(x + ox + 2, y + oy + 2, w - 4, h - 4);
    }
  };
  for (let r = 0; r < 16; r++) for (let i = 0; i < 4; i++) {
    const x = ((r + i * 4) % 16) * u, y = r * u;
    brick(x, y, u * 2, u); brick((x + u * 2) % 512, y, u, u * 2);
  }
  speckle(g, 512, 512, 9000, ['#5f6262', '#b9bbb8'], .5, 1.4, .45); blotch(g, 512, 512, 14, ['#4f4d48', '#c5c3bb'], 50, 140, .2);
  return { map: finish(c), normalMap: normal(b, 1.8) };
}
export function tiles(col, line, n) {
  const [c, g] = plain(512, col), [b, k] = plain(512, '#c0c0c0'), s = 512 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.globalAlpha = rnd() * .12; g.fillStyle = rnd() > .5 ? '#000' : '#fff'; g.fillRect(i * s, j * s, s, s); }
  g.globalAlpha = 1; speckle(g, 512, 512, 3000, ['#8b8780', '#ffffff'], .5, 1.3, .25);
  for (let i = 0; i < n; i++) for (const [q, a] of [[g, line], [k, '#404040']]) { q.fillStyle = a; q.fillRect(i * s, 0, 2, 512); q.fillRect(0, i * s, 512, 2); }
  return { map: finish(c), normalMap: normal(b, .8) };
}
export function road() {
  const [c, g] = plain(1024, '#8d857a'); blotch(g, 1024, 1024, 90, ['#6f6354', '#a79d8f', '#9a7f61', '#77706a'], 50, 240, .4);
  speckle(g, 1024, 1024, 30000, ['#5c5347', '#b7ada0', '#7d756b'], .5, 2, .55);
  const [b, k] = plain(512, '#808080'); speckle(k, 512, 512, 12000, ['#4a4a4a', '#b0b0b0'], .6, 2.2, .6);
  return { map: finish(c), normalMap: normal(b, 1.4) };
}
export function grass() {
  const [c, g] = plain(512, '#53682f'); blotch(g, 512, 512, 60, ['#3d5223', '#6d8040', '#7a7a42'], 20, 90, .5);
  for (let i = 0; i < 16000; i++) { g.globalAlpha = .5; g.strokeStyle = ['#394d20', '#6f8a40', '#8a9d55', '#4a6429'][i % 4]; g.beginPath(); const x = rnd() * 512, y = rnd() * 512; g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 5, y - 3 - rnd() * 6); g.stroke(); }
  g.globalAlpha = 1; return { map: finish(c) };
}
export function soil() {
  const [c, g] = plain(512, '#8f6a50');
  for (let y = 0; y < 512; y += 4) { const t = y / 512; g.fillStyle = t < .2 ? '#54412f' : t < .62 ? '#8d6549' : '#85776a'; g.globalAlpha = .8; g.fillRect(0, y, 512, 5); }
  g.globalAlpha = 1; blotch(g, 512, 512, 50, ['#6f4d37', '#a5836a', '#66543f'], 20, 80, .35);
  speckle(g, 512, 512, 7000, ['#53351f', '#c99a74', '#7e6248', '#dcc0a0'], .6, 3, .6);
  return { map: finish(c) };
}
// what is seen through a window: curtains, a wall, a ceiling light
export function interior(day) {
  const [c, g] = cv(256, 256), q = g.createLinearGradient(0, 0, 0, 256);
  if (day) { q.addColorStop(0, '#2b3437'); q.addColorStop(1, '#141a1c'); } else { q.addColorStop(0, '#ffdc9a'); q.addColorStop(.5, '#ffb964'); q.addColorStop(1, '#b8682d'); }
  g.fillStyle = q; g.fillRect(0, 0, 256, 256);
  for (const [a, b] of [[0, 62], [194, 256]]) for (let x = a; x < b; x += 3) {
    const v = .5 + .5 * Math.sin(x * .55); g.fillStyle = day ? `rgba(${120 + v * 60},${118 + v * 56},${108 + v * 50},.75)` : `rgba(${225 + v * 30},${160 + v * 55},${90 + v * 50},.9)`; g.fillRect(x, 0, 3, 256);
  }
  if (!day) { const r = g.createRadialGradient(128, 60, 2, 128, 60, 90); r.addColorStop(0, '#fffbe8'); r.addColorStop(1, '#ffd58a00'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); }
  return finish(c);
}
export function glow() {
  const [c, g] = cv(128), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,214,150,1)'); r.addColorStop(.25, 'rgba(255,176,90,.42)'); r.addColorStop(1, 'rgba(255,150,60,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return finish(c);
}
export function fade() { // opaque middle, hazy edge
  const [c, g] = cv(512), r = g.createRadialGradient(256, 256, 0, 256, 256, 256); r.addColorStop(0, '#fff'); r.addColorStop(.42, '#fff'); r.addColorStop(.75, '#666'); r.addColorStop(1, '#000');
  g.fillStyle = r; g.fillRect(0, 0, 512, 512); const t = finish(c, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
// a drawing on tracing paper: w x h metres, origin in the middle, pencil lines through L
export function sheet(w, h, draw) {
  const k = 1400 / Math.max(w, h), [c, g] = plain(Math.round(w * k), '#fbf8f0', Math.round(h * k));
  blotch(g, c.width, c.height, 14, ['#efe8d8', '#ffffff'], 120, 420, .5); speckle(g, c.width, c.height, 5000, ['#d9d0bd', '#ffffff'], .4, 1.3, .35);
  g.translate(c.width / 2, c.height / 2); g.scale(k, k); g.strokeStyle = g.fillStyle = '#2d333a'; g.lineCap = 'round'; g.textAlign = 'center'; g.font = '500 .62px Hanken, sans-serif';
  const line = (a, b, x, y) => { g.beginPath(); g.moveTo(a, b); g.lineTo(x, y); g.stroke(); };
  // two passes, slightly off, as a hand draws; a rectangle's corners overrun
  draw(g, (a, b, x, y) => { for (const o of [0, .025]) { g.lineWidth = .035 + o * .6; const e = .14, j = () => (rnd() - .5) * .04 + o;
    if (a === x || b === y || Math.abs(x - a) === Math.abs(y - b)) line(a + j(), b + j(), x + j(), y + j());
    else { line(a - e, b + j(), x + e, b + j()); line(a - e, y + j(), x + e, y + j()); line(a + j(), b - e, a + j(), y + e); line(x + j(), b - e, x + j(), y + e); } } });
  const t = finish(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
export function stamp() {
  const [c, g] = cv(512); g.translate(256, 256); g.strokeStyle = g.fillStyle = '#ad3216'; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, 236, 0, 7); g.stroke(); g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 212, 0, 7); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 74px Hanken, sans-serif'; g.fillText('APPROVED', 0, 4, 396); g.fillRect(-190, -58, 380, 6); g.fillRect(-190, 56, 380, 6); g.font = '700 40px Hanken, sans-serif'; g.fillText('PLAN', 0, -112); g.fillText('PERMIT', 0, 116);
  g.globalCompositeOperation = 'destination-out'; g.translate(-256, -256); speckle(g, 512, 512, 2600, ['#000'], .6, 3.4, .8); return finish(c);
}
