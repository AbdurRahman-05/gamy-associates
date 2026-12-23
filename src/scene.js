// The D5-Agrini Residence, modelled from its photographs. Metres; +z is the street.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as X from './textures.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (v, a, b) => clamp((v - a) / (b - a));
const ease = t => 1 - Math.pow(1 - t, 3);
const smooth = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const C = c => new THREE.Color(c);
const PW = 7.6, PD = 9.9; // half of 50' x 65'

export function createScene(canvas, labels) {
  const small = matchMedia('(max-width: 800px)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  let dpr = Math.min(devicePixelRatio, small ? 1.75 : 2), ao = !small;
  renderer.setPixelRatio(dpr);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 6, 420);

  // ---- image-based light: a painted sky dome, so glass and granite have something to reflect
  {
    const env = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;void main(){vec3 n=normalize(d);float h=n.y;
        vec3 c=h>0.?mix(vec3(1.0,1.02,1.05),vec3(.24,.46,.86),pow(h,.55)):mix(vec3(.62,.55,.47),vec3(.3,.25,.2),pow(-h,.5));
        float s=max(dot(n,normalize(vec3(.5,.62,.6))),0.);c+=vec3(1.,.86,.62)*(pow(s,260.)*26.+pow(s,14.)*.5);
        gl_FragColor=vec4(c,1.);}`,
    }));
    env.add(dome);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.01).texture;
    pm.dispose();
  }

  // ---- materials. `s` is texture size in metres, used by the box UVs
  const mat = (t, s, o = {}) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.85, ...t, ...o }); m.userData.s = s; return m; };
  const pl = X.plaster(), teak = X.wood('#6e3520', '#34150b', '#a55d38', 1, 0), ceil = X.wood('#8a5334', '#4a2614', '#b57c54', 5), tk = X.wood('#83441f', '#43200e', '#b0683a', 1, 0);
  const blk = X.granite('#17191a', ['#2c3032', '#0b0c0d', '#474d50']), gry = X.granite('#a5a5a1', ['#63635f', '#d9d8d4', '#83827e', '#4a4a48']);
  const day = X.interior(true), lit = X.interior(false);
  const M = {
    plaster: mat(pl, 3, { color: '#f6f4ef', roughness: .93, normalScale: new THREE.Vector2(.5, .5) }),
    band: mat(pl, 3, { color: '#fbfaf6', roughness: .8, normalScale: new THREE.Vector2(.25, .25) }),
    ceil: mat(ceil, 1, { roughness: .5 }), teak: mat(teak, .9, { roughness: .52 }), frame: mat(tk, .8, { roughness: .45 }),
    terracotta: mat({ normalMap: pl.normalMap }, 1, { color: '#b4502f', roughness: .88 }),
    steel: mat({}, 1, { color: '#1b1e20', roughness: .42, metalness: .65 }), chrome: mat({}, 1, { color: '#a7abad', roughness: .25, metalness: 1 }),
    black: mat(blk, .8, { roughness: .16 }), grey: mat(gry, .8, { roughness: .6 }),
    concrete: mat({ normalMap: pl.normalMap }, 1.4, { color: '#a5a39c', roughness: .95 }),
    pave: mat(X.paving(), 1.9, { roughness: .92 }), floor: mat(X.tiles('#cfc9be', '#8f897e', 4), 2.4, { roughness: .32 }),
    grass: mat(X.grass(), 2.6, { roughness: 1 }), soil: mat(X.soil(), 4, { roughness: 1 }),
    door: mat(tk, 1.1, { color: '#b9b2a4', roughness: .5 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#bfe0de', transparent: true, opacity: .2, roughness: .03, envMapIntensity: 1.7, depthWrite: false, side: THREE.DoubleSide }),
    edge: mat({}, 1, { color: '#7fb5ad', roughness: .1, transparent: true, opacity: .75 }),
    pane: new THREE.MeshStandardMaterial({ map: day, emissiveMap: lit, emissive: '#ffffff', emissiveIntensity: 0, roughness: .06, envMapIntensity: 1.25 }),
    bulb: new THREE.MeshStandardMaterial({ color: '#fff2da', emissive: '#ffc477', emissiveIntensity: 0, roughness: .6 }),
    bark: mat({ normalMap: pl.normalMap }, .5, { color: '#6a5644', roughness: 1 }),
    paint: new THREE.MeshPhysicalMaterial({ color: '#eceeee', roughness: .32, clearcoat: 1, clearcoatRoughness: .04 }),
    dark: mat({}, 1, { color: '#0c0f11', roughness: .07 }), rubber: mat({}, 1, { color: '#17181a', roughness: .9 }),
    red: mat({}, 1, { color: '#8d1414', roughness: .2 }),
  };
  const leafMat = c => new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: false, roughness: .62, side: THREE.DoubleSide, emissive: c, emissiveIntensity: .07 });

  const parts = [], house = new THREE.Group();
  scene.add(house);

  // world-scaled box UVs so every texture keeps its true size
  function boxGeo(w, h, d, s, r = 0) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (ay > ax && ay > az) u.setXY(i, x / s, z / s); else if (ax > az) u.setXY(i, z / s, y / s); else u.setXY(i, x / s, y / s);
    }
    return g;
  }
  function add(mesh, a, b, mode = 'grow', y = mesh.position.y) {
    mesh.castShadow ??= true; mesh.receiveShadow = true; house.add(mesh); parts.push({ obj: mesh, a, b, mode, y }); return mesh;
  }
  // corners in, box out. o: r bevel, mode how it arrives
  function box(x0, x1, y0, y1, z0, z1, m, a, b, { mode = 'grow', r = 0, group } = {}) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, g = boxGeo(w, h, d, m.userData.s || 1, r);
    g.translate(0, mode === 'down' ? -h / 2 : h / 2, 0);
    const k = new THREE.Mesh(g, m), y = mode === 'down' ? y1 : y0;
    k.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    k.castShadow = m !== M.glass; 
    k.receiveShadow = true;
    if (group) { group.add(k); return k; }
    house.add(k); parts.push({ obj: k, a, b, mode, y }); return k;
  }
  const N = {};
  function swarm(geo, m, ms, a, b, colors, shadow = true) {
    const im = new THREE.InstancedMesh(geo, m, ms.length);
    ms.forEach((x, i) => im.setMatrixAt(i, x));
    if (colors) ms.forEach((_, i) => im.setColorAt(i, colors(i)));
    im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false;
    house.add(im); parts.push({ obj: im, a, b, mode: 'swarm', n: ms.length }); return im;
  }
  const Q = new THREE.Quaternion(), EU = new THREE.Euler();
  const at = (x, y, z, s = 1, sy = s, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q.setFromEuler(EU.set(rx, ry, rz)), new THREE.Vector3(s, sy, s));
  const rnd = X.rnd, R = (a, b) => a + rnd() * (b - a);

  // ---- the plot, cut out of the ground
  const plate = new THREE.Mesh(boxGeo(PW * 2, .9, PD * 2, 4), [M.soil, M.soil, mat({ normalMap: pl.normalMap }, 1, { color: '#8d705a', roughness: 1 }), M.soil, M.soil, M.soil]);
  { // strata read top to bottom on the cut faces
    const u = plate.geometry.attributes.uv, p = plate.geometry.attributes.position, n = plate.geometry.attributes.normal;
    for (let i = 0; i < p.count; i++) if (Math.abs(n.getY(i)) < .5) u.setY(i, p.getY(i) > 0 ? 1 : 0);
  }
  plate.position.y = -.45; plate.receiveShadow = true; scene.add(plate);

  // ---- piles, plinth, columns
  const px = [-6.2, -2.1, .1, 6.2], pz = [-8.3, -4.2, -.4, 4.2];
  px.forEach((x, i) => pz.forEach((z, j) => {
    const s = .011 * j + .006 * i, g = new THREE.CylinderGeometry(.24, .24, 3, 20); g.translate(0, -1.5, 0);
    const m = new THREE.Mesh(g, M.concrete); m.position.set(x, -.9, z); add(m, s, s + .07, 'pile');
  }));
  box(-6.7, 6.7, 0, .32, -8.8, 4.7, M.floor, .1, .17);
  box(-2.2, .2, .32, .46, -1.1, 1.4, M.floor, .16, .2, N); // entry step
  const col = (x, y0, y1, z, a, w = .28) => box(x - w, x + w, y0, y1, z - .26, z + .26, M.plaster, a, a + .07, { r: .02 });
  col(-6.3, .32, 3.3, 4.2, .16); col(.1, .32, 3.3, 4.2, .17); col(6.3, .32, 3.3, 4.2, .18, .32); col(6.3, .32, 3.3, -.6, .19);

  // ---- ground floor
  box(-6.55, 6.55, .32, 3.3, -8.7, -8.5, M.plaster, .26, .34);
  box(-6.55, -6.35, .32, 3.3, -8.5, 3.9, M.plaster, .27, .35);
  box(6.35, 6.55, .32, 3.3, -8.5, -.8, M.plaster, .28, .36);
  box(-6.35, -1.9, .32, 3.3, 3.2, 3.4, M.plaster, .29, .37);
  box(-2.1, -1.9, .32, 3.3, -.9, 3.3, M.plaster, .3, .37);
  box(-1.9, 6.35, .32, 3.3, -1.1, -.9, M.plaster, .31, .38);
  box(.5, 2.9, .32, 3.05, -.9, -.72, M.band, .33, .39);

  // ---- stepped white slab edge, two tiers as built
  const D = { mode: 'drop' };
  box(-6.8, 6.85, 3.3, 3.56, -8.9, 4.75, M.band, .37, .44, D);
  box(-7.0, 7.08, 3.56, 3.95, -9.0, 5.0, M.band, .39, .46, D);
  box(-1.85, 6.3, 3.24, 3.3, -.88, 4.6, M.ceil, .7, .75, { ...D });
  box(-6.5, 5.9, 3.95, 3.98, .2, 4.7, M.floor, .46, .5, N);

  // ---- first floor
  col(-6.3, 3.95, 6.8, 4.2, .45); col(-2.45, 3.95, 6.8, 4.2, .46); col(-.1, 3.95, 6.8, 4.2, .47);
  box(-6.55, 6.4, 3.95, 6.8, -8.7, -8.5, M.plaster, .47, .54);
  box(-6.55, -6.35, 3.95, 6.8, -8.5, .3, M.plaster, .48, .55);
  box(6.2, 6.4, 3.95, 6.5, -8.5, -2.4, M.plaster, .49, .56);
  box(-6.35, .1, 3.95, 6.8, .1, .3, M.plaster, .5, .57);
  box(.1, 2.7, 3.95, 7.7, -1.9, .5, M.plaster, .51, .58);
  box(2.7, 6.4, 3.95, 6.5, -2.5, -2.3, M.plaster, .52, .59);

  // ---- roofs
  box(-6.8, .4, 6.8, 7.04, -8.9, 4.75, M.band, .58, .65, D);
  box(-7.0, .62, 7.04, 7.4, -9.0, 5.0, M.band, .6, .66, D);
  box(-6.1, .1, 6.74, 6.8, .3, 4.5, M.ceil, .71, .76, { ...D });
  box(-1.5, 2.95, 7.7, 7.92, -3.4, .75, M.band, .61, .67, D);
  box(-1.7, 3.17, 7.92, 8.24, -3.6, .97, M.band, .62, .68, D);
  box(.4, 6.7, 6.5, 6.86, -8.9, -2.0, M.band, .61, .67, D);
  box(-.2, 4.2, 6.86, 9.6, -8.4, -4.4, M.plaster, .65, .71);
  box(-.45, 4.45, 9.6, 9.95, -8.65, -4.15, M.band, .69, .74, D);
  for (let i = 0; i < 6; i++) box(3.1, 6.3, 6.5, 6.66, -1.9 + i * .36, -1.78 + i * .36, M.band, .69 + i * .006, .74 + i * .006, { ...D });

  // ---- windows and doors, with real frames
  function win(x0, x1, y0, y1, z, a, cols = 2, rows = 2, m = M.frame) {
    const f = .075, g = new THREE.Group(); g.position.set(0, 0, 0);
    const b = (p, q, r, s, t, v, mm) => box(p, q, r, s, t, v, mm, 0, 0, { group: g });
    b(x0 - f, x1 + f, y1, y1 + f, z, z + .13, m); b(x0 - f, x1 + f, y0 - f, y0, z, z + .16, m); b(x0 - f, x0, y0, y1, z, z + .13, m); b(x1, x1 + f, y0, y1, z, z + .13, m);
    for (let i = 1; i < cols; i++) { const x = lerp(x0, x1, i / cols); b(x - .03, x + .03, y0, y1, z, z + .1, m); }
    for (let i = 1; i < rows; i++) { const y = lerp(y0, y1, i / rows); b(x0, x1, y - .018, y + .018, z, z + .09, m); }
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), M.pane); pane.position.set((x0 + x1) / 2, (y0 + y1) / 2, z + .05); g.add(pane);
    house.add(g); parts.push({ obj: g, a, b: a + .05, mode: 'push', y: 0 });
  }
  win(-5.05, -2.95, .4, 2.6, 3.4, .68, 4, 4, M.door); win(-5.95, -5.6, .75, 2.6, 3.4, .69, 1, 1); win(-2.5, -2.15, .75, 2.6, 3.4, .69, 1, 1);
  win(1.0, 2.4, .5, 2.6, -.72, .7, 3, 3); win(-1.45, -.55, .95, 2.6, -.9, .7, 2, 3); win(3.7, 5.5, .95, 2.6, -.9, .71, 4, 3);
  win(-4.9, -3.2, 4.05, 6.2, .3, .71, 3, 3); win(.7, 2.1, 5.3, 5.95, .5, .72, 3, 1); win(3.3, 5.6, 4.05, 6.0, -2.3, .72, 4, 3); win(.9, 2.0, 7.9, 8.9, -4.4, .73, 2, 2);

  // side wall windows with a projecting shade
  for (const [z, y, a] of [[-6.6, 1.1, .7], [-3.6, 1.1, .705], [.9, 1.1, .71], [-6.2, 4.7, .715], [-2.6, 4.7, .72]]) {
    box(-6.64, -6.54, y - .08, y + 1.48, z - .72, z + .72, M.frame, a, a + .05, N);
    box(-6.66, -6.6, y, y + 1.4, z - .64, z - .03, M.pane, a, a + .05, N); box(-6.66, -6.6, y, y + 1.4, z + .03, z + .64, M.pane, a, a + .05, N);
    box(-7.0, -6.5, y + 1.56, y + 1.66, z - .9, z + .9, M.band, a, a + .05);
  }

  // ---- terracotta jali
  {
    const bars = [], y0 = 4.0, y1 = 6.74, x0 = -2.17, x1 = -.38, nx = 11, ny = 17, dx = (x1 - x0) / nx, dy = (y1 - y0) / ny;
    const cell = mergeGeometries([
      new THREE.BoxGeometry(dx, .04, .15).translate(0, dy / 2, 0), new THREE.BoxGeometry(.04, dy, .15).translate(dx / 2, 0, 0),
      new THREE.BoxGeometry(dx * .5, .026, .1), new THREE.BoxGeometry(.026, dy, .1).translate(-dx * .12, 0, 0)]);
    for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) bars.push(at(x0 + dx * (c + .5), y0 + dy * (r + .5), 4.22));
    swarm(cell, M.terracotta, bars, .73, .82, i => C('#ffffff').multiplyScalar(.82 + ((i * 7919) % 100) / 100 * .28));
  }

  // ---- glass rails with clamps and a steel top rail
  const rail = (x0, x1, z0, z1, a) => {
    const along = x1 - x0 > z1 - z0, n = Math.max(1, Math.round((along ? x1 - x0 : z1 - z0) / 1.5));
    for (let i = 0; i < n; i++) {
      const p = i / n, q = (i + 1) / n, g = .012;
      const [a0, a1, b0, b1] = along ? [lerp(x0, x1, p) + g, lerp(x0, x1, q) - g, z0, z1] : [x0, x1, lerp(z0, z1, p) + g, lerp(z0, z1, q) - g];
      box(a0, a1, 4.0, 4.98, b0, b1, M.glass, a + i * .006, a + .04 + i * .006, {});
      if (along) box(a0, a0 + .012, 4, 4.98, b0, b1, M.edge, a + i * .006, a + .04 + i * .006, N);
    }
    box(x0 - .02, x1 + .02, 4.98, 5.04, z0 - .02, z1 + .02, M.steel, a + .04, a + .07, { ...D });
  };
  rail(.2, 6.85, 4.78, 4.8, .79); rail(6.83, 6.85, -1.9, 4.78, .8); rail(-5.95, -2.75, 4.3, 4.32, .79);

  // ---- steel louvers, car porch side and balcony side
  {
    const f = []; for (let i = 0; i < 12; i++) f.push(at(6.45, 1.81, .1 + i * .32, 1, 1));
    swarm(boxGeo(.16, 2.96, .07, 1), M.steel, f, .8, .87);
    const g = []; for (let i = 0; i < 11; i++) g.push(at(-6.45, 5.37, .65 + i * .3));
    swarm(boxGeo(.14, 2.84, .06, 1), M.steel, g, .8, .87);
  }

  // ---- downlights
  const spots = [[-1, 3.24, 3.6], [1.6, 3.24, 3.6], [4.4, 3.24, 3.6], [1.6, 3.24, 1], [4.4, 3.24, 1], [-4.9, 6.74, 2.4], [-3.4, 6.74, 2.4], [-1.2, 6.74, 2.4]];
  spots.forEach(([x, y, z]) => {
    const g = new THREE.CylinderGeometry(.06, .06, .2, 16).translate(0, -.1, 0), m = new THREE.Mesh(g, M.steel); m.position.set(x, y, z); add(m, .76, .79, 'push');
    const b = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .01, 16), M.bulb); b.position.set(x, y - .205, z); b.castShadow = false; add(b, .76, .79, 'push');
  });

  // ---- car in the porch
  {
    const car = new THREE.Group();
    const ext = (pts, w, bev, m, y = 0) => {
      const s = new THREE.Shape(); s.moveTo(...pts[0]); s.splineThru(pts.slice(1).map(p => new THREE.Vector2(...p)));
      const g = new THREE.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * .7, bevelSegments: 5, curveSegments: 40 });
      g.translate(0, y, -(w - bev * 2) / 2); const k = new THREE.Mesh(g, m); k.castShadow = k.receiveShadow = true; car.add(k); return k;
    };
    ext([[-2.15, .42], [-2.2, .75], [-2.02, .98], [-1.1, 1.06], [.6, 1.08], [1.6, 1.02], [2.1, .86], [2.2, .62], [2.12, .4], [1.0, .33], [-1.2, .33], [-2.15, .42]], 1.84, .16, M.paint);
    ext([[-1.95, 1.0], [-1.55, 1.38], [-.7, 1.56], [.2, 1.52], [.85, 1.28], [1.3, 1.04], [.2, .98], [-1.2, .98], [-1.95, 1.0]], 1.56, .2, M.dark);
    for (const x of [-1.32, 1.36]) for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(.36, .36, .24, 32).rotateX(Math.PI / 2), M.rubber); w.position.set(x, .36, s * .84); w.castShadow = true; car.add(w);
      const h = new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, .25, 10).rotateX(Math.PI / 2), M.chrome); h.position.copy(w.position); h.position.z += s * .006; car.add(h);
    }
    for (const s of [-1, 1]) { const t = new THREE.Mesh(new RoundedBoxGeometry(.1, .1, .5, 2, .03), M.red); t.position.set(-2.24, .84, s * .6); car.add(t); }
    car.scale.setScalar(.98); car.rotation.y = Math.PI / 2; car.position.set(3.9, .32, 1.7);
    house.add(car); parts.push({ obj: car, a: .955, b: .985, mode: 'drive', y: .32 });
  }

  // ---- planting: leaf-shaped geometry, thousands of instances
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, .28, .45, .07, 0, 1, 0, 0, .45, -.03, 0, 0, 0, 0, .45, -.03, 0, 1, 0, -.28, .45, .07], 3));
  leaf.setIndex([0, 1, 3, 3, 1, 2, 4, 5, 7, 5, 6, 7]); leaf.computeVertexNormals();
  const strap = new THREE.PlaneGeometry(.085, 1, 1, 7); strap.translate(0, .5, 0);
  { const p = strap.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y * y * .92)); p.setZ(i, y * y * .62); p.setY(i, y * (1 - y * .3)); } strap.computeVertexNormals(); }
  const greens = ['#2f5a22', '#40702b', '#547f35', '#6a923f', '#35642c'].map(C), tint = () => greens[Math.floor(rnd() * 5)].clone().multiplyScalar(R(.75, 1.15));
  const LM = leafMat('#5c8a2c'), dens = small ? .45 : 1;

  function crown(list, x, y, z, r, n) {
    const blobs = Array.from({ length: 9 }, () => { const a = R(0, 6.28), q = R(.2, .72) * r; return [x + Math.cos(a) * q, y + R(-.35, .6) * r, z + Math.sin(a) * q, R(.38, .6) * r]; });
    for (let i = 0; i < n * dens; i++) {
      const b = blobs[i % 9], a = R(0, 6.28), u = R(-1, 1), k = Math.sqrt(1 - u * u), q = b[3] * Math.pow(rnd(), .28);
      list.push(at(b[0] + Math.cos(a) * k * q, b[1] + u * q * .8, b[2] + Math.sin(a) * k * q, R(.24, .44) / Math.sqrt(dens), undefined, R(-1.6, 1.6), R(0, 6.28), R(-1, 1)));
    }
  }
  function trunk(x, z, h, t, ctx) {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(.08 * h * .3, h * .4, .05), new THREE.Vector3(-.03 * h, h * .8, -.1), new THREE.Vector3(.1, h * 1.1, .1)]);
    const g = [new THREE.TubeGeometry(c, 12, .035 * h, 8)];
    for (let i = 0; i < 5; i++) { const a = i * 1.3, e = new THREE.CatmullRomCurve3([c.getPoint(.55 + i * .07), new THREE.Vector3(Math.cos(a) * h * .16, h * .95, Math.sin(a) * h * .16), new THREE.Vector3(Math.cos(a) * h * .3, h * 1.2, Math.sin(a) * h * .3)]); g.push(new THREE.TubeGeometry(e, 6, .012 * h, 5)); }
    const m = new THREE.Mesh(mergeGeometries(g), M.bark); m.position.set(x, 0, z); m.castShadow = true;
    if (ctx) ctx.add(m); else add(m, .87, .92);
  }
  const L1 = [];
  trunk(-7.05, -6.4, 4.6); crown(L1, -7.05, 5.9, -6.4, 1.9, 2600);
  trunk(-6.9, 7.2, 2.0); crown(L1, -6.9, 2.7, 7.2, .85, 900);
  for (let i = 0; i < 900 * dens; i++) L1.push(at(-6.4 + R(-.16, .24), R(4.15, 6.2), .7 + Math.floor(R(0, 5)) * .66 + R(-.17, .17), R(.1, .19), undefined, R(-1, 1), R(0, 6.28), R(-1, 1))); // green wall
  for (let i = 0; i < 700 * dens; i++) L1.push(at(R(-1.7, -.3), .62 + R(0, .5), R(1.5, 2.3), R(.14, .26), undefined, R(-1, 1), R(0, 6.28), R(-1, 1)));
  swarm(leaf, LM, L1, .86, .96, tint);
  box(-1.8, -.2, .32, .68, 1.4, 2.4, M.black, .84, .88, N);
  const S1 = [];
  for (let k = 0; k < 9; k++) { const x = -6.4 + k * .72, z = 10.35 + R(-.1, .15); for (let i = 0; i < 30; i++) S1.push(at(x + R(-.12, .12), 0, z + R(-.1, .1), R(.6, 1.1), undefined, R(-.1, .5), R(0, 6.28), 0)); }
  for (let k = 0; k < 6; k++) { const x = R(-6.6, -.6), z = R(8.4, 9.0); for (let i = 0; i < 22; i++) S1.push(at(x, 0, z, R(.4, .75), undefined, R(-.1, .5), R(0, 6.28), 0)); }
  swarm(strap, leafMat('#4a7c2a'), S1, .88, .97, tint);
  const G1 = []; for (let i = 0; i < 9000 * dens; i++) G1.push(at(R(-7.2, .1), .05, R(5.1, 9.2), R(.07, .16), undefined, R(-.4, .4), R(0, 6.28), 0));
  swarm(strap, leafMat('#6b8f3a'), G1, .86, .93, tint, false);
  box(-7.3, .2, 0, .06, 4.75, 9.45, M.grass, .84, .88, N);
  box(.2, 7.35, 0, .05, 4.72, 9.55, M.pave, .84, .88, N);

  // ---- compound wall, granite piers with box lamps, teak gate
  box(-7.55, -7.4, 0, 1.6, -9.85, 9.5, M.plaster, .85, .91); box(7.4, 7.55, 0, 1.6, -9.85, 9.5, M.plaster, .85, .91); box(-7.55, 7.55, 0, 1.6, -9.9, -9.75, M.plaster, .85, .91);
  const wall = (x0, x1) => { box(x0, x1, 0, .28, 9.5, 9.78, M.black, .87, .91); box(x0, x1, .28, 1.02, 9.54, 9.74, M.plaster, .88, .92, N); box(x0, x1, 1.02, 1.16, 9.48, 9.8, M.black, .9, .93, N); };
  wall(-6.9, -3.75); wall(-3.25, .3);
  const lamps = [];
  for (const x of [-7.2, -3.5, .62, 7.15]) {
    box(x - .33, x + .33, 0, 1.62, 9.32, 9.96, M.black, .88, .93, { r: .012 });
    box(x - .14, x + .14, .2, 1.42, 9.955, 9.975, M.grey, .9, .94, N);
    box(x - .37, x + .37, 1.62, 1.69, 9.28, 10.0, M.black, .92, .95, N);
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(x + i * .15 - .02, x + i * .15 + .02, 1.69, 2.03, 9.64 + j * .15 - .02, 9.64 + j * .15 + .02, M.chrome, .93, .955, N);
    box(x - .19, x + .19, 2.03, 2.07, 9.45, 9.83, M.chrome, .94, .96, { ...D });
    box(x - .1, x + .1, 1.71, 1.98, 9.54, 9.74, M.bulb, .94, .96, N); lamps.push([x, 1.86, 9.64]);
  }
  {
    const p = [], b = [], n = 22, x0 = 1.0, w = 5.8 / n;
    for (let i = 0; i < n; i++) { p.push(at(x0 + w * (i + .5), .84, 9.62)); b.push(at(x0 + w * i, .86, 9.65)); }
    b.push(at(x0 + 5.8, .86, 9.65)); b.push(at(x0 + 2.9 + .06, .86, 9.66));
    swarm(boxGeo(w - .03, 1.5, .04, .9), M.teak, p, .92, .98, i => C('#ffffff').multiplyScalar(.78 + ((i * 37) % 10) / 22));
    swarm(boxGeo(.055, 1.58, .075, 1), M.steel, b, .91, .97);
  }

  // ---- the street around it: only at the start and the end
  const site = new THREE.Group(); scene.add(site);
  const gt = X.grass(); gt.map.repeat.set(34, 34);
  const groundMat = new THREE.MeshStandardMaterial({ ...gt, alphaMap: X.fade(), transparent: true, roughness: 1, color: '#d9d2b4' });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), groundMat); ground.position.y = -.03; ground.receiveShadow = true; ground.renderOrder = -2; site.add(ground);
  const rt = X.road(); rt.map.repeat.set(12, 1); rt.normalMap.repeat.set(30, 2.6);
  const rf = document.createElement('canvas'); rf.width = 512; rf.height = 32; { const g = rf.getContext('2d'), q = g.createLinearGradient(0, 0, 512, 0); q.addColorStop(0, '#000'); q.addColorStop(.3, '#fff'); q.addColorStop(.7, '#fff'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, 512, 32); }
  const roadMat = new THREE.MeshStandardMaterial({ ...rt, alphaMap: new THREE.CanvasTexture(rf), transparent: true, roughness: .95, color: '#b9b6b1' });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(110, 9).rotateX(-Math.PI / 2), roadMat); road.position.set(0, -.015, 16.9); road.receiveShadow = true; road.renderOrder = -1; site.add(road);
  const apron = new THREE.Mesh(boxGeo(6.6, .04, 2.6, 1.9), M.pave); apron.position.set(3.9, -.01, 11.2); apron.receiveShadow = true;
  const grow = new THREE.Group(); grow.add(apron); site.add(grow);
  {
    const L = [];
    for (const [x, z, h, r] of [[-15, -9, 5.4, 3.0], [-20, -1, 4.4, 2.6], [13.5, -13, 5.6, 3.2], [19, -6, 4.6, 2.7], [3, -19, 5.4, 3.1], [-7, -18, 5, 2.8], [23, 3, 3.8, 2.2], [-27, -14, 5.4, 3.3], [10, -24, 6, 3.6], [-15, -27, 6, 3.6], [29, -14, 5.6, 3.4]]) { trunk(x, z, h * .72, 0, grow); crown(L, x, h * 1.08, z, r * 1.25, 3400); }
    for (let i = 0; i < 2600 * dens; i++) { const s = rnd() > .5 ? 1 : -1; L.push(at(s * R(8.2, 9.6), R(0, .8) * R(.4, 1), R(-10, 7), R(.16, .3), undefined, R(-1.2, 1.2), R(0, 6.28), R(-1, 1))); }
    const im = new THREE.InstancedMesh(leaf, LM, L.length); L.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, tint()); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; grow.add(im);
  }

  // ---- the studio table: during the design steps the house is a card model on an ash desk
  const desk = new THREE.Group(); scene.add(desk);
  const TY = -.92, ash = X.wood('#dcc7a6', '#b08f64', '#f0e0c4', 3, 1), bass = X.wood('#d9b888', '#a97f4e', '#eed5ad', 1, 0);
  const std = o => new THREE.MeshStandardMaterial({ roughness: .9, ...o });
  ash.map.repeat.set(21, 21); ash.normalMap.repeat.set(21, 21);
  const topMat = std({ ...ash, alphaMap: X.fade(), transparent: true, roughness: .55, color: '#f1e8da' });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(270, 270).rotateX(-Math.PI / 2), topMat); top.position.y = TY; top.receiveShadow = true; top.renderOrder = -3; desk.add(top);
  const card = std({ ...pl, color: '#e6ddcc', roughness: .96, normalScale: new THREE.Vector2(.3, .3) }), bassM = mat(bass, 1.4, { roughness: .7 }), darkM = mat(bass, 1.4, { color: '#8d6b4b', roughness: .6 }), film = std({ color: '#b9cbd0', roughness: .12, envMapIntensity: 1.4 });
  const cork = std({ color: '#a9b08a', roughness: 1 });
  const props = new THREE.Group(); desk.add(props);
  const put = (g, m, x, y, z, ry = 0, to = props) => { const k = new THREE.Mesh(g, m); k.position.set(x, TY + y, z); k.rotation.y = ry; k.castShadow = k.receiveShadow = true; to.add(k); return k; };
  { // rolled drawings, a scale rule, pencils
    const roll = (r, l) => new THREE.CylinderGeometry(r, r, l, 36, 1, false).rotateZ(Math.PI / 2), core = std({ color: '#6f675c' });
    for (const [x, z, a, r, l] of [[17, -15, .5, 1.05, 19], [19.5, -12.6, .42, .85, 17]]) { put(roll(r, l), card, x, r, z, a); put(roll(r * .72, l + .04), core, x, r, z, a); }
    const pen = (x, z, a, c) => { const g = new THREE.Group(); g.position.set(x, TY + .36, z); g.rotation.y = a; props.add(g);
      const p = (geo, m, px) => { const k = new THREE.Mesh(geo, m); k.position.x = px; k.castShadow = true; g.add(k); };
      p(new THREE.CylinderGeometry(.36, .36, 12, 6).rotateZ(Math.PI / 2), std({ color: c, roughness: .4 }), 0); p(new THREE.CylinderGeometry(.09, .36, 1.4, 12).rotateZ(Math.PI / 2), bassM, -6.7); p(new THREE.CylinderGeometry(.01, .09, .4, 8).rotateZ(Math.PI / 2), core, -7.6); };
    pen(15.5, 6, 1.15, '#ad4120'); pen(17.6, 7.4, 1.32, '#22303a');
    put(boxGeo(1.7, .22, 20, 1), std({ color: '#b9b2a4', metalness: .2, roughness: .5 }), 13.2, .11, -3, .06);
  }
  // neighbours and trees in card, so the sun has something to throw shadows with
  const context = new THREE.Group(); context.position.y = TY; desk.add(context);
  for (const [x, z, w, d, h] of [[-13.4, -5, 7, 9, 5.4], [-13, 6.5, 6.4, 7, 3.6], [-3, -16.5, 9, 6, 6.6], [8.6, -16, 7, 6, 4]]) { const k = new THREE.Mesh(boxGeo(w, h, d, 2), card); k.position.set(x, h / 2, z); k.castShadow = k.receiveShadow = true; context.add(k); const l = new THREE.Mesh(boxGeo(w + .5, .3, d + .5, 2), card); l.position.set(x, h + .15, z); l.castShadow = true; context.add(l); }
  for (const [x, z, r] of [[-9.6, 11.6, 1.5], [-6.4, 13, 1.1], [-8.9, -11.6, 1.7], [3.2, -12.6, 1.4], [-17.5, 12, 1.6]]) { const k = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 3), cork); k.position.set(x, r * 1.75, z); k.castShadow = true; context.add(k); const t = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, r * 1.6, 8), bassM); t.position.set(x, r * .8, z); context.add(t); }

  // drawings, made from the same dimensions as the model
  const walls = [[-6.55, 6.55, -8.7, -8.5], [-6.55, -6.35, -8.5, 3.9], [6.35, 6.55, -8.5, -.8], [-6.35, -1.9, 3.2, 3.4], [-2.1, -1.9, -.9, 3.3], [-1.9, 6.35, -1.1, -.9], [-1.4, -1.2, -8.5, -1.1], [-6.35, -1.2, -4.3, -4.1], [2.6, 2.8, -8.5, -4], [-1.2, 6.35, -4.1, -3.9]];
  const paper = X.sheet(PW * 2, PD * 2, (g, L) => { // pencil plan on the plot
    g.setLineDash([.3, .2]); L(-7.45, -9.75, 7.45, 9.75); g.setLineDash([]);
    for (const [a, b, c, d] of walls) { g.globalAlpha = .28; g.fillRect(a, c, b - a, d - c); g.globalAlpha = .9; L(a, c, b, d); }
    for (const [x, z] of [[-6.3, 4.2], [.1, 4.2], [6.3, 4.2], [6.3, -.6]]) { g.globalAlpha = .8; g.fillRect(x - .28, z - .26, .56, .52); }
    g.globalAlpha = .55; for (let i = 0; i < 9; i++) L(-1.0, -8.2 + i * .42, 2.4, -7.78 + i * .42);
    L(2.8, -.4, 5, 4.2); L(1, 9.5, 6.8, 9.7); for (const [x, z, r] of [[-5, 7, 1.1], [-3, 7.8, .8], [-6.4, 6, .7]]) { g.beginPath(); for (let i = 0; i < 40; i++) { const a = i * .7, q = r * (.8 + .2 * Math.sin(i * 2.4)); g.lineTo(x + Math.cos(a) * q, z + Math.sin(a) * q); } g.stroke(); }
    g.globalAlpha = .7; for (const [t, x, z] of [['Living', -4.1, .2], ['Kitchen', -4, -6.3], ['Bedroom', 4.6, -6.2], ['Dining', 1.6, -2.4], ['Car porch', 3.6, 2.2], ['Garden', -4, 8.6]]) g.fillText(t, x, z);
  });
  const planMat = std({ map: paper, transparent: true, roughness: 1 });
  const plan = new THREE.Mesh(new THREE.PlaneGeometry(PW * 2, PD * 2).rotateX(-Math.PI / 2), planMat); plan.position.y = .012; plan.receiveShadow = true; plan.renderOrder = 1; desk.add(plan);
  const elev = side => X.sheet(20, 13, (g, L) => {
    g.save(); g.translate(0, 3.6); g.scale(1.05, -1.05);
    const q = side ? [[-8.9, 4.75, .32, 3.3], [-9, 5, 3.3, 3.95], [-8.7, 4.4, 3.95, 6.8], [-9, 5, 6.8, 7.4], [-8.4, -4.4, 7.4, 9.6], [-8.6, -4.1, 9.6, 9.95], [-7, -5.8, 1, 2.4], [-4.3, -2.9, 1, 2.4], [.2, 1.6, 1, 2.4], [-6.8, -5.4, 4.7, 6.1], [-3.3, -1.9, 4.7, 6.1]]
      : [[-6.6, 6.6, 0, .32], [-6.6, -6, .32, 3.3], [-.2, .4, .32, 3.3], [6, 6.6, .32, 3.3], [-7, 7.08, 3.3, 3.95], [-6.6, -6, 3.95, 6.8], [-2.45, -.1, 3.95, 6.8], [.1, 2.7, 3.95, 7.7], [-7, .62, 6.8, 7.4], [-1.7, 3.17, 7.7, 8.24], [2.7, 6.4, 3.95, 6.5], [.4, 6.7, 6.5, 6.86], [-.2, 4.2, 6.86, 9.6], [-.45, 4.45, 9.6, 9.95], [-5, -2.95, .4, 2.6], [1, 2.4, .5, 2.6], [3.7, 5.5, .95, 2.6], [3.3, 5.6, 4.05, 6], [-4.9, -3.2, 4.05, 6.2]];
    for (const [a, b, c, d] of q) L(a, c, b, d);
    g.globalAlpha = .4; if (!side) for (let i = 1; i < 11; i++) L(-2.45 + i * .213, 3.95, -2.45 + i * .213, 6.8); else for (let i = 0; i < 11; i++) L(.6 + i * .3, 3.95, .6 + i * .3, 6.8);
    g.globalAlpha = 1; L(-9.6, 0, 9.6, 0); g.restore();
    g.fillText(side ? 'Side elevation' : 'Front elevation', -7, 5.4); L(4.5, 4.4, 9.5, 6); g.fillText('D5-Agrini', 7, 5.4);
  });
  const sheets = [[elev(0), 1.5, 17.4, .05], [elev(1), 13.6, 15.6, -.3]].map(([t, x, z, a], i) => { const k = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 9.4).rotateX(-Math.PI / 2), std({ map: t, roughness: 1, side: THREE.DoubleSide })); k.position.set(x, TY + .04 + i * .03, z); k.rotation.y = a; k.castShadow = k.receiveShadow = true; desk.add(k); return k; });
  // the approval: a timber stamp presses the front drawing
  const inkMat = new THREE.MeshBasicMaterial({ map: X.stamp(), transparent: true, depthWrite: false }), ink = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 3.7).rotateX(-Math.PI / 2), inkMat); ink.position.set(4.6, TY + .06, 17); ink.rotation.y = .3; desk.add(ink);
  const stamp = new THREE.Group(); desk.add(stamp);
  for (const [r0, r1, h, y, m] of [[1.75, 1.75, .35, .18, std({ color: '#4a4440' })], [1.7, 1.8, .8, .75, darkM], [.5, .75, 1.7, 1.9, darkM], [.85, .6, .7, 3, darkM]]) { const k = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 40), m); k.position.y = y; k.castShadow = true; stamp.add(k); }
  { const k = new THREE.Mesh(new THREE.SphereGeometry(.88, 32, 20), darkM); k.position.y = 3.7; k.castShadow = true; stamp.add(k); }

  // the house swaps into card and basswood
  const asCard = new Map([[M.plaster, card], [M.band, card], [M.floor, card], [M.concrete, card], [M.grey, card], [M.teak, bassM], [M.ceil, bassM], [M.frame, bassM], [M.door, bassM], [M.terracotta, bassM], [M.steel, darkM], [M.chrome, darkM], [M.black, darkM], [M.pane, film], [M.bulb, card]]);
  const swaps = []; house.traverse(o => { if (o.isMesh && asCard.has(o.material)) swaps.push([o, o.material, asCard.get(o.material)]); });
  let model = false;
  const setModel = m => { if (m !== model) { model = m; for (const [o, a, b] of swaps) o.material = m ? b : a; } };

  // sun path over the plot
  const sunAt = t => { const a = Math.PI * lerp(.08, .95, t); return new THREE.Vector3(Math.cos(a) * 15, Math.sin(a) * 13, 6); };
  const pathMat = new THREE.MeshBasicMaterial({ color: '#d0801f', transparent: true }), path = new THREE.InstancedMesh(new THREE.SphereGeometry(.12, 12, 8), pathMat, 45); path.frustumCulled = false;
  for (let i = 0; i < 45; i++) path.setMatrixAt(i, new THREE.Matrix4().setPosition(sunAt(i / 44))); scene.add(path);
  const sunMat = new THREE.MeshBasicMaterial({ color: '#f7a52e', transparent: true }), sunBall = new THREE.Mesh(new THREE.SphereGeometry(.85, 32, 20), sunMat); scene.add(sunBall);
  const tapeMat = std({ color: '#2a353c', transparent: true, roughness: .6 }), tape = new THREE.Group(); desk.add(tape);
  for (const [w, d, x, z] of [[PW * 2, .07, 0, PD + 1.2], [.07, 1, -PW, PD + 1.2], [.07, 1, PW, PD + 1.2], [.07, PD * 2, PW + 1.2, 0], [1, .07, PW + 1.2, -PD], [1, .07, PW + 1.2, PD]]) { const k = new THREE.Mesh(new THREE.BoxGeometry(w, .05, d), tapeMat); k.position.set(x, TY + .03, z); tape.add(k); }

  // ---- light
  const sun = new THREE.DirectionalLight('#fff1da', 4);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 80 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; sun.shadow.radius = 3;
  scene.add(sun);
  const warm = [[1.6, 2.8, 2.6, 30], [4.6, 2.8, 1.2, 26], [-3.8, 6.2, 2.4, 26], [4.4, 5.6, -.6, 10]].map(([x, y, z, i]) => { const l = new THREE.PointLight('#ffb566', 0, 13, 1.7); l.position.set(x, y, z); l.userData.i = i; scene.add(l); return l; });
  const glowMat = new THREE.PointsMaterial({ map: X.glow(), size: 2.1, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
  // points, because the occlusion pass skips them
  const glows = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...lamps, ...spots.map(([x, y, z]) => [x, y - .2, z])].flatMap(([x, y, z]) => [x, y, z + .25]), 3)), glowMat); scene.add(glows);

  // ---- post: ambient occlusion on larger screens
  let composer, gtao;
  if (ao) {
    const rt2 = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt2);
    const rp = new RenderPass(scene, camera); rp.clearAlpha = 0; composer.addPass(rp);
    gtao = new GTAOPass(scene, camera, 4, 4);
    gtao.updateGtaoMaterial({ radius: .9, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 12, screenSpaceRadius: false });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
    composer.addPass(gtao); composer.addPass(new OutputPass());
  }

  // azimuth, elevation, distance, look-at height
  const keys = [[-24, 5.5, 41, 3.9], [32, 36, 48, 0], [20, 36, 52, 1], [-30, 34, 48, 1.4], [-50, 31, 48, 2.2], [8, 32, 59, .3], [16, 35, 59, -.4], [38, 6, 46, 2.6], [-24, 4.2, 40, 4.3]];
  const pose = p => { const i = Math.min(keys.length - 2, Math.floor(p)), t = smooth(p - i); return keys[i].map((v, k) => lerp(v, keys[i + 1][k], t)); };

  function build(b) { // the card model leaves out piles, planting and the street wall
    for (const q of parts) {
      const t = seg(b, q.a, q.b), e = ease(t); q.obj.visible = t > 0 && !(model && (q.mode === 'pile' || q.a >= .84)); if (!t) continue;
      if (q.mode === 'swarm') q.obj.count = Math.ceil(q.n * t);
      else if (q.mode === 'drop') q.obj.position.y = q.y + (1 - e) * 5;
      else if (q.mode === 'pile') q.obj.position.y = q.y + (1 - e) * 4.3;
      else if (q.mode === 'push') q.obj.position.z = (q.z ??= q.obj.position.z) + (1 - e) * 3;
      else if (q.mode === 'drive') q.obj.position.z = 1.7 + (1 - e) * 5;
      else q.obj.scale.y = Math.max(.001, e);
    }
  }
  let W = 1, H = 1;
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); camera.aspect = W / H;
    if (composer) { composer.setPixelRatio(dpr); composer.setSize(W, H); }
  }
  const v = new THREE.Vector3();
  const place = (el, x, y, z, o) => { v.set(x, y, z).project(camera); el.style.opacity = o; el.style.transform = `translate(${(v.x + 1) / 2 * W}px, ${(1 - v.y) / 2 * H}px) translate(-50%,-50%)`; };

  // slow machines step down: sharpness first, then occlusion
  let slow = 0, last = 0;
  function pace(now) {
    const d = now - last; last = now; if (d > 120 || d < 1) return;
    slow = d > 26 ? slow + 1 : Math.max(0, slow - .5);
    if (slow > 14) { slow = 0; if (dpr > 1) { dpr = Math.max(1, dpr - .5); resize(); } else ao = false; }
  }

  // p: 0 hero, 1-6 design steps, 7-8 construction
  function render(p, mx = 0, my = 0) {
    pace(performance.now());
    setModel(p > .93 && p < 6.82);
    const making = p < 1 ? 0 : p < 3.5 ? lerp(.12, .37, seg(p, 2.8, 3.15)) * (p > 2.75) : p < 6.3 ? lerp(.37, .88, smooth(seg(p, 3.5, 4.35))) : .88 * (1 - smooth(seg(p, 6.35, 6.72)));
    build(p < 1 ? 1 - smooth(seg(p, .12, .8)) : p < 6.9 ? making : seg(p, 7, 7.92));
    const b = seg(p, 7, 7.92);

    const around = p < 1 ? 1 - smooth(seg(p, .5, .8)) : smooth(seg(p, 6.72, 6.98));
    site.visible = around > .005; groundMat.opacity = roadMat.opacity = around; grow.scale.set(1, Math.max(.001, around), 1); grow.visible = around > .02;

    const table = smooth(seg(p, .62, .95)) * (1 - smooth(seg(p, 6.62, 6.88)));
    desk.visible = table > .005; topMat.opacity = table; props.visible = table > .5;
    const cx = smooth(seg(p, 1.25, 1.75)) * (1 - smooth(seg(p, 2.45, 2.85))); context.visible = cx > .01; context.scale.set(1, Math.max(.001, cx), 1);
    planMat.opacity = smooth(seg(p, 2.3, 2.75)) * (1 - seg(p, 6.6, 6.75)); plan.visible = planMat.opacity > .01;
    sheets.forEach((k, i) => { const t = ease(seg(p, 4.5 + i * .15, 4.95 + i * .1)) * (1 - smooth(seg(p, 6.35, 6.7))); k.visible = t > .001; k.position.x = (i ? 13.6 : 1.5) + (1 - t) * 34; });
    const hit = smooth(seg(p, 5.55, 5.78)), up = smooth(seg(p, 5.82, 6.02)); ink.visible = p > 5.78 && p < 6.4; stamp.visible = p > 5.5 && p < 6.4; stamp.position.set(4.6 - up * 5.6, TY + (1 - hit) * 9 + Math.sin(up * Math.PI) * 3, 17 + up * 1.4);
    const sv = seg(p, 1.3, 1.8) * (1 - seg(p, 2.35, 2.7)); pathMat.opacity = sv * .8; sunMat.opacity = tapeMat.opacity = sv; path.visible = sunBall.visible = tape.visible = sv > .01;

    const day = p < 1 ? lerp(.7, .3, smooth(p)) : p < 2.7 ? lerp(.3, .74, smooth(seg(p, 1.35, 2.5))) : lerp(.74, .36, smooth(seg(p, 2.7, 6))), sp = sunAt(day), dusk = smooth(seg(p, 7.6, 8)), gold = smooth(seg(p, 7.1, 7.75));
    sunBall.position.copy(sp); sun.position.set(sp.x * 1.5, sp.y * 1.25 + 3, 17);
    if (dusk) { sun.position.lerp(v.set(23, 6.5, -21), dusk); sun.position.y += Math.sin(dusk * Math.PI) * 9; } // the sun goes down behind the house
    sun.intensity = lerp(lerp(4, 2.7, table), 3.4, dusk); sun.color.set('#fff1da').lerp(C('#ffb27a'), gold).lerp(C('#ff8a4a'), dusk);
    scene.environmentIntensity = lerp(lerp(lerp(.62, .46, table), .5, gold), .4, dusk);
    M.pane.emissiveIntensity = dusk * 1.05; M.bulb.emissiveIntensity = dusk * 5; glowMat.opacity = dusk * .8; glows.visible = dusk > .01;
    warm.forEach(l => { l.intensity = dusk * l.userData.i; });

    const [az, el, r, ty] = pose(p), side = smooth(seg(p, .4, 1)), portrait = camera.aspect < 1;
    const D2 = r * (portrait ? clamp(1.02 / camera.aspect, 1, 2.3) : clamp(1.5 / camera.aspect, 1, 1.4) * (1 + .1 * side));
    const A = THREE.MathUtils.degToRad(az + mx * 6), E = THREE.MathUtils.degToRad(Math.max(1.2, el + my * 2));
    camera.position.set(Math.sin(A) * Math.cos(E) * D2, ty + Math.sin(E) * D2, Math.cos(A) * Math.cos(E) * D2); camera.lookAt(0, ty, 0);
    if (portrait) camera.setViewOffset(W, H, 0, H * lerp(.05, .13, side), W, H); else camera.setViewOffset(W, H, -W * .18 * side, -H * lerp(.075, .02, side), W, H);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();

    place(labels.w, 0, 0, PD + 2.2, sv); place(labels.d, PW + 2.4, 0, 0, sv);
    const lv = seg(p, 4.0, 4.2) * (1 - seg(p, 4.45, 4.7)) * !portrait; place(labels.g, 10.4, .6, 4, lv); place(labels.f, 10.4, 3.95, 4, lv); place(labels.t, 10.4, 7.2, 4, lv);
    if (ao && composer) composer.render(); else renderer.render(scene, camera);
    v.set(-Math.sin(A) * 900, camera.position.y, -Math.cos(A) * 900).project(camera);
    return { b, dusk, az, el, table, horizon: (v.y + 1) / 2, centre: (v.x + 1) / 2 };
  }
  resize();
  // compile every material off the main thread while the opening plays, then draw each stage once so nothing stalls mid-scroll
  async function prepare() {
    const shown = []; scene.traverse(o => { shown.push([o, o.visible]); o.visible = true; });
    const back = () => shown.forEach(([o, v]) => { o.visible = v; }), target = composer ? composer.renderTarget1 : null, jobs = [];
    for (const m of [true, false]) { setModel(m); renderer.setRenderTarget(target); jobs.push(renderer.compileAsync(scene, camera)); renderer.setRenderTarget(null); }
    back(); await Promise.race([Promise.all(jobs), new Promise(r => setTimeout(r, 2600))]);
  }
  return { render, resize, prepare, stages: [.7, 1.5, 2.6, 3.2, 5.9, 6.75, 7.05, 7.7, 8, 0] };
}
