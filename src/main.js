import Lenis from 'lenis';
import { createScene } from './scene.js';
import { createSky } from './sky.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (v, a, b) => clamp((v - a) / (b - a));
const smooth = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
root.classList.toggle('calm', calm);

// ---------- smooth scrolling and anchors
const lenis = calm ? null : new Lenis({ lerp: 0.11, anchors: true });
// ---------- opening: plays once per load, any input skips it
const introOn = root.classList.contains('intro-on');
if (introOn) {
  lenis?.stop();
  const end = () => { root.classList.remove('intro-on'); if (!root.classList.contains('nav-open')) lenis?.start(); off(); };
  const evs = ['pointerdown', 'keydown', 'wheel', 'touchmove'], off = () => evs.forEach(e => removeEventListener(e, end));
  evs.forEach(e => addEventListener(e, end, { passive: true }));
  const t0 = performance.now(), go = () => root.classList.add('go'); // the bays lift once the scene is ready
  requestAnimationFrame(async () => {
    try {
      if (scene) { await scene.prepare(); await new Promise(r => setTimeout(r, Math.max(0, 1750 - performance.now() + t0)));
        for (const p of scene.stages) { if (!root.classList.contains('intro-on') || performance.now() - t0 > 3800) break; scene.render(p); await new Promise(requestAnimationFrame); } lastKey = ''; }
      else await new Promise(r => setTimeout(r, 1900));
    } catch {} go();
  });
  $('.splash').addEventListener('animationend', e => { if (e.animationName === 'lift' && e.target.matches('i:first-child')) end(); });
  setTimeout(() => { if (root.classList.contains('intro-on')) end(); }, 9000);
}

const bar = $('.bar'), menu = $('.menu'), drop = $('.drop'), opener = $('.open');
const setNav = o => { root.classList.toggle('nav-open', o); menu.setAttribute('aria-expanded', o); $('span', menu).textContent = o ? 'Close menu' : 'Menu'; o ? lenis?.stop() : lenis?.start(); };
const setDrop = o => { drop.classList.toggle('show', o); opener.setAttribute('aria-expanded', o); };
menu.onclick = () => setNav(!root.classList.contains('nav-open'));
opener.onclick = () => setDrop(!drop.classList.contains('show'));
$$('.bar nav a').forEach(a => a.addEventListener('click', () => { setNav(false); setDrop(false); a.blur(); }));
addEventListener('keydown', e => { if (e.key === 'Escape') { setNav(false); setDrop(false); } });
document.addEventListener('click', e => { if (!drop.contains(e.target)) setDrop(false); });
const spies = $$('[data-spy]').map(a => [a, document.getElementById(a.dataset.spy)]);
function drawBar() {
  bar.classList.toggle('slim', scrollY > 80);
  for (const [a, s] of spies) { const q = s.getBoundingClientRect(); a.classList.toggle('on', q.top < innerHeight * .5 && q.bottom > innerHeight * .5); }
}

// ---------- build scene
const build = $('#build'), stage = $('.stage', build);
const steps = $$('.steps li'), done = $('.done'), now = $('.now'), hero = $('.hero'), foot = $('.hero-foot'), meter = $('.meter i'), jump = $('.jump');
const skyEl = $('.sky'), room = $('.room'), light = $('.veil.light'), dark = $('.veil.dark');
let sky = null; try { sky = createSky(skyEl); } catch { skyEl.hidden = true; } // without it the plain gradient shows
let scene = null;
try {
  scene = createScene($('#scene'), { w: $('#lw'), d: $('#ld'), g: $('#lg'), f: $('#lf'), t: $('#lt') });
} catch (e) { root.classList.add('no-gl'); }

// scroll position -> p. Each step gets time to be read; construction gets the most.
const stops = [[0, 0], [0.1, 1], [0.14, 1], [0.2, 2], [0.245, 2], [0.31, 3.15], [0.345, 3.2], [0.4, 4], [0.44, 4.1], [0.5, 5], [0.545, 5.05], [0.59, 6], [0.63, 6.1], [0.68, 7], [0.92, 8], [1, 8]];
function toP(s) {
  for (let i = 1; i < stops.length; i++) if (s <= stops[i][0]) {
    const [a, pa] = stops[i - 1], [b, pb] = stops[i];
    return lerp(pa, pb, (s - a) / (b - a));
  }
  return 8;
}
const phases = [[0, 'Piles'], [0.1, 'Plinth and columns'], [0.27, 'Ground floor walls'], [0.37, 'First floor slab'], [0.45, 'First floor walls'], [0.58, 'Roof slabs'], [0.68, 'Doors and windows'], [0.74, 'Terracotta jali'], [0.8, 'Glass handrails and steel louvers'], [0.87, 'Green wall and garden'], [0.93, 'Gate']];
const show = (el, o, dy = 0) => {
  el.style.opacity = o; el.style.visibility = o > 0.01 ? 'visible' : 'hidden';
  el.style.transform = innerWidth > 800 ? `translateY(calc(-50% + ${dy}px))` : `translateY(${dy}px)`;
};

let view = null, mx = 0, my = 0, tx = 0, ty = 0, lastKey = '';
if (!calm && matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; });

function drawBuild() {
  const r = build.getBoundingClientRect();
  if (r.bottom < 0) return;
  const s = clamp(-r.top / (r.height - innerHeight));
  mx += (tx - mx) * 0.06; my += (ty - my) * 0.06;
  const p = toP(s), key = [s.toFixed(5), mx.toFixed(3), my.toFixed(3), innerWidth, innerHeight].join(), moved = key !== lastKey;
  const drift = !calm && sky && (p < .95 || p > 6.7); // clouds keep moving while the page rests
  if (moved) { lastKey = key; view = scene.render(p, mx, my); }
  else if (!drift) return;
  const { b, az, table, horizon, centre } = view;
  if (sky && table < .99) sky.render(calm ? 0 : performance.now() / 1000, smooth(seg(p, 7.02, 7.72)), az, horizon, centre);
  if (!moved) return;
  room.style.opacity = table;
  light.style.opacity = table; dark.style.opacity = seg(p, 6.7, 6.95);
  root.classList.toggle('is-night', p > 6.8);
  const h = seg(p, 0.05, 0.4);
  hero.style.opacity = 1 - h; hero.style.transform = `translateY(${-h * 80}px)`;
  foot.style.opacity = 1 - h * 1.6; foot.style.visibility = h > 0.7 ? 'hidden' : 'visible';

  steps.forEach((el, i) => {
    const n = i + 1;
    const inn = i === 6 ? seg(p, 6.65, 6.95) : seg(p, n - 0.3, n - 0.05);
    const out = i === 6 ? seg(p, 7.8, 7.88) : seg(p, n + 0.25, n + 0.5);
    show(el, inn * (1 - out), (1 - inn) * 40 - out * 40);
  });
  if (p >= 7) now.textContent = phases.filter(x => b >= x[0]).pop()[1];
  else now.textContent = '';
  const d = seg(p, 7.9, 7.98);
  show(done, d, (1 - d) * 30);
  meter.style.transform = `scaleX(${s})`;
  jump.style.opacity = seg(p, 0.6, 0.9); jump.style.visibility = p > 0.6 ? 'visible' : 'hidden';
}

// ---------- pinned projects
const T = (el, t, o) => { el.style.transform = t; if (o !== undefined) el.style.opacity = o; };
const pins = {
  // the master plan lies down and the views stand up from it, like a pop-up book
  arogya(t, el) {
    const plan = $('.plan', el), n = innerWidth <= 800;
    T(plan, `rotateX(${lerp(0, 72, smooth(seg(t, 0.08, 0.4)))}deg)`);
    [['.s3', 0.3, 78, 11, -330, 25], ['.s2', 0.42, 52, 0, -170, 15], ['.s1', 0.54, 52, 44, -30, 6]].forEach(([q, a, w, l, z, bt]) => {
      const i = $(q, el), k = smooth(seg(t, a, a + 0.26));
      Object.assign(i.style, { width: w + '%', left: l + '%', bottom: bt + '%', visibility: k > 0 ? 'visible' : 'hidden' });
      T(i, `translateZ(${n ? z * 0.4 : z}px) rotateX(${lerp(88, 0, k)}deg)`);
    });
  },
  // one route through the garden: step into the view ahead, or turn the head toward the next
  gobi(t, el) {
    const im = $$('.walk img', el), vp = [[50, 56], [50, 33], [50, 57], [50, 33], [47, 20], [46, 12], [50, 30]], turn = [0, 0, 0, 1, 1, 0], pos = seg(t, .1, .97) * (im.length - 1);
    im.forEach((i, k) => {
      const d = pos - k; i.style.zIndex = im.length - k; i.style.visibility = d >= 1 || d <= -1 ? 'hidden' : 'visible';
      i.style.transformOrigin = vp[k].map(v => v + '%').join(' '); let mask = 'none', tf;
      if (d >= 0) { // leaving
        const g = smooth(seg(d, .3, 1));
        if (turn[k]) { tf = `translateX(${-g * 100}%) scale(${1 + seg(d, 0, .3) * .05})`; mask = g > 0 ? `linear-gradient(90deg,#000 ${100 - Math.min(1, g * 4) * 34}%,transparent)` : 'none'; }
        else { tf = `scale(${1 + d * .35 + g * 2.3})`; if (g > 0) mask = `radial-gradient(circle at ${vp[k][0]}% ${vp[k][1]}%,transparent ${g * 46 - 14}%,#000 ${g * 46 + 6}%)`; }
      } else { // arriving
        const g = smooth(seg(d + 1, .3, 1));
        tf = turn[k - 1] ? `translateX(${(1 - g) * 66}%) scale(1.05)` : `scale(${lerp(1.16, 1, g)})`;
      }
      i.style.transform = tf; i.style.maskImage = i.style.webkitMaskImage = mask;
    });
  },
  // the picture changes bay by bay
  services(t, el) {
    const pos = seg(t, .12, .92) * 4, now = Math.min(3, Math.floor(pos));
    $$('.list li', el).forEach((li, i) => li.classList.toggle('on', i === now));
    $$('.bars div', el).forEach((d, b) => [...d.children].forEach((i, k) => { const q = k ? smooth(seg(pos, k - .3 + b * .05, k + .1 + b * .05)) : 1; i.style.clipPath = `inset(${(1 - q) * 100}% 0 0 0)`; }));
  },
  // two gate leaves swing open
  vadi(t, el) {
    const o = smooth(seg(t, 0.06, 0.7)) * 104;
    T($('.leaf.l', el), `rotateY(${o}deg)`); T($('.leaf.r', el), `rotateY(${-o}deg)`);
    T($('.gateway img', el), `scale(${lerp(1.28, 1.02, smooth(seg(t, 0.06, 0.95)))})`);
  },
};
const pinEls = $$('[data-pin]'), tilts = $$('.tilt');
function drawPage() {
  const vh = innerHeight;
  for (const el of pinEls) {
    const r = el.getBoundingClientRect();
    if (r.top > vh || r.bottom < 0) continue;
    // each pinned scene fades in over the one before it
    const m = clamp(r.top / vh / .45), st = el.firstElementChild; st.style.maskImage = st.style.webkitMaskImage = m > 0 ? `linear-gradient(transparent,rgb(0 0 0/.18) ${m * 14}%,rgb(0 0 0/.72) ${m * 36}%,#000 ${m * 52}%)` : 'none';
    const c = $('.caption, .say', el); if (c) c.style.opacity = 1 - seg(m, .15, .6);
    pins[el.dataset.pin](calm ? ({ gobi: 0, services: 0 }[el.dataset.pin] ?? 0.85) : clamp(-r.top / (r.height - vh)), el);
  }
  if (calm) return;
  for (const el of tilts) {
    const r = el.parentElement.getBoundingClientRect();
    if (r.top > vh * 1.2 || r.bottom < 0) continue;
    const k = 1 - smooth(seg(vh - r.top, 0, vh * 0.75));
    el.style.transform = `rotateY(${k * 38 * -el.dataset.from}deg) translateZ(${-k * 220}px)`;
  }
}

// the word in the footer rises, its second line spells out; the light follows the pointer
const sign = $('.sign'), letters = $$('.assoc span'), frameMark = $('.frame svg'), pop = $('.pop'); let lx = 50, gx = 50;
letters.forEach((l, i) => l.style.setProperty('--x', (4.5 - i) * 5 + 'vw'));
sign.addEventListener('pointermove', e => { lx = e.clientX / innerWidth * 100; });
function drawSign() {
  const r = sign.getBoundingClientRect(), vh = innerHeight, q = pop.getBoundingClientRect();
  if (!calm && q.top < vh && q.bottom > 0) { const k = (q.top + q.height / 2 - vh / 2) / vh; frameMark.style.transform = `translateY(${k * 90}px) rotate(${k * 9}deg)`; }
  if (r.top > vh) return;
  const t = calm ? 1 : clamp((vh - r.top) / r.height); gx += (lx - gx) * .08;
  sign.style.setProperty('--k', smooth(seg(t, .08, .66))); sign.style.setProperty('--mx', gx + '%');
  letters.forEach((l, i) => l.style.setProperty('--a', smooth(seg(t, .52 + Math.abs(4.5 - i) * .02, .88 + Math.abs(4.5 - i) * .02))));
}
$$('.list a').forEach(a => a.addEventListener('click', e => {
  if (calm) return; e.preventDefault(); e.stopPropagation();
  const s = $('#services'), y = s.offsetTop + (s.offsetHeight - innerHeight) * (.12 + .8 * (+a.dataset.to + .45) / 4); lenis ? lenis.scrollTo(y) : scrollTo(0, y);
}));

addEventListener('resize', () => { scene?.resize(); sky?.resize(); lastKey = ''; });
function frame(t) {
  lenis?.raf(t);
  if (scene && (!introOn || !root.classList.contains('intro-on') || root.classList.contains('go') || !view)) drawBuild();
  drawPage(); drawBar(); drawSign();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- contact
const form = $('#form'), note = $('.note');
const text = () => { const f = new FormData(form); return ['name', 'last_name', 'phone', 'email', 'type', 'message'].filter(k => f.get(k)).map(k => ({ name: 'Name', last_name: 'Last name', phone: 'Phone', email: 'Email', type: 'Need', message: 'Project' }[k] + ': ' + f.get(k))).join('\n'); };
form.addEventListener('submit', async e => {
  e.preventDefault();
  const b = $('[type=submit]', form); b.disabled = true; note.textContent = 'Sending your enquiry.';
  try {
    const r = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
    if (!r.ok || !(await r.json()).ok) throw 0;
    note.textContent = 'Your enquiry has been sent. We will call you back.'; form.reset();
  } catch {
    note.textContent = 'The form could not send. Your email app is opening with the same message, or you can use WhatsApp.';
    location.href = 'mailto:gamydesigns@gmail.com?subject=' + encodeURIComponent('Project enquiry') + '&body=' + encodeURIComponent(text());
  }
  b.disabled = false;
});
$('#viaWa').onclick = () => { if (form.reportValidity()) open('https://wa.me/917200222292?text=' + encodeURIComponent('Hello Gamy Associates.\n' + text()), '_blank', 'noopener'); };
$('#yr').textContent = new Date().getFullYear();
