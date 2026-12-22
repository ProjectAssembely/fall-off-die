// Fall off = die. Content and numbers live in data.js.
const $ = id => document.getElementById(id);
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = a => a[Math.floor(rand(a.length))];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const coarse = matchMedia('(pointer:coarse)').matches;
const cleanName = s => String(s ?? '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 12) || 'Player';   // names are safe to put in HTML after this

const SPEED = 5.4, GRAVITY = 25, JUMP = 8.3, HALF = .3, TALL = 1.8, EYE = 1.55;
const STUN = .3, KNOCK_MAX = 22, DRAW_TIME = .8, ARROW_SPEED = 30, DROP = 11;
let LONG = 15, WIDE = 2;            // the platform reaches this many blocks each way from the middle; set by sizeFor()

// ---------- saved options and progress ----------
const load = (k, d) => { try { return {...d, ...JSON.parse(localStorage.getItem(k) || '{}')}; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const fresh = () => ({platform: 0, items: ['sword', 'bow'], st: {power: 0, resist: 0, health: 0}, trades: 0, rounds: 0, wins: 0, best: 0});
let opts = load('falloff-opts', {size: 4, mode: 'online', name: '', muted: false, code: '', made: ''}), my = load('falloff-progress', fresh());
if (![2, 4, 6, 8, 10].includes(opts.size)) opts.size = 4;
if (!THEMES[my.platform] || !Array.isArray(my.items) || !my.items.length || my.items.some(i => !ITEMS[i]) || !my.st) my = fresh();
my.best = Math.max(my.best | 0, my.platform);
const saveOpts = () => store('falloff-opts', opts), saveMy = () => store('falloff-progress', my);

// ---------- sound ----------
let audio, silent = false;
function wakeAudio() { try { audio = audio || new (window.AudioContext || webkitAudioContext)(); audio.resume(); } catch {} }
function tone(type, from, to, len, vol, delay = 0) {
  if (!audio || opts.muted || silent || phase === 'menu') return;
  const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
}
const sfx = {
  swing: () => tone('triangle', 900, 260, .1, .05),
  hit: () => { tone('square', 200, 55, .17, .12); tone('triangle', 1300, 300, .08, .1); },
  shoot: () => { tone('sawtooth', 320, 110, .1, .06); tone('sine', 900, 500, .16, .05); },
  stick: () => tone('square', 170, 90, .06, .05),
  splash: () => { tone('triangle', 1500, 300, .18, .08); tone('sine', 500, 90, .3, .09); },
  boom: () => { tone('sawtooth', 160, 30, .5, .16); tone('square', 90, 35, .4, .1); },
  drink: () => { tone('sine', 300, 700, .12, .07); tone('sine', 360, 860, .12, .07, .13); },
  build: () => { tone('square', 240, 250, .06, .06); tone('square', 360, 370, .08, .06, .08); },
  jump: () => tone('sine', 230, 400, .1, .04),
  fall: () => tone('sine', 700, 60, 1, .12),
  crack: () => tone('triangle', 120, 50, .13, .05),
  tick: () => tone('square', 440, 430, .1, .05),
  go: () => tone('square', 880, 870, .28, .06),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone('square', f, f * .99, .18, .06, i * .11))
};

// ---------- scene ----------
let renderer;
try { renderer = new THREE.WebGLRenderer({canvas: $('view'), antialias: true}); }
catch (e) { $('fail').hidden = false; $('menu').hidden = true; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.5 : 2));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#120e24');
scene.fog = new THREE.Fog('#120e24', 30, 95);
const camera = new THREE.PerspectiveCamera(70, 1, .1, 260);
const hemi = new THREE.HemisphereLight('#9d97e8', '#4a2f5e', .62); scene.add(hemi);
const moonLight = new THREE.DirectionalLight('#b9c8ff', .5);
moonLight.position.set(-12, 24, -9); moonLight.castShadow = true;
moonLight.shadow.mapSize.set(2048, 2048);
Object.assign(moonLight.shadow.camera, {left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60});
moonLight.shadow.bias = -.0008; moonLight.shadow.normalBias = .03;
scene.add(moonLight);

// sky: square stars, square moon, slab clouds drifting below
const drift = [], cloud = new THREE.MeshLambertMaterial({color: '#6a5f9c', transparent: true, opacity: .5});
{
  const box = new THREE.BoxGeometry(1, 1, 1), m = new THREE.Matrix4();
  const stars = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({color: '#dcd6ff', fog: false}), 420);
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (let i = 0; i < 420; i++) {
    v.set(rand(-1, 1), rand(-.45, 1), rand(-1, 1)).normalize().multiplyScalar(190);
    q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), v.clone().normalize()); s.setScalar(rand() < .12 ? 1.3 : rand(.35, .75));
    stars.setMatrixAt(i, m.compose(v, q, s));
  }
  stars.frustumCulled = false; scene.add(stars);
  const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d');
  g.fillStyle = '#f2efff'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#cdc7ea';
  for (const [x, y, w, h] of [[3, 3, 4, 3], [10, 2, 2, 2], [9, 8, 4, 4], [3, 11, 3, 2], [6, 8, 1, 1], [13, 6, 1, 2]]) g.fillRect(x, y, w, h);
  const tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter;
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshBasicMaterial({map: tex, fog: false}));
  moon.position.set(-75, 62, -140); moon.lookAt(0, 0, 0); scene.add(moon);
  for (let i = 0; i < 22; i++) {
    const k = new THREE.Mesh(box, cloud); k.scale.set(rand(7, 18), 1.2, rand(6, 13));
    k.position.set(rand(-60, 60), rand(-24, -15), rand(-60, 60)); k.userData.v = rand(.3, .8); drift.push(k); scene.add(k);
  }
}

// ---------- blocks: textures are painted per platform ----------
const mats = {};
for (const k of ['top', 'side', 'under', 'rock', 'deck', 'lamp']) mats[k] = new THREE.MeshLambertMaterial();
mats.lamp.emissive.set('#ffffff');
function pixels(paintAt) {
  const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { g.fillStyle = paintAt(x, y); g.fillRect(x, y, 1, 1); }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; return t;
}
const cube = new THREE.BoxGeometry(1, 1, 1), inst = {};
const KINDS = {ground: [mats.side, mats.side, mats.top, mats.under, mats.side, mats.side], under: mats.under, rock: mats.rock, deck: mats.deck, lamp: mats.lamp};
for (const k in KINDS) {
  const m = inst[k] = new THREE.InstancedMesh(cube, KINDS[k], k === 'lamp' ? 12 : 1800);
  m.castShadow = m.receiveShadow = k !== 'lamp'; m.frustumCulled = false;
  m.setColorAt(0, new THREE.Color('#fff')); m.count = 0; scene.add(m);   // colours are sized from count, so set one first
}
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  r.addColorStop(0, '#ffffffaa'); r.addColorStop(1, '#ffffff00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const lamps = Array.from({length: 8}, () => {
  const light = new THREE.PointLight('#ffb45a', 1.35, 11, 1.6), glow = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false}));
  glow.scale.setScalar(3.4); scene.add(light, glow); return {light, glow, col: null};
});
let theme = THEMES[0], themeNo = -1;
function setTheme(n) {
  theme = THEMES[n]; if (n === themeNo) return; themeNo = n;
  const t = theme, fringe = Array.from({length: 16}, () => 3 + Math.floor(rand(3)));
  const maps = {
    top: () => pick(t.top), under: () => pick(t.under), side: (x, y) => pick(y < fringe[x] ? t.top : t.under),
    rock: (x, y) => y % 8 === 7 || (x + (y > 7 ? 8 : 0)) % 16 === 15 ? t.under[3] : pick(t.rock),
    deck: (x, y) => y % 4 === 3 ? t.under[3] : (x + (y >> 2) * 5) % 16 === 0 ? t.under[1] : pick(t.deck),
    lamp: (x, y) => x < 1 || y < 1 || x > 14 || y > 14 ? t.under[1] : pick(t.lamp)
  };
  for (const k in maps) { mats[k].map?.dispose(); mats[k].map = pixels(maps[k]); mats[k].needsUpdate = true; }
  mats.lamp.emissiveMap = mats.lamp.map;
  scene.background.set(t.sky); scene.fog.color.set(t.sky); cloud.color.set(t.cloud); document.body.style.background = t.sky;
  hemi.color.set(t.hemi[0]); hemi.groundColor.set(t.hemi[1]); hemi.intensity = t.hemi[2]; moonLight.intensity = .5 * (t.glow || 1);
  for (const l of lamps) { l.light.color.set(t.lampLight); l.glow.material.color.set(t.lampLight); }
}

// ---------- platform ----------
// column state: 0 solid, 1 about to drop, 2 fallen. lock > 0 means an anchor holds it
const cols = new Map(), key = (x, z) => x + ',' + z;
let colList = [], crumble = [], crumbleTotal = 1;
const has = (list, x, z) => list.some(p => p[0] === x && p[1] === z);
const TINT = {w: new THREE.Color('#ffffff'), warn: new THREE.Color('#ff5a4a'), lock: new THREE.Color('#ffd23a')};
const mtx = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
let layout = {pillars: [], holes: [], crates: []};
function sizeFor(fighters) {       // stretch the platform's plan (drawn for 31 x 5) to the number of fighters, then fill the extra room
  const n = clamp(fighters, 2, 10), S = RULES.size, between = ([a, b]) => Math.round(a + (b - a) * (n - 2) / 8);
  LONG = between(S.long); WIDE = between(S.wide);
  const used = new Map(), free = (x, z, gap) => { for (const [k, kind] of used) { const [a, b] = k.split(',').map(Number), d = Math.max(Math.abs(a - x), Math.abs(b - z)); if (d < (kind === 'crates' ? 1 : gap)) return false; } return true; };
  layout = {pillars: [], holes: [], crates: []};
  const put = (kind, x, z, gap) => { if (Math.abs(x) > WIDE || Math.abs(z) >= LONG || !free(x, z, gap)) return false;
    if (kind === 'holes' && (Math.abs(x) === WIDE || layout.holes.length >= between(S.holes))) return false; used.set(key(x, z), kind); layout[kind].push([x, z]); return true; };
  for (const kind of ['pillars', 'holes', 'crates']) for (const [x, z] of theme[kind]) put(kind, Math.round(x * WIDE / 2) + 0, Math.round(z * LONG / 15) + 0, kind === 'crates' ? 1 : 2);   // gaps never touch, so no part gets cut off
  let seed = themeNo * 97 + n * 13 + 7; const roll = m => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648 * m;     // same extras on every player's screen
  const extra = Math.round((LONG * 2 + 1) * (WIDE * 2 + 1) / 34 - used.size);
  for (let i = 0, tries = 0; i < extra && tries < 400; tries++) {
    const x = Math.floor(roll(WIDE * 2 + 1)) - WIDE, z = Math.floor(roll(LONG * 2 - 1)) - LONG + 1, kind = i % 7 === 3 && layout.pillars.length < lamps.length ? 'pillars' : 'crates';
    if (put(kind, x, z, 2)) i++;
  }
  Object.assign(moonLight.shadow.camera, {left: -LONG - 5, right: LONG + 5, top: LONG + 5, bottom: -LONG - 5}); moonLight.shadow.camera.updateProjectionMatrix();
}
function spawnSpots(n) {           // spread along the platform, at least RULES.spawnGap blocks from each other
  const open = colList.filter(c => !c.top && Math.abs(c.x) < WIDE && Math.abs(c.z) < LONG - 1), spots = [], far = LONG - 3;
  for (let i = 0; i < n; i++) {
    const z = -far + 2 * far * i / (n - 1), x = (i % 2 ? 1 : -1) * rand(WIDE - 1); let best = null, score = 1e9;
    for (const c of open) { const gap = Math.min(99, ...spots.map(s => Math.hypot(s.x - c.x, s.z - c.z))), s = Math.hypot(c.x - x, c.z - z) + (gap < RULES.spawnGap ? 100 - gap : 0); if (s < score) { score = s; best = c; } }
    spots.push(best);
  }
  return spots.sort(() => rand() - .5);
}
function buildPlatform(fighters) {
  sizeFor(fighters);
  cols.clear(); colList = []; for (const k in inst) inst[k].count = 0;
  const put = (c, kind, y) => { const m = inst[kind], i = m.count++; c.blocks.push({m, i, y}); };
  for (let x = -WIDE; x <= WIDE; x++) for (let z = -LONG; z <= LONG; z++) {
    if (has(layout.holes, x, z) || (Math.abs(z) === LONG && Math.abs(x) === WIDE)) continue;
    const c = {x, z, blocks: [], state: 0, time: 0, v: 0, dy: 0, top: 0, lock: 0, at: -99};
    put(c, Math.abs(z) < 2 ? 'deck' : 'ground', -1);
    if (Math.abs(x) < WIDE || rand() < .5) put(c, rand() < .5 ? 'under' : 'rock', -2);
    if (Math.abs(x) < WIDE && rand() < .75 - Math.abs(x) * .3) { put(c, 'rock', -3); if (rand() < .4) put(c, 'rock', -4); }
    if (has(layout.pillars, x, z)) { put(c, 'rock', 0); put(c, 'lamp', 1); c.top = 2; }
    if (has(layout.crates, x, z)) { put(c, 'deck', 0); c.top = 1; }
    cols.set(key(x, z), c); colList.push(c); place(c, 0); tint(c, 'w');
  }
  lamps.forEach((l, i) => l.col = layout.pillars[i] ? cols.get(key(...layout.pillars[i])) : null);
  const order = new Map(colList.map(c => [c, Math.abs(c.z) + rand(2.5)]));
  crumble = [...colList].sort((a, b) => order.get(b) - order.get(a)); crumbleTotal = crumble.length;
}
function tint(c, t) { for (const b of c.blocks) { b.m.setColorAt(b.i, TINT[t]); b.m.instanceColor.needsUpdate = true; } }
function place(c, jitter) {
  for (const b of c.blocks) {
    b.m.setMatrixAt(b.i, c.dy < -40 ? zero : mtx.makeTranslation(c.x + jitter, b.y + .5 + c.dy, c.z + jitter));
    b.m.instanceMatrix.needsUpdate = true;
  }
}
function setCol(c, state, time = RULES.warn) {
  if (state === c.state) return;
  if (!c.state) c.at = clock;                       // when it started to go, for how long NPCs take to notice
  c.state = state; c.time = time;
  if (state === 0) { c.dy = c.v = 0; tint(c, 'w'); place(c, 0); burst(c.x, .2, c.z, 3, '#ffffff', 2); }
  if (state === 1) tint(c, 'warn');
  if (state === 2) { sfx.crack(); burst(c.x, -.2, c.z, 3, theme.under[0], 2); }
}
const lockCol = (c, t) => { c.lock = t; if (c.state === 1) setCol(c, 0); tint(c, t > 0 ? 'lock' : 'w'); };
const colAt = (x, z) => cols.get(key(Math.round(x) + 0, Math.round(z) + 0));
const holds = (x, z) => { const c = colAt(x, z); return !!c && c.state < 2; };
const safe = (x, z) => { const c = colAt(x, z); return !!c && c.state === 0; };
const near = (x, z, r) => colList.filter(c => Math.hypot(c.x - x, c.z - z) <= r);
function solid(ix, iy, iz) {
  const c = cols.get(key(ix, iz)); if (!c || c.state > 1) return false;
  for (const b of c.blocks) if (b.y === iy) return true;
  return false;
}
const solidPoint = (x, y, z) => solid(Math.round(x) + 0, Math.floor(y), Math.round(z) + 0);
function slide(p, axis, d) {                       // move along one axis, stop at blocks
  p[axis] += d;
  const e = .001, x0 = Math.round(p.x - HALF + e), x1 = Math.round(p.x + HALF - e), z0 = Math.round(p.z - HALF + e), z1 = Math.round(p.z + HALF - e);
  const y0 = Math.floor(p.y + e), y1 = Math.floor(p.y + TALL - e);
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) if (solid(x + 0, y, z + 0)) {
    if (axis === 'y') p.y = d > 0 ? y - TALL : y + 1;
    else { const c = axis === 'x' ? x : z; p[axis] = d > 0 ? c - .5 - HALF : c + .5 + HALF; }
    return true;
  }
  return false;
}

// ---------- characters and items, built from coloured boxes ----------
const voxMat = new THREE.MeshLambertMaterial({vertexColors: true});
function vox(boxes, shade = 0) {
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const [x, y, z, sx, sy, sz, color] of boxes) {
    const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed(); g.translate(x, y, z);
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.dispose();
    c.set(color); if (shade) c.offsetHSL(0, 0, rand(-shade, shade));
    for (let i = 0; i < 36; i++) col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
const geoCache = {};
const itemGeo = id => geoCache[id] ||= vox(ITEMS[id].art.flatMap((row, y) => row.map((c, x) => c && [0, (7.5 - y) * .062, (x - 7.5) * .062, .068, .062, .062, c]).filter(Boolean)));
const arrowGeo = vox([[0, 0, -.1, .05, .05, .7, '#a9744a'], [0, 0, .3, .1, .1, .14, '#dcd6ff'], [0, 0, -.45, .16, .03, .16, '#ffffff'], [0, 0, -.45, .03, .16, .16, '#ffffff']]);
const icon = id => { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); ITEMS[id].art.forEach((r, y) => r.forEach((k, x) => { if (k) { g.fillStyle = k; g.fillRect(x, y, 1, 1); } })); return c; };
const HATS = {
  ice: [[-.15, .6, 0, .1, .28, .1, '#bfeaff'], [.02, .68, -.05, .12, .42, .12, '#e6f8ff'], [.18, .58, .04, .1, .24, .1, '#bfeaff']],
  wrap: [[0, .12, 0, .53, .05, .53, '#a8976a'], [0, .4, 0, .53, .05, .53, '#a8976a'], [.2, .5, -.2, .08, .1, .3, '#e6dcb9']],
  horns: [[-.24, .56, 0, .1, .2, .1, '#ffe08a'], [.24, .56, 0, .1, .2, .1, '#ffe08a'], [-.3, .7, 0, .08, .14, .08, '#ff8a2a'], [.3, .7, 0, .08, .14, .08, '#ff8a2a']],
  cap: [[0, .58, 0, .86, .16, .86, '#d8433a'], [0, .72, 0, .6, .14, .6, '#d8433a'], [-.25, .67, .2, .12, .03, .12, '#fff'], [.22, .67, -.18, .14, .03, .14, '#fff'], [.05, .8, .08, .14, .03, .14, '#fff']],
  fin: [[0, .62, -.02, .05, .26, .36, '#e08a7a'], [0, .78, -.1, .05, .12, .2, '#e08a7a'], [-.31, .2, -.05, .08, .2, .16, '#e08a7a'], [.31, .2, -.05, .08, .2, .16, '#e08a7a']],
  gear: [[0, .57, 0, .34, .1, .34, '#8a939f'], [0, .68, 0, .07, .16, .07, '#c9a05a'], [0, .8, 0, .34, .08, .1, '#e0b54a'], [0, .8, 0, .1, .08, .34, '#e0b54a']],
  lolly: [[0, .62, 0, .05, .22, .05, '#fff'], [0, .84, 0, .32, .32, .1, '#e8407a'], [0, .84, .06, .16, .16, .02, '#fff']],
  crown: [[0, .56, 0, .5, .08, .5, '#e0b54a'], ...[[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2], [0, .22], [0, -.22]].map(([x, z]) => [x, .66, z, .09, .16, .09, '#ffd96a'])],
  crystal: [[0, .68, 0, .14, .4, .14, '#c78aff'], [-.16, .58, .08, .09, .22, .09, '#e6c4ff'], [.15, .6, -.08, .1, .26, .1, '#a05af0']]
};
function bodyParts(c) {
  if (c.parts) return c.parts;
  const P = .0625, f = (x, y, w, h, color) => [(x + w / 2 - 4) * P, (8 - y - h / 2) * P, .252, w * P, h * P, .012, color], npc = c.hat !== '';
  const head = vox([[0, .25, 0, .5, .5, .5, c.skin], [0, .47, 0, .53, .1, .53, c.hair], [0, .3, -.24, .53, .34, .06, c.hair], [-.25, .36, -.05, .04, .2, .42, c.hair], [.25, .36, -.05, .04, .2, .42, c.hair],
    f(1, 4, 2, 1, npc ? c.eye : '#ffffff'), f(5, 4, 2, 1, npc ? c.eye : '#ffffff'), f(2, 4, 1, 1, c.eye), f(5, 4, 1, 1, c.eye), f(3, 6, 2, 1, '#6d3a30'), f(1, 3, 2, 1, c.hair), f(5, 3, 2, 1, c.hair), ...(HATS[c.hat] || [])]);
  const body = vox([[0, .36, 0, .5, .72, .26, c.shirt], [0, .04, 0, .51, .09, .27, '#2a2140'], [0, .04, .137, .1, .09, .02, '#ffc65a']]);
  const arm = vox([[0, -.14, 0, .23, .34, .25, c.shirt], [0, -.47, 0, .22, .34, .24, c.skin]]);
  const leg = vox([[0, -.28, 0, .245, .56, .25, c.legs], [0, -.63, 0, .25, .16, .26, '#2a2140']]);
  return c.parts = {head, body, arm, leg};
}
function makeBlocky(c) {
  const g = new THREE.Group(), G = bodyParts(c), bits = [];
  const add = (parent, geo, x, y, z) => { const m = new THREE.Mesh(geo, voxMat.clone()); m.castShadow = true; m.position.set(x, y, z); parent.add(m); bits.push(m.material); return m; };
  const torso = new THREE.Group(); torso.position.y = .7; g.add(torso);
  add(torso, G.body, 0, 0, 0);
  const head = add(torso, G.head, 0, .72, 0);
  // the character looks along +z, so its right hand is at -x
  const armR = add(torso, G.arm, -.37, .68, 0), armL = add(torso, G.arm, .37, .68, 0);
  const legs = [add(g, G.leg, -.125, .7, 0), add(g, G.leg, .125, .7, 0)];
  const held = add(armR, itemGeo('sword'), 0, -.38, .42), bow = add(armL, itemGeo('bow'), 0, -.62, .1);
  bow.rotation.x = Math.PI / 2;
  g.userData = {torso, head, armR, armL, legs, held, bow, bits, item: 'sword', glow: ''};
  return g;
}
const freeBlocky = g => { scene.remove(g); g.userData.bits.forEach(m => m.dispose()); };

// ---------- square particles ----------
const bits = Array.from({length: 90}, () => {
  const m = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({color: '#fff'})); m.visible = false; scene.add(m);
  return {m, life: 0, v: new THREE.Vector3()};
});
let bitNext = 0;
function burst(x, y, z, n, color, force) {
  if (silent) return;
  for (let i = 0; i < n; i++) {
    const p = bits[bitNext++ % bits.length], a = rand(6.28);
    p.life = p.full = rand(.25, .55); p.size = rand(.06, .14); p.m.visible = true; p.m.material.color.set(color);
    p.m.position.set(x, y, z); p.v.set(Math.cos(a) * force * rand(.3, 1), rand(force), Math.sin(a) * force * rand(.3, 1));
  }
}

// ---------- round state ----------
// phase: menu, join, count, play, roundEnd, loot
let phase = 'menu', panel = false, players = [], shots = [], clock = 0, phaseT = 0, lastCount = 0, shake = 0, roundNo = 0, winner = null, dropT = 0, feedT = 0, shotNo = 0;
let yaw = 0, pitch = -.2, net = null, lastFeed = [0, '', '', ''], ready = false;
const me = () => players.find(p => p.me), host = () => !net || net.host;
const alive = () => players.filter(p => p.alive);

const slotsOf = ids => ids.map(id => ({id, left: ITEMS[id].uses ?? Infinity}));
function makePlayer(o) {
  const mesh = makeBlocky(o.look); scene.add(mesh);
  const tag = document.createElement('div'); tag.className = 'tag'; tag.innerHTML = '<span></span><i><b></b></i>'; tag.firstChild.textContent = o.name; tag.hidden = true; $('tags').append(tag);
  return Object.assign(o, {
    mesh, tag, y: 0, vx: 0, vy: 0, vz: 0, pitch: 0, ground: true, air: 0, fallen: false, alive: true, blocked: false,
    sel: 0, swing: 0, cool: rand(.4), pull: -1, pressed: false, stun: 0, hits: 0, hitBy: null, hitAt: -9, red: 0, struck: false,
    fx: {}, mask: 0, poisonT: 0, luck: rand(9), kn: 0, kv: [0, 0, 0], acts: 0, to: null,
    mx: 0, mz: 0, wantJump: 0, using: false, think: rand(.4), foe: null, mood: 0, run: 0, side: rand() < .5 ? 1 : -1
  });
}
function clearRound() {
  for (const p of players) freeBlocky(p.mesh);
  for (const a of shots) scene.remove(a.mesh);
  players = []; shots = []; $('tags').textContent = '';
}
const itemOf = p => ITEMS[p.items?.[p.sel]?.id || p.item || 'sword'];

function botEntry(i, n, old) {
  const look = NPC_LOOKS[n][i], ai = THEMES[n].ai;
  if (old) return {uid: 'b' + i, name: look.name, look, lookNo: i, st: old.st, bag: old.bag};
  const st = {power: 0, resist: 0, health: 0}; for (let k = 0; k < ai.stats; k++) st[pick(STATS).id]++;
  const bag = ['sword', 'bow']; for (const id of THEMES[n].likes.slice(0, ai.items)) bag.push(id);
  while (bag.length < 2 + ai.items) bag.push(newItem(bag, n));
  return {uid: 'b' + i, name: look.name, look, lookNo: i, st, bag};
}
const botMemory = {};      // what each NPC has collected on this platform
function newRound() {      // host only
  const demo = phase === 'menu', n = demo ? pickDemo() : here(), list = [];
  setTheme(n); clearRound();
  if (!demo) {
    list.push({uid: net ? net.id : 'me', me: true, name: cleanName(opts.name || 'You'), look: HUMAN_LOOKS[0], lookNo: 0, st: {...my.st}, items: slotsOf(my.items)});
    if (net) for (const g of guests()) if (list.length < 10) {
      const s = Array.isArray(g.presence.st) ? g.presence.st.map(v => clamp(v | 0, 0, 40)) : [0, 0, 0];
      list.push({uid: g.peer, remote: true, name: cleanName(g.presence.nm), look: HUMAN_LOOKS[list.length], lookNo: list.length, st: {power: s[0], resist: s[1] || 0, health: s[2] || 0}, item: 'sword'});
    }
  }
  const total = demo ? 6 : Math.max(opts.size, list.length);
  for (let i = 0; list.length < total && i < 9; i++) {
    const b = botEntry(i, n, demo ? null : botMemory[n]?.[i]); b.npc = true; b.items = slotsOf(b.bag);
    if (!demo) (botMemory[n] ||= {})[i] = b; list.push(b);
  }
  buildPlatform(list.length);
  const spots = spawnSpots(list.length);
  players = list.map((o, i) => {
    const spot = spots[i];
    Object.assign(o, {x: spot.x, z: spot.z, face: spot.z > 0 ? Math.PI : 0, hp: healthOf(o.st), max: healthOf(o.st)});
    return makePlayer(o);
  });
  roundNo++; beginRound(demo);
}
let demoNo = 0;
const pickDemo = () => demoNo++ % THEMES.length;
function beginRound(demo) {      // everyone, once the players exist
  clock = phaseT = dropT = lastCount = 0; winner = null; ready = false; clearInput(); $('loot').hidden = true;
  const p = me(); if (p) { yaw = p.face; pitch = -.2; p.sel = Math.min(mySel, p.items.length - 1); }
  $('skip').hidden = true; if (demo) return;
  phase = 'count'; $('feed').textContent = ''; chips(); buildBar();
}

// ---------- menu and flow ----------
function toMenu() {
  leaveNet(); phase = 'menu'; panel = false; shout(''); newRound(); unlock();
  $('menu').hidden = false; $('over').hidden = $('hud').hidden = $('touch').hidden = $('pause').hidden = $('loot').hidden = true;
  document.body.classList.remove('touching'); showProgress();
}
async function play() {
  if (phase !== 'menu') return;
  if (opts.mode === 'code' && opts.code.length !== CODE_LONG) { $('status').textContent = `Type the ${CODE_LONG}-character code a friend gave you, or press New code to start a game.`; $('code').focus(); return; }
  wakeAudio(); lock(); phase = 'join'; panel = false; roundNo = 0;
  $('menu').hidden = $('over').hidden = true; $('hud').hidden = $('pause').hidden = false; $('touch').hidden = !coarse; document.body.classList.toggle('touching', coarse);
  document.activeElement?.blur?.();
  await enter();
}
async function enter() {         // go to the platform we are on, with other people if there are any
  if (opts.mode !== 'npc' && canMove()) climb(Math.min(my.platform + 1, THEMES.length - 1));      // left before the group could move up
  leaveNet(); phase = 'join'; clearRound(); setTheme(my.platform); buildPlatform(opts.size); $('chips').textContent = $('bar').textContent = ''; $('vitals').hidden = true;
  if (opts.mode !== 'npc') {
    const byCode = opts.mode === 'code'; shout('Joining');
    const got = await connect(byCode ? 'c-' + opts.code.toLowerCase() : 'p' + (my.platform + 1), byCode && opts.made !== opts.code);
    if (phase !== 'join') return;
    if (byCode && got !== true) {
      toMenu(); $('status').textContent = got === 'none' ? `No game found with code ${opts.code}. Check the code, or press New code to start your own game.` : got === 'full' ? `The game with code ${opts.code} is full.` : 'Could not connect. Check your internet connection and try again.'; return;
    }
    if (!got) feed('Online play is not available here. You are playing with NPCs');
  }
  if (host()) { shout(''); newRound(); }
}
function shout(text) { const e = $('shout'); if (e.textContent === text) return; e.textContent = text; e.classList.remove('pop'); void e.offsetWidth; if (text) e.classList.add('pop'); }
function feed(text) { $('feed').textContent = text; feedT = 3.5; }
const nameOf = uid => { const p = players.find(p => p.uid === uid); return !p ? 'Someone' : p.me ? 'You' : p.name; };
function tell(how, who, by = '') { lastFeed = [lastFeed[0] + 1, how, who, by]; showFeed(); }
function showFeed() {
  const [, how, who, by] = lastFeed, w = nameOf(who), b = by && nameOf(by), you = w === 'You';
  feed(how === 'gone' ? `${w} left the game` : how === 'cut' ? `${by ? b : 'Poison'} defeated ${you ? 'you' : w}` : by ? `${b} knocked ${you ? 'you' : w} into the void` : `${w} fell off`);
}
function chips() {
  $('chips').innerHTML = players.map(p => `<div class="chip${p.alive ? '' : ' out'}${p.npc ? '' : ' real'}" style="--c:${p.look.shirt}"><i></i><span>${p.me ? 'You' : p.name}</span></div>`).join('');
  goal();
}
function goal() {
  $('goal').textContent = `${net && opts.mode === 'code' ? 'Code ' + opts.code + '. ' : ''}${theme.name}. Bag ${my.items.length} of ${RULES.bag}, trades ${my.trades} of ${RULES.trades}`;
}
function out(p, how) {           // host decides, guests hear it
  p.alive = false; p.mesh.visible = false; p.tag.hidden = true;
  if (how === 'cut') burst(p.x, p.y + 1, p.z, 16, p.look.shirt, 5);
  if (phase !== 'play') return;
  if (host()) {
    const by = p.hitBy && clock - p.hitAt < 5 ? p.hitBy : null;
    tell(how === 'fall' ? 'void' : how, p.uid, by ? by.uid : '');
  }
  chips(); if (p.me) { p.pull = -1; unlock(); if (!net && alive().length > 1) $('skip').hidden = false; }
}
function endRound() {
  winner = players.find(p => p.alive) || null;
  for (const p of players) if (p.npc) {          // NPCs collect too
    if (p === winner) p.st[pick(STATS).id]++;
    if (p.bag.length < RULES.bag && rand() < .7) p.bag.push(newItem(p.bag, here()));
  }
  showRoundEnd();
}
function showRoundEnd() {
  phase = 'roundEnd'; phaseT = 0; $('skip').hidden = true; if (winner) sfx.win();
  shout(!winner ? 'Draw' : winner.me ? 'You win!' : winner.name + ' wins!');
}
function setPanel(on) {
  if (on && (panel || !['count', 'play', 'roundEnd', 'loot'].includes(phase))) return;
  if (on === panel) return;
  panel = on; $('over').hidden = !on; clearInput();
  if (on) { unlock(); $('overTitle').textContent = net ? 'Menu' : 'Paused'; $('overStats').innerHTML = statLines(); $('share').hidden = !together(); $('shareCode').textContent = opts.code; $('copy').textContent = copyLabel; }
  else { document.activeElement?.blur?.(); if (phase !== 'loot' && me()?.alive) lock(); }
}
const statLines = () => STATS.map(s => `<li><span>${s.name}</span>level ${my.st[s.id]}</li>`).join('') + `<li><span>Rounds won</span>${my.wins} of ${my.rounds}</li>`;

// ---------- after a round: stat pick, new items, trades ----------
let loot = null, mySel = 0;
function openLoot() {
  phase = 'loot'; phaseT = 0; shout(''); unlock(); $('feed').textContent = '';
  if (panel) setPanel(false);
  const p = me(); if (!p) { ready = true; return; }
  const won = winner === p, full = my.items.length >= RULES.bag, queue = [];
  my.rounds++; if (won) my.wins++;
  for (let i = won ? (full ? RULES.winnerFull : RULES.winnerItems) : (full ? RULES.otherFull : RULES.otherItems); i > 0; i--) queue.push(newItem([...my.items, ...queue], here()));
  loot = {won, stat: won, got: [], queue, note: ''}; saveMy(); $('loot').hidden = false; deal();
}
function deal() {                // put items in the bag until it is full
  while (loot.queue.length && my.items.length < RULES.bag) { const id = loot.queue.shift(); my.items.push(id); loot.got.push(id); }
  saveMy(); drawLoot();
}
const together = () => net && opts.mode === 'code';      // friends on a code stay in one game
const here = () => net?.th ?? my.platform;               // the platform being played: online it belongs to the whole group
const climb = n => { my.platform = Math.max(my.platform, n); my.trades = 0; my.best = Math.max(my.best, my.platform); saveMy(); };
function moveUp() {              // host only: one player has earned the next platform, so the whole group goes
  if (here() >= THEMES.length - 1 || !(canMove() || players.some(p => p.remote && guests().some(g => g.peer === p.uid && g.presence.up === roundNo)))) return false;
  net.th = here() + 1; climb(net.th); return true;
}
const movedText = () => `The group moves up to platform ${net.th + 1}, ${THEMES[net.th].name}`;
const canMove = () => my.items.length >= RULES.bag && my.trades >= RULES.trades;
const itemCard = id => `<div class="item"><u data-i="${id}"></u><p><b>${ITEMS[id].name}</b>${ITEMS[id].text}</p></div>`;
function drawLoot() {
  goal();
  const L = loot, el = $('loot'), title = L.won ? 'You won the round' : winner ? winner.name + ' won the round' : 'Nobody won the round';
  let h = `<h2>${title}</h2>`;
  if (L.stat) h += `<p>Pick one stat to upgrade.</p><div class="picks">${STATS.map(s => `<button class="plain" data-stat="${s.id}"><b>${s.name}</b><span>Level ${my.st[s.id]} to ${my.st[s.id] + 1}</span><small>${s.text}</small></button>`).join('')}</div>`;
  else {
    if (L.got.length) h += `<p>New in your bag</p>${L.got.map(itemCard).join('')}`;
    if (L.queue.length) h += `<p>Your bag is full. To take this item, drag another one out of your bag, or click it.</p>${itemCard(L.queue[0])}<div class="bag">${my.items.map((id, i) => `<button class="plain" data-trade="${i}" aria-label="Trade away ${ITEMS[id].name}"><u data-i="${id}"></u><small>${ITEMS[id].name}</small></button>`).join('')}</div><div class="void">Drop it here to get rid of it</div><button class="plain" data-keep="1">Keep my bag, no trade</button>`;
    else {
      const next = canMove(), n = here() + 1, last = n === THEMES.length;
      h += next ? `<p class="up">${last ? 'You cleared the last platform. Keep fighting for as long as you like.' : `Full bag and ${RULES.trades} trades. ${net && players.some(p => !p.npc && !p.me) ? 'Everyone in this game moves' : 'You move'} on to platform ${n + 1}, ${THEMES[n].name}, where the ${THEMES[n].npc} are tougher.`}</p>` : '';
      h += ready ? '<p>Waiting for the other players</p>' : `<button class="go" data-next="1">${next && !last ? 'Next platform' : 'Next round'}</button>`;
    }
    h += `<div class="meters"><p>Bag ${my.items.length} of ${RULES.bag}</p><div><i style="width:${my.items.length / RULES.bag * 100}%"></i></div><p>Trades ${Math.min(my.trades, RULES.trades)} of ${RULES.trades}</p><div><i style="width:${Math.min(1, my.trades / RULES.trades) * 100}%"></i></div></div>`;
  }
  el.innerHTML = h; el.querySelectorAll('u[data-i]').forEach(u => u.append(icon(u.dataset.i)));
}
$('loot').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || phase !== 'loot') return; const d = b.dataset;
  if (d.stat && loot.stat) { my.st[d.stat]++; loot.stat = false; sfx.win(); deal(); }
  else if (d.trade && loot.queue.length) trade(+d.trade);
  else if (d.keep) { loot.queue.shift(); deal(); }
  else if (d.next) lootDone();
});
{ // drag an item out of the bag to trade it away; letting go over the bag cancels
  const el = $('loot'); let d = null, dragged = 0;
  const over = e => { const b = el.querySelector('.bag')?.getBoundingClientRect(); return !!b && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom); };
  const stop = () => { if (!d) return; d.ghost?.remove(); d.b.classList.remove('lifted'); el.querySelector('.void')?.classList.remove('hot'); d = null; };
  el.addEventListener('pointerdown', e => { const b = e.target.closest('[data-trade]'); if (b && e.button === 0 && !d) d = {b, id: e.pointerId, i: +b.dataset.trade, x: e.clientX, y: e.clientY}; });
  addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return;
    if (!d.ghost) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return; d.ghost = document.createElement('div'); d.ghost.className = 'ghost'; d.ghost.append(icon(my.items[d.i])); document.body.append(d.ghost); d.b.classList.add('lifted'); }
    d.ghost.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-50%)`; el.querySelector('.void')?.classList.toggle('hot', over(e));
  });
  addEventListener('pointerup', e => {
    if (!d || e.pointerId !== d.id) return; const go = d.ghost && over(e), i = d.i; if (d.ghost) dragged = e.timeStamp; stop();
    if (go && phase === 'loot' && loot?.queue.length) trade(i);
  });
  addEventListener('pointercancel', stop);
  el.addEventListener('click', e => { if (dragged && e.timeStamp - dragged < 80) { e.stopPropagation(); e.preventDefault(); } dragged = 0; }, true);   // the click that ends a drag is not a pick
}
function trade(i) { const id = loot.queue.shift(); my.items[i] = id; loot.got.push(id); my.trades++; sfx.build(); deal(); }
function lootDone() {
  if (!net && canMove() && my.platform < THEMES.length - 1) { climb(my.platform + 1); $('loot').hidden = true; lock(); enter(); return; }
  ready = true; saveMy(); lock(); if (net) drawLoot(); else newRound();
}
function finishLoot() {          // the next round is starting: settle what was left open
  if (loot && phase === 'loot' && !ready) { if (loot.stat) { my.st[pick(STATS).id]++; loot.stat = false; } while (loot.queue.length && my.items.length < RULES.bag) my.items.push(loot.queue.shift()); saveMy(); }
  loot = null;
}

// ---------- hits ----------
const aimDir = p => { const c = Math.cos(p.pitch); return [Math.sin(p.face) * c, Math.sin(p.pitch), Math.cos(p.face) * c]; };
function shove(p, vx, vy, vz) {  // the push itself, on whichever machine moves this player
  p.vx = vx; p.vy = vy; p.vz = vz; p.ground = false; p.stun = STUN; p.pull = -1;
}
function hurt(from, p, dmg, dx, dz, force, lift) {      // host only
  if (p.red > 0 || !p.alive || p.fallen) return;
  const f = Math.min(KNOCK_MAX, RULES.push * (force + Math.min(6, p.hits * .35)) * (from ? powerOf(from.st) : 1) * resistOf(p.st) * (p.mask & 16 ? .3 : 1)), l = Math.hypot(dx, dz) || 1;
  p.hits++; p.red = .26; if (from && from !== p) { p.hitBy = from; p.hitAt = clock; }
  p.kn++; p.kv = [dx / l * f, lift, dz / l * f]; if (!p.remote) shove(p, ...p.kv);
  struckLook(p, from?.me); harm(p, dmg);
}
function struckLook(p, mine) { burst(p.x, p.y + 1.1, p.z, 8, '#ffffff', 4); sfx.hit(); if (!calm && !silent && (p.me || mine)) shake = p.me ? .3 : .12; }
function harm(p, dmg) { p.hp -= dmg; if (p.hp <= 0 && p.alive && !p.fallen && phase !== 'roundEnd') { p.hp = 0; out(p, 'cut'); } }
const touch = (p, id) => { const [b, t] = FX[id]; p.fx[id] = t; p.mask |= b; };
function swordHit(p, it) {
  const fx = Math.sin(p.face), fz = Math.cos(p.face);
  for (const o of players) if (o !== p && o.alive && !o.fallen) {
    const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz) || .01;
    if (d > it.reach + (p.remote || o.remote ? .4 : 0) || Math.abs(o.y - p.y) > 1.7 || (dx * fx + dz * fz) / d < .55) continue;
    hurt(p, o, it.dmg, dx / d + fx * .7, dz / d + fz * .7, it.kb + ((p.vx * fx + p.vz * fz) > SPEED * .7 ? 1.4 : 0), 4.4);
  }
}
function perform(p, id, k, d) {  // host: carry out an item use
  const it = ITEMS[id]; if (!p.alive || p.fallen) return;
  if (it.type === 'melee') return swordHit(p, it);
  if (it.type === 'bow' || it.type === 'throw') {
    const s = it.type === 'bow' ? ARROW_SPEED * (.4 + .6 * k) : it.speed;
    if (shots.length < 24) addShot({id: ++shotNo, kind: id, by: p, k, x: p.x + d[0] * .4, y: p.y + EYE - .1, z: p.z + d[2] * .4, vx: d[0] * s, vy: d[1] * s, vz: d[2] * s});
    return;
  }
  if (it.type === 'drink') { sfx.drink(); burst(p.x, p.y + 1.4, p.z, 8, it.art[11][7], 2); if (id === 'heal') p.hp = Math.min(p.max, p.hp + RULES.healPotion); else touch(p, it.fx); return; }
  if (id === 'mender') { sfx.build(); for (const c of near(p.x, p.z, 2.6)) if (c.state) { setCol(c, 0); if (!crumble.includes(c)) crumble.push(c); } }
  if (id === 'anchor') { sfx.build(); for (const c of near(p.x, p.z, 1.6)) if (c.state < 2) lockCol(c, 20); }
  if (id === 'pick') { const c = colAt(p.x + Math.sin(p.face) * 1.3, p.z + Math.cos(p.face) * 1.3); if (c && c.state < 2 && c.lock <= 0) { setCol(c, 1, .1); sfx.stick(); } }
}
function addShot(a) {
  a.mesh = new THREE.Mesh(a.kind === 'bow' ? arrowGeo : itemGeo(a.kind), voxMat); if (a.kind !== 'bow') a.mesh.scale.setScalar(.55);
  a.life = 4; a.stuck = 0; scene.add(a.mesh); shots.push(a); (a.kind === 'bow' ? sfx.shoot : sfx.swing)();
}
function land(a) {               // a thrown item arrives
  const it = ITEMS[a.kind]; a.life = 0; if (!it.splash) { burst(a.x, a.y, a.z, 5, '#ffffff', 2); return; }
  burst(a.x, a.y + .2, a.z, 26, it.art[11][7] || '#ffb545', it.splash * 2.4); (it.fx ? sfx.splash : sfx.boom)();
  if (!host()) return;
  for (const o of players) if (o !== a.by && o.alive && !o.fallen) {
    const dx = o.x - a.x, dz = o.z - a.z, d = Math.hypot(dx, dz); if (d > it.splash || Math.abs(o.y - a.y) > 2.5) continue;
    if (it.fx) { touch(o, it.fx); o.hitBy = a.by; o.hitAt = clock; } else hurt(a.by, o, it.dmg, dx || rand(-1, 1), dz || rand(-1, 1), it.kb * (1 - d / it.splash * .4), 5.5);
  }
  if (it.dig) for (const c of near(a.x, a.z, it.dig)) if (c.state < 2 && c.lock <= 0) setCol(c, 1, .35);
}
function flyShots(dt) {
  for (const a of shots) {
    a.life -= dt; if (a.stuck) { if (!holds(a.x, a.z)) a.life = 0; continue; }
    a.vy -= DROP * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
    if (solidPoint(a.x, a.y, a.z)) { if (a.kind === 'bow') { a.stuck = 1; a.life = 2.5; sfx.stick(); } else { a.y += .15; land(a); } continue; }
    for (const o of players) if (o !== a.by && o.alive && !o.fallen && Math.abs(o.x - a.x) < .42 && Math.abs(o.z - a.z) < .42 && a.y > o.y - .05 && a.y < o.y + 1.9) {
      const it = ITEMS[a.kind];
      if (it.splash) land(a); else { a.life = 0; if (host()) hurt(a.by, o, a.kind === 'bow' ? Math.round(1 + it.dmg * a.k) - 1 : it.dmg, a.vx, a.vz, a.kind === 'bow' ? it.kb * (.45 + .55 * a.k) : it.kb, 3.6); }
      break;
    }
  }
  shots = shots.filter(a => a.life > 0 && a.y > -40 || (scene.remove(a.mesh), false));
}

// ---------- using the item in your hand (runs where the player is controlled) ----------
function cross(speed, p) {       // aim at whatever is under the crosshair
  const q = camera.position, c = Math.cos(pitch), vx = Math.sin(yaw) * c, vy = Math.sin(pitch), vz = Math.cos(yaw) * c;
  let far = 24;
  for (let t = 4; t < 34; t += .25) {
    const x = q.x + vx * t, y = q.y + vy * t, z = q.z + vz * t;
    if (solidPoint(x, y, z) || players.some(o => o !== p && o.alive && Math.abs(o.x - x) < .5 && Math.abs(o.z - z) < .5 && y > o.y - .1 && y < o.y + 2)) { far = t; break; }
  }
  let dx = q.x + vx * far - p.x, dy = q.y + vy * far - p.y - EYE + .1, dz = q.z + vz * far - p.z;
  const l = Math.hypot(dx, dy, dz) || 1; dy += .5 * DROP * (Math.min(l, 22) / speed) ** 2; const m = Math.hypot(dx, dy, dz) || 1;
  return [dx / m, dy / m, dz / m];
}
function act(p, id, k = 1) {
  const it = ITEMS[id], s = it.type === 'bow' ? ARROW_SPEED * (.4 + .6 * k) : it.speed, d = p.me && s && !silent ? cross(s, p) : aimDir(p);
  if (host()) perform(p, id, k, d); else { net.acts.push([++net.actNo, it.ch, +k.toFixed(2), ...d.map(v => +v.toFixed(3))]); if (net.acts.length > 6) net.acts.shift(); }
}
function useItems(p, dt) {
  const slot = p.items[p.sel], it = ITEMS[slot.id];
  if (p.swing > 0) { p.swing -= dt; if (!p.struck && p.swing < .16) { p.struck = true; if (it.type === 'melee') act(p, slot.id); } }
  if (it.type !== 'bow') p.pull = -1;
  if (it.type === 'melee') { if (p.using && p.cool <= 0) { p.swing = .25; p.struck = false; p.cool = it.cool; sfx.swing(); } }
  else if (it.type === 'bow') {
    if (p.using) { if (p.pull < 0 && p.cool <= 0 && slot.left > 0) p.pull = 0; if (p.pull >= 0) p.pull += dt; }
    else if (p.pull >= 0) { const k = clamp(p.pull / DRAW_TIME, 0, 1); p.pull = -1; if (k >= .25) { slot.left--; p.cool = .25; act(p, 'bow', k); } }
  } else if (p.using && !p.pressed && p.cool <= 0 && slot.left > 0) { slot.left--; p.cool = it.cool || .5; p.swing = .25; p.struck = true; act(p, slot.id); }
  p.pressed = p.using;
}

// ---------- NPCs ----------
const NEXT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function choose(p, d) {          // which item to hold for the next moment
  const n = themeNo, find = f => { const i = p.items.findIndex(s => s.left > 0 && f(ITEMS[s.id])); return i; }, luck = Math.min(1.35, .35 + n * .2);
  let i = -1;
  if (p.hp < p.max * .5) i = find(t => t.bot === 'hurt');
  if (i < 0 && rand() < .22 * luck && (clock > RULES.crumbleStart || NEXT.filter(([a, b]) => holds(p.x + a, p.z + b)).length < 3)) i = find(t => t.bot === 'ground');
  if (i < 0 && d > 3.4 && d < 10 && rand() < .2 * luck) i = find(t => t.bot === 'foe');
  if (i < 0 && d < 9 && rand() < .1 * luck) i = find(t => t.bot === 'any');
  if (i < 0 && d < 2.2 && rand() < .2 * luck) i = find(t => t.bot === 'dig');
  if (i >= 0) { p.once = .8; return i; }
  if (d > 4.2 && p.archer) { i = rand() < .3 ? find(t => t.id === 'snow') : -1; if (i < 0) i = find(t => t.type === 'bow'); if (i >= 0) return i; }
  let best = -1; p.items.forEach((s, j) => { const t = ITEMS[s.id]; if (t.type !== 'melee') return; const v = (t.kb + t.dmg * .8) / (t.cool + .5) + t.reach; if (v > best) { best = v; i = j; } });
  return Math.max(0, i);
}
function notices(p, c) {         // NPCs miss a falling square for a while, so they can stand on it too long or walk into the gap
  if (!c.state) return true;
  const h = Math.sin(c.x * 12.9 + c.z * 78.2 + p.luck * 37.7) * 43758.5; return clock - c.at > (h - Math.floor(h)) * (RULES.notice[0] + (RULES.notice[1] - RULES.notice[0]) * themeNo / (THEMES.length - 1));
}
function thinkBot(p, dt) {
  const safe = (x, z) => { const c = colAt(x, z); return !!c && (c.state === 0 || !notices(p, c)); }, holds = (x, z) => { const c = colAt(x, z); return !!c && (c.state < 2 || !notices(p, c)); };
  const L = theme.ai; p.think -= dt; p.once -= dt; p.using = false;
  if (p.think <= 0) {
    p.think = L.react * rand(.7, 1.3);
    let best = 1e9; p.foe = null;
    for (const o of players) if (o !== p && o.alive && !o.fallen) { const s = Math.hypot(o.x - p.x, o.z - p.z) + rand(4); if (s < best) { best = s; p.foe = o; } }
    p.missA = rand(-1, 1) * L.miss; p.missB = rand(-1, 1) * L.miss * .5; if (rand() < .15) p.side *= -1;
    p.mood -= p.think; if (p.mood <= 0) { p.mood = rand(1.5, 3.5); p.archer = rand() < L.shoot; }
    if (!(p.once > 0) && p.swing <= 0) { const s = choose(p, p.foe ? Math.hypot(p.foe.x - p.x, p.foe.z - p.z) : 9); if (s !== p.sel) { p.sel = s; p.pull = -1; p.pressed = true; } }
  }
  const f = p.foe && p.foe.alive && !p.foe.fallen ? p.foe : null, it = itemOf(p), icy = .12 / theme.grip;
  let gx = 0, gz = 0, pace = L.speed;
  const danger = !safe(p.x, p.z);
  if (f) {
    const dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz) || .01, melee = it.type === 'melee', aimed = it.type === 'bow' || it.type === 'throw';
    const speed = it.type === 'bow' ? ARROW_SPEED : it.speed || 20, t = d / speed, lead = aimed ? .8 : 0, tx = f.x + f.vx * t * lead, tz = f.z + f.vz * t * lead;
    let turn = Math.atan2(tx - p.x, tz - p.z) + (aimed ? p.missA : 0) - p.face; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    p.face += clamp(turn, -9 * dt, 9 * dt);
    if (aimed) {
      p.pitch = Math.atan2(f.y - p.y - (it.splash ? 1 : .4) + .5 * DROP * t * t, d) + p.missB;
      p.using = it.type === 'bow' ? !(p.pull > DRAW_TIME * L.draw && Math.abs(turn) < .08) : Math.abs(turn) < .1 && p.cool <= 0 && !p.pressed;
      pace *= .45; gx = -p.x * .5 + p.side * .4; gz = d < 7 ? -dz : dz * .2;
    } else {
      p.pitch = 0;
      // get on the inside, so the foe is between the weapon and the edge
      gx = dx - Math.sign(f.x || p.side) * (d < 3 ? .9 : 0); gz = dz;
      if (d < 1.5) { gx = -Math.sign(f.x || p.side) * .5 - p.x * .3; gz = -dz * .4; }
      if (p.cool > .15 && d < 2.8 && L.react < .35) { gx = -p.x; gz = -dz; }
      if (melee) { if (p.cool <= 0 && d < it.reach - .15 && Math.abs(turn) < .5 && rand() < L.hit * dt) p.using = true; }
      else p.using = !p.pressed && (it.id !== 'pick' || (d < 2.2 && Math.abs(turn) < .3));
    }
  }
  if (danger || Math.abs(p.x + p.vx * icy) > WIDE - .3 && !(it.type === 'melee' && p.using)) {
    let best = 1e9, home = null;
    for (const c of colList) if (c.state === 0 && c.top < 2) { const s = Math.hypot(c.x - p.x, c.z - p.z) + Math.abs(c.x) * .4 + c.top * .5; if (s < best) { best = s; home = c; } }
    if (home) { gx = home.x - p.x - p.vx * icy; gz = home.z - p.z - p.vz * icy; if (danger) pace = 1; }
  }
  // steer: try headings either side of the wanted one until the ground ahead is good
  const l = Math.hypot(gx, gz); if (l < .12) return;
  const want = Math.atan2(gx, gz), ok = danger ? holds : safe; let go = null, hop = null;
  for (let i = 0; i < 13; i++) {
    const a = want + (i % 2 ? 1 : -1) * p.side * Math.ceil(i / 2) * .26, sx = Math.sin(a), sz = Math.cos(a);
    if (ok(p.x + sx * .55, p.z + sz * .55) && (ok(p.x + sx, p.z + sz) || l < .9)) { go = a; break; }
    if (hop === null && p.ground && i < 7 && holds(p.x + sx * 1.9, p.z + sz * 1.9) && holds(p.x + sx * 2.3, p.z + sz * 2.3)) hop = a;
  }
  if (!p.ground && holds(p.x + Math.sin(want) * .8, p.z + Math.cos(want) * .8)) go = want;
  if (hop !== null && (go === null ? danger : Math.abs(go - want) > 1)) { go = hop; p.wantJump = .1; pace = 1; }
  if (go === null) { if (!p.ground) go = want; else return; }
  if (p.blocked && p.ground) p.wantJump = .1;
  p.mx = Math.sin(go) * pace; p.mz = Math.cos(go) * pace;
}

// ---------- you ----------
const keysDown = new Set(), stickDir = {x: 0, z: 0}, held = {left: false, right: false};
function clearInput() { keysDown.clear(); stickDir.x = stickDir.z = 0; held.left = held.right = false; }
function setItem(i) { const p = me(); if (!p?.items) return; i = (i + p.items.length) % p.items.length; if (i === p.sel) return; p.sel = mySel = i; p.pull = -1; p.swing = 0; p.pressed = true; const t = itemOf(p); $('hold').textContent = t.name; holdT = 2; }
let holdT = 0;
function readMe(p) {
  const k = c => keysDown.has(c) ? 1 : 0;
  let r = k('KeyD') - k('KeyA') + stickDir.x, f = k('KeyW') - k('KeyS') - stickDir.z;
  const l = Math.hypot(r, f); if (l > 1) { r /= l; f /= l; }
  if (p.pull > 0) { r *= .5; f *= .5; }
  const s = Math.sin(yaw), c = Math.cos(yaw);
  p.mx = s * f - c * r; p.mz = c * f + s * r; p.face = yaw; p.pitch = pitch;
  if (k('Space') || (coarse && p.blocked && l > .5)) p.wantJump = .05;
  p.using = held.left || held.right || !!k('KeyJ');
}

// ---------- simulation ----------
function movePlayer(p, dt) {
  p.stun -= dt; p.wantJump -= dt; p.air = p.ground ? 0 : p.air + dt;
  if (p.stun <= 0) {
    const v = SPEED * (p.mask & 2 ? .5 : 1) * (p.mask & 4 ? 1.4 : 1), grip = p.ground ? 42 * theme.grip : 13, ax = p.mx * v - p.vx, az = p.mz * v - p.vz, l = Math.hypot(ax, az), s = Math.min(1, grip * dt / (l || 1));
    p.vx += ax * s; p.vz += az * s;
  }
  if (p.wantJump > 0 && p.air < .1 && p.vy <= 0 && p.stun <= 0 && !p.fallen) { p.vy = JUMP * (p.mask & 8 ? 1.4 : 1); p.ground = false; p.air = 1; p.wantJump = 0; sfx.jump(); }
  p.vy = Math.max(-40, p.vy - GRAVITY * dt);
  const bx = slide(p, 'x', p.vx * dt), bz = slide(p, 'z', p.vz * dt);
  if (bx) p.vx = 0; if (bz) p.vz = 0; p.blocked = bx || bz;
  const down = p.vy <= 0; p.ground = false;
  if (slide(p, 'y', p.vy * dt)) { p.vy = 0; if (down) p.ground = true; }
}
function follow(p, dt) {         // a player moved by another machine
  const t = p.to; if (!t) return; const k = Math.min(1, dt * 16);
  if (Math.hypot(t.x - p.x, t.z - p.z) > 6) { p.x = t.x; p.z = t.z; p.y = t.y; }
  p.x += (t.x - p.x) * k; p.y += (t.y - p.y) * k; p.z += (t.z - p.z) * k; p.vx = t.vx; p.vz = t.vz; p.pitch = t.pitch;
  let a = t.face - p.face; a = Math.atan2(Math.sin(a), Math.cos(a)); p.face += a * k;
}
function stepColumns(dt) {
  for (const c of colList) {
    if (c.lock > 0 && (c.lock -= dt) <= 0) lockCol(c, 0);
    if (!c.state) continue;
    if (c.state === 1) { c.time -= dt; if (c.time <= 0 && host()) setCol(c, 2); else place(c, Math.sin(c.time * 50) * .03); }
    else if (c.dy > -40) { c.v += GRAVITY * .7 * dt; c.dy -= c.v * dt; place(c, 0); }
  }
}
function step(dt) {
  phaseT += dt; const live = phase === 'play' || phase === 'menu', H = host();
  if (phase === 'count') {
    const n = Math.floor(phaseT / .7);
    if (n !== lastCount - 1) { lastCount = n + 1; if (n < 3) { shout(String(3 - n)); sfx.tick(); } }
    const p = me(); if (p) p.face = yaw;
    if (n >= 3) { phase = 'play'; phaseT = 0; shout('Fight!'); sfx.go(); }
  }
  if (phase === 'play' && phaseT > .8 && phaseT < 1.2) shout('');
  if (live) {
    const was = clock; clock += dt;
    if (phase === 'play' && was < RULES.crumbleStart && clock >= RULES.crumbleStart) feed('The platform is falling apart');
    if (H && clock > RULES.crumbleStart && crumble.length && (dropT -= dt) <= 0) {
      dropT += RULES.crumbleLength * clamp(LONG / 16, .8, 1.5) / crumbleTotal; const c = crumble.shift();
      if (c.lock > 0) crumble.push(c); else if (c.state === 0) setCol(c, 1);
    }
  }
  stepColumns(dt);
  for (const p of players) if (p.alive) {
    p.mx = p.mz = 0; p.cool -= dt; p.red -= dt; p.using = false;
    const mine = p.me || (p.npc && H);
    if (H) for (const id in p.fx) {
      if ((p.fx[id] -= dt) <= 0) { delete p.fx[id]; p.mask &= ~FX[id][0]; }
      else if (id === 'poison' && (p.poisonT += dt) >= 1) { p.poisonT = 0; if (live) harm(p, 1); burst(p.x, p.y + 1, p.z, 3, '#6fcf3a', 2); }
    }
    if (!p.alive) continue;
    if (!mine) { follow(p, dt); if (p.swing > 0) p.swing -= dt; if (p.pull >= 0) p.pull += dt; }
    else {
      if (live && !p.fallen) p.me ? !panel && readMe(p) : thinkBot(p, dt);
      if (live) useItems(p, dt); else p.pull = -1;
      movePlayer(p, dt);
    }
    if (p.y < -1.4 && !p.fallen && mine) { p.fallen = true; p.pull = -1; if (live) sfx.fall(); }
    if (p.y < -15 && H) out(p, 'fall');
  }
  for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) {
    const a = players[i], b = players[j]; if (!a.alive || !b.alive || a.fallen || b.fallen || Math.abs(a.y - b.y) > 1.7) continue;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || .01;
    if (d < .7) { const o = (.7 - d) / 2 / d; if (!a.to) { slide(a, 'x', -dx * o); slide(a, 'z', -dz * o); } if (!b.to) { slide(b, 'x', dx * o); slide(b, 'z', dz * o); } }
  }
  flyShots(dt);
  if (phase === 'roundEnd' && winner && !winner.to && winner.ground) { winner.vy = 6; winner.ground = false; }
  if (!H) return;
  const left = alive().length;
  if (phase === 'play' && left <= 1) endRound();
  if (phase === 'menu' && (left <= 1 || clock > 45)) newRound();
  if (phase === 'roundEnd' && phaseT > 2.4) openLoot();
  if (phase === 'loot' && net && ((ready && guestsReady()) || phaseT > 45)) {
    finishLoot(); const up = moveUp();
    if (up && opts.mode === 'online' && !guests().length) { $('loot').hidden = true; enter(); }      // nobody to bring along: look for people on the next platform
    else { newRound(); if (up) feed(movedText()); }
  }
}

// ---------- online: the first person in is the host, everyone else sends their own moves ----------
// Everything travels as presence, which any viewer may set. Host presence: h + s (snapshot). Guest presence: u (movement), q (item uses).
let roomApi;
const guests = () => net ? net.room.peers().filter(q => q.peer !== net.id && q.kind === 'viewer' && q.presence.k === 1 && !q.presence.h) : [];
const guestsReady = () => players.filter(p => p.remote).every(p => { const g = guests().find(q => q.peer === p.uid); return !g || g.presence.rdy >= roundNo; });
const wait = ms => new Promise(r => setTimeout(r, ms));
async function connect(name, mustExist) {      // true: in, false: no online play here, 'none' or 'full': that code did not work
  try {
    roomApi ??= await Promise.race([window.claude?.use ? window.claude.use('room') : directRoom, wait(6000)]) || null;
    if (!roomApi) { roomApi = undefined; return false; }
    const ends = opts.mode === 'code' ? [''] : ['', '-b', '-c', '-d']; let turn = 0, moved = false;
    for (const end of ends) {
      const room = await roomApi.join(name + end, mustExist);
      room.presence({k: 1, nm: cleanName(opts.name), st: STATS.map(s => my.st[s.id]), h: null, s: null, rdy: -1});
      for (let i = 0; i < 20 && !room.peers().some(q => q.sameTab); i++) await wait(100);
      await wait(1300);                       // others take a moment to show up
      const self = room.peers().find(q => q.sameTab), others = room.peers().filter(q => !q.sameTab && q.presence.k === 1);
      if (!self || phase !== 'join') { room.leave(); return !self ? false : true; }
      if (others.length >= 10) { room.leave(); if (opts.mode === 'code') return 'full'; continue; }
      if (mustExist && !others.length) { room.leave(); return 'none'; }
      const boss = others.find(q => q.presence.h), th = boss?.presence.s?.th;
      if (opts.mode !== 'code' && turn++ < 4 && THEMES[th] && th !== my.platform) { room.leave(); if (!moved) { moved = true; ends.push(end); } continue; }      // that group has moved up: only join it if there is no other
      const first = others.every(q => self.peer < q.peer);
      net = {room, id: self.peer, host: room.boss ?? (!boss && first), acts: [], actNo: 0, sendT: 0, lostT: 0, seen: 0};
      if (net.host) { net.th = my.platform; room.presence({h: 1}); }
      net.off = room.onPeers(() => readPeers(), () => dropped());
      return true;
    }
  } catch (e) { if (e.why) return e.why; console.warn('online play unavailable', e); }
  return false;
}
function leaveNet() { if (!net) return; const n = net; net = null; n.off?.(); n.room.leave().catch(() => {}); }
function dropped() { if (!net) return; const h = net.host; net = null; feed('Connection lost. You are playing with NPCs'); if (!h && phase !== 'menu') newRound(); }
function takeOver() { net.host = true; net.th = here(); net.room.presence({h: 1, u: null, q: null}); if (phase === 'loot' && !$('loot').hidden) { players.forEach(p => { if (!p.me) p.remote = !p.npc; }); return; } newRound(); }
function readPeers() {
  if (!net) return;
  const peers = net.room.peers(), boss = peers.filter(q => q.peer !== net.id && q.presence.h).sort((a, b) => a.peer < b.peer ? -1 : 1)[0];
  if (net.host) {
    if (boss && boss.peer < net.id) { net.host = false; net.th = undefined; net.room.presence({h: null, s: null}); roundNo = -1; return; }   // two hosts met: the lower id stays
    for (const p of players) if (p.remote) {
      const g = peers.find(q => q.peer === p.uid);
      if (!g) { if (p.alive) { if (phase === 'play') { p.hitBy = null; out(p, 'gone'); } else { p.alive = false; p.mesh.visible = false; } } continue; }
      const u = g.presence.u; if (!Array.isArray(u) || u[9] !== roundNo || !p.alive || u.some(v => typeof v !== 'number' && typeof v !== 'string')) continue;
      p.to = {x: clamp(+u[0], -60, 60), y: clamp(+u[1], -40, 30), z: clamp(+u[2], -60, 60), face: +u[3], pitch: +u[4], vx: +u[5], vz: +u[6]};
      p.item = BY_CH[u[7]] || 'sword'; looks(p, u[8] | 0);
      for (const a of Array.isArray(g.presence.q) ? g.presence.q : []) if (a[0] > p.acts && BY_CH[a[1]]) { p.acts = a[0]; p.face = p.to.face; if (phase === 'play') perform(p, BY_CH[a[1]], clamp(+a[2] || 0, 0, 1), [+a[3] || 0, +a[4] || 0, +a[5] || 0]); }
    }
  } else if (boss && boss.presence.s) { net.lostT = 0; readSnap(boss.presence.s); }
}
function looks(p, b) { if (b & 1 && p.swing <= 0) p.swing = .25; if (b & 2) { if (p.pull < 0) p.pull = 0; } else p.pull = -1; p.ground = !!(b & 4); if (b & 8) p.fallen = true; }
const r2 = v => Math.round(v * 100) / 100, bitsOf = p => (p.swing > .1 ? 1 : 0) | (p.pull >= 0 ? 2 : 0) | (p.ground ? 4 : 0) | (p.fallen ? 8 : 0) | (p.alive ? 16 : 0) | (p.red > 0 ? 32 : 0);
function send(dt) {
  if (!net || phase === 'join' && net.host) return;
  if ((net.sendT -= dt) > 0) return; net.sendT = .045;
  const p = me(), quiet = () => {};
  if (!net.host) {
    if (p) net.room.presence({u: [r2(p.x), r2(p.y), r2(p.z), r2(p.face), r2(p.pitch), r2(p.vx), r2(p.vz), itemOf(p).ch, bitsOf(p), roundNo], q: net.acts, rdy: ready ? roundNo : roundNo - 1, up: phase === 'loot' && loot && canMove() ? roundNo : -1, st: STATS.map(s => my.st[s.id])}).catch(quiet);
    else net.room.presence({rdy: 1e9}).catch(quiet);
    return;
  }
  net.room.presence({s: {r: roundNo, ph: phase, pt: r2(phaseT), ck: r2(clock), th: here(), w: winner ? winner.uid : '', f: lastFeed, c: colList.map(c => c.lock > 0 ? 'L' : c.state).join(''),
    P: players.map(p => [p.uid, p.npc ? '' : p.name, p.lookNo, p.npc ? 1 : 0, r2(p.x), r2(p.y), r2(p.z), r2(p.face), r2(p.pitch), r2(p.vx), r2(p.vz), Math.ceil(p.hp), p.max, itemOf(p).ch, bitsOf(p), p.mask, p.kn, ...p.kv.map(r2)]),
    A: shots.filter(a => !a.stuck).slice(-14).map(a => [a.id, ITEMS[a.kind].ch, r2(a.x), r2(a.y), r2(a.z), r2(a.vx), r2(a.vy), r2(a.vz), a.by.uid])}}).catch(quiet);
}
function readSnap(s) {
  if (!s || !Array.isArray(s.P) || !THEMES[s.th] || typeof s.c !== 'string') return;
  if (s.r !== roundNo || !players.length) {
    if (phase === 'loot') finishLoot();
    const up = s.th > net.th; net.th = s.th; if (up) climb(s.th);
    clearRound(); setTheme(s.th); buildPlatform(s.P.length); roundNo = s.r; net.seenShot = 0;
    players = s.P.slice(0, 10).map(a => {
      const mine = a[0] === net.id, look = a[3] ? NPC_LOOKS[s.th][a[2]] || NPC_LOOKS[s.th][0] : HUMAN_LOOKS[a[2]] || HUMAN_LOOKS[0];
      const p = makePlayer({uid: String(a[0]), name: a[3] ? look.name : cleanName(a[1]), look, lookNo: a[2], npc: !!a[3], me: mine, x: +a[4], z: +a[6], face: +a[7], hp: +a[11], max: +a[12], st: {...my.st}, item: BY_CH[a[13]] || 'sword'});
      if (mine) p.items = slotsOf(my.items); p.kn = a[16] | 0; if (!(a[14] & 16)) { p.alive = false; p.mesh.visible = false; } return p;
    });
    lastFeed = Array.isArray(s.f) ? s.f : lastFeed; beginRound(false); shout(''); if (up) feed(movedText());
    if (!me()) { ready = true; phase = s.ph === 'count' ? 'count' : 'play'; feed('You join in the next round'); feedT = 9; }
  }
  if (s.ph === 'play' && phase === 'count') { phase = 'play'; phaseT = 0; shout('Fight!'); sfx.go(); }
  if (phase === 'count' && s.ph === 'count' && Math.abs(s.pt - phaseT) > .1) phaseT = +s.pt;
  if (Math.abs(s.ck - clock) > .3) clock = +s.ck;
  colList.forEach((c, i) => { const v = s.c[i]; if (v === 'L') { if (c.lock <= 0) lockCol(c, 1e6); } else { if (c.lock > 0) lockCol(c, 0); if (v !== undefined) setCol(c, +v); } });
  for (const a of s.P) {
    const p = players.find(q => q.uid === a[0]); if (!p) continue; const b = a[14] | 0;
    if (p.alive && !(b & 16)) out(p, a[11] <= 0 ? 'cut' : 'fall');
    if (a[16] !== p.kn) { p.kn = a[16]; p.red = .26; struckLook(p); if (p.me) shove(p, +a[17], +a[18], +a[19]); }
    p.hp = +a[11]; p.max = +a[12]; p.mask = a[15] | 0;
    if (!p.me) { p.to = {x: +a[4], y: +a[5], z: +a[6], face: +a[7], pitch: +a[8], vx: +a[9], vz: +a[10]}; p.item = BY_CH[a[13]] || 'sword'; looks(p, b); }
  }
  for (const a of Array.isArray(s.A) ? s.A : []) if (a[0] > (net.seenShot || 0) && BY_CH[a[1]]) { net.seenShot = a[0]; addShot({id: a[0], kind: BY_CH[a[1]], k: 1, x: +a[2], y: +a[3], z: +a[4], vx: +a[5], vy: +a[6], vz: +a[7], by: players.find(p => p.uid === a[8])}); }
  if (Array.isArray(s.f) && s.f[0] !== lastFeed[0]) { lastFeed = s.f; showFeed(); }
  if (s.ph === 'roundEnd' && (phase === 'play' || phase === 'count')) { winner = players.find(p => p.uid === s.w) || null; showRoundEnd(); }
  if (s.ph === 'loot' && ['play', 'count', 'roundEnd'].includes(phase)) { winner = players.find(p => p.uid === s.w) || null; openLoot(); }
}
function watchNet(dt) {          // the host left: the lowest id takes over
  if (!net || net.host) return;
  const peers = net.room.peers(); if (peers.some(q => q.peer !== net.id && q.presence.h)) { net.lostT = 0; return; }
  if (net.room.elect) {
    if ((net.lostT += dt) < .5 || net.electing) return; const n = net; n.electing = true; feed('The host left. Finding a new one');
    n.room.elect().then(boss => { if (net !== n) return; n.electing = false; n.lostT = -6; if (boss) takeOver(); }, () => { if (net === n) dropped(); });
    return;
  }
  if ((net.lostT += dt) > 1.5 && peers.filter(q => q.presence.k === 1).every(q => net.id <= q.peer)) { net.lostT = 0; feed('The host left. Starting a new round'); takeOver(); }
}

// ---------- on-screen bits ----------
function buildBar() {
  const p = me(), bar = $('bar'); bar.textContent = ''; $('vitals').hidden = !p; if (!p) return;
  p.items.forEach((s, i) => {
    const b = document.createElement('button'), n = document.createElement('b'); b.className = 'slot'; b.setAttribute('aria-label', ITEMS[s.id].name); b.append(icon(s.id), n);
    b.onclick = () => { setItem(i); b.blur(); }; bar.append(b);
  });
  hudKey = '';
}
let W = 1, H = 1, orbit = .7, hudKey = '';
function hud(mine) {
  const p = me(), k = p ? clamp(p.pull / DRAW_TIME, 0, 1) : 0;
  const now = [mine, p?.sel, p?.items?.map(s => s.left).join('.'), p?.pull >= 0, k.toFixed(2), p?.hp, p?.mask].join('|'); if (now === hudKey) return; hudKey = now;
  $('aim').hidden = $('bar').hidden = $('vitals').hidden = !mine; if (!mine) { $('pull').hidden = true; return; }
  [...$('bar').children].forEach((b, i) => { const s = p.items[i]; b.classList.toggle('on', i === p.sel); b.classList.toggle('empty', s.left <= 0); b.lastChild.textContent = s.left === Infinity ? '' : s.left; });
  $('pull').hidden = p.pull < 0; $('pull').firstChild.style.width = k * 100 + '%'; $('pull').firstChild.className = k >= 1 ? 'full' : '';
  $('hp').firstChild.style.width = clamp(p.hp / p.max, 0, 1) * 100 + '%'; $('hp').lastChild.textContent = `${Math.ceil(p.hp)} / ${p.max}`;
  $('hp').className = p.mask & 1 ? 'sick' : '';
}

// ---------- drawing ----------
const proj = new THREE.Vector3(), spot = new THREE.Vector3();
function resize() { W = innerWidth; H = innerHeight; renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); }
function aimCamera(dt) {
  const p = me(), mine = !['menu', 'loot', 'join'].includes(phase) && p && p.alive;
  if (mine) {
    const c = Math.cos(pitch), fx = Math.sin(yaw) * c, fy = Math.sin(pitch), fz = Math.cos(yaw) * c, rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const y = Math.max(p.y, -6) + 1.75, zoom = p.pull > 0 ? 1 - Math.min(.35, p.pull * .45) : 1, side = .75;
    let d = 0; while (d < 4.1 * zoom && !solidPoint(p.x + rx * side - fx * d, y - fy * d + .1, p.z + rz * side - fz * d)) d += .1;
    d = Math.max(.4, d - .2);
    camera.position.set(p.x + rx * side - fx * d, y - fy * d + .12, p.z + rz * side - fz * d);
    if (p.fallen) camera.lookAt(p.x, p.y + 1, p.z);
    else { spot.set(camera.position.x + fx, camera.position.y + fy, camera.position.z + fz); camera.lookAt(spot); }
  } else {
    if (!calm) orbit += dt * .07;
    const tall = clamp(1.25 / camera.aspect, 1, 2.1), r = (LONG + 6) * tall;
    camera.position.set(Math.sin(orbit) * r, (LONG + 6) * .45 * tall, Math.cos(orbit) * r); camera.lookAt(0, -1, 0);
  }
  camera.fov = mine ? 70 : 50;
  const menu = phase === 'menu', wide = W > 700;
  camera.setViewOffset(W, H, menu && wide ? -W * .17 : 0, menu && !wide ? H * .25 : 0, W, H);
  if (shake > 0) { shake -= dt; camera.position.x += rand(-shake, shake) * .4; camera.position.y += rand(-shake, shake) * .4; }
  camera.updateMatrixWorld(); return mine;
}
const GLOW = m => m & 1 ? '#1c5a10' : m & 16 ? '#4a4030' : m & 4 ? '#0c4a60' : m & 2 ? '#2a3050' : '#000000';
function draw(dt, now) {
  for (const c of drift) { c.position.x += c.userData.v * dt; if (c.position.x > 65) c.position.x = -65; }
  for (const p of bits) if (p.life > 0) {
    p.life -= dt; p.v.y -= 9 * dt; p.m.position.addScaledVector(p.v, dt); p.m.scale.setScalar(Math.max(.001, p.size * p.life / p.full)); if (p.life <= 0) p.m.visible = false;
  }
  lamps.forEach((l, i) => {
    const c = l.col, on = !!c && c.dy > -38; l.light.intensity = on ? 1.3 * (theme.glow || 1) + Math.sin(now * 7 + i * 2) * .06 : 0; l.glow.visible = on; if (!on) return;
    l.light.position.set(c.x * .8, 1.7 + c.dy, c.z); l.glow.position.set(c.x, 1.5 + c.dy, c.z);
  });
  const mine = aimCamera(dt);
  for (const a of shots) { a.mesh.position.set(a.x, a.y, a.z); if (a.kind !== 'bow') a.mesh.rotation.x += dt * 9; else if (!a.stuck) a.mesh.lookAt(a.x + a.vx, a.y + a.vy, a.z + a.vz); }
  for (const p of players) {
    if (!p.alive) continue;
    const u = p.mesh.userData, sp = Math.hypot(p.vx, p.vz), walk = p.ground ? Math.min(1, sp / SPEED) : .3, it = itemOf(p); p.run += sp * dt * 1.9;
    p.mesh.position.set(p.x, p.y, p.z); p.mesh.rotation.y = p.face;
    const s = Math.sin(p.run) * .75 * walk; u.legs[0].rotation.x = s; u.legs[1].rotation.x = -s; u.head.rotation.x = -p.pitch * .8;
    const flail = p.fallen || (['roundEnd', 'loot'].includes(phase) && p === winner), bow = it.type === 'bow', k = p.swing > 0 ? p.swing / .25 : 0;
    if (u.item !== it.id) { u.item = it.id; if (!bow) { u.held.geometry = itemGeo(it.id); const m = it.type === 'melee'; u.held.scale.setScalar(m ? (it.id === 'dagger' ? .8 : it.id === 'spear' ? 1.35 : 1) : .6); u.held.position.set(0, m ? -.38 : -.55, m ? (it.id === 'spear' ? .55 : .42) : .25); } }
    u.held.visible = !bow; u.bow.visible = bow;
    u.torso.rotation.y = k ? Math.sin(k * Math.PI) * .5 : 0; u.torso.rotation.x = p.stun > 0 || p.red > .1 ? -.3 : 0;
    if (flail) { u.armR.rotation.x = -2.8 + Math.sin(now * 20) * .3; u.armL.rotation.x = -2.8 - Math.sin(now * 20) * .3; u.armR.rotation.y = u.armL.rotation.y = 0; }
    else if (bow) { const up = p.pull >= 0 ? -1.5 - p.pitch : -.75; u.armL.rotation.x = up; u.armR.rotation.x = up; u.armR.rotation.y = p.pull >= 0 ? .55 : .1; u.armL.rotation.y = p.pull >= 0 ? -.12 : 0; }
    else { u.armR.rotation.x = k ? (it.id === 'spear' ? -1.5 : -2.5 + (1 - k) * 2.3) : -.35 - s * .5; u.armR.rotation.y = 0; u.armL.rotation.x = s; u.armL.rotation.y = 0; }
    const glow = p.red > 0 ? '#b01818' : GLOW(p.mask); if (glow !== u.glow) { u.glow = glow; u.bits.forEach(m => m.emissive.set(glow)); }
    if (phase !== 'menu' && !p.me) {
      proj.set(p.x, p.y + (theme === THEMES[0] || !p.npc ? 2.15 : 2.35), p.z).project(camera); const seen = phase !== 'loot' && proj.z < 1 && Math.abs(proj.x) < 1.1; p.tag.hidden = !seen;
      if (seen) { p.tag.style.transform = `translate(${(proj.x + 1) / 2 * W}px,${(1 - proj.y) / 2 * H}px) translate(-50%,-100%)`; if (p.shown !== p.hp) { p.shown = p.hp; p.tag.lastChild.firstChild.style.width = clamp(p.hp / p.max, 0, 1) * 100 + '%'; } }
    }
  }
  if (phase !== 'menu') hud(mine);
  renderer.render(scene, camera);
}

// ---------- loop ----------
const TICK = 1 / 120;
let last = 0, bank = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (ms - last) / 1000 || 0); last = ms;
  if (panel && !net) return;
  if (feedT > 0 && (feedT -= dt) <= 0) $('feed').textContent = '';
  if (holdT > 0 && (holdT -= dt) <= 0) $('hold').textContent = '';
  const turn = dt * 2.4, k = c => keysDown.has(c) ? 1 : 0;
  look((k('ArrowLeft') - k('ArrowRight')) * turn, (k('ArrowUp') - k('ArrowDown')) * turn * .7);
  bank += dt * (phase === 'roundEnd' && phaseT < .3 && !net ? .35 : 1);
  while (bank >= TICK) { step(TICK); bank -= TICK; }
  watchNet(dt); send(dt); draw(dt, ms / 1000);
}
function look(a, b) { yaw += a; pitch = clamp(pitch + b, -1.2, 1.1); }
function skipRound() { if (net) return; silent = true; for (let i = 0; i < 20000 && phase === 'play'; i++) step(TICK); silent = false; }

// ---------- controls ----------
function lock() { if (!coarse) try { const r = $('view').requestPointerLock?.(); r?.catch?.(() => {}); } catch {} }
function unlock() { if (document.pointerLockElement) { letGo = true; document.exitPointerLock(); } }
let letGo = false;
const inRound = () => ['count', 'play', 'roundEnd'].includes(phase) && !panel;
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'INPUT') return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) setPanel(!panel); return; }
  if (!inRound()) return;
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'Enter' && !$('skip').hidden) { e.preventDefault(); skipRound(); return; }
  keysDown.add(e.code);
  const d = /^Digit(\d)$/.exec(e.code), p = me();
  if (d && p) { const i = (+d[1] + 9) % 10; if (i < p.items.length) setItem(i); }
  if (p && e.code === 'KeyQ') setItem(p.sel - 1); if (p && e.code === 'KeyE') setItem(p.sel + 1);
});
addEventListener('keyup', e => keysDown.delete(e.code));
addEventListener('blur', () => { clearInput(); if (!net && phase !== 'loot') setPanel(true); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (net && phase !== 'menu') { toMenu(); $('status').textContent = 'You left the game when the page was hidden. Press Play to go back in.'; }   // a hidden host would freeze everyone
  else setPanel(true);
});
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) { if (!inRound() && phase !== 'join') unlock(); return; }   // granted too late, a menu is already open
  if (!letGo && phase !== 'loot') setPanel(true); letGo = false;
});
const view = $('view'); let drag = null;
view.addEventListener('pointerdown', e => {
  if (!inRound()) return;
  if (e.pointerType !== 'mouse') { drag = {id: e.pointerId, x: e.clientX, y: e.clientY}; return; }
  if (!document.pointerLockElement && me()?.alive) lock();
});
// mouse buttons use mouse events: a second button held down sends no pointerdown
view.addEventListener('mousedown', e => { if (!inRound() || coarse) return; if (e.button === 0) held.left = true; if (e.button === 2) held.right = true; });
addEventListener('mouseup', e => { if (e.button === 0) held.left = false; if (e.button === 2) held.right = false; });
addEventListener('mousemove', e => { if (inRound() && !coarse) look(-clamp(e.movementX, -200, 200) * .0024, -clamp(e.movementY, -200, 200) * .0024); });
view.addEventListener('contextmenu', e => e.preventDefault());
let wheelT = 0;
view.addEventListener('wheel', e => { const p = me(); if (inRound() && p && Math.abs(e.deltaY) > 3 && e.timeStamp - wheelT > 60) { wheelT = e.timeStamp; setItem(p.sel + Math.sign(e.deltaY)); } }, {passive: true});
view.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) { look(-(e.clientX - drag.x) * .007, -(e.clientY - drag.y) * .006); drag.x = e.clientX; drag.y = e.clientY; } });
for (const t of ['pointerup', 'pointercancel']) view.addEventListener(t, e => { if (drag && e.pointerId === drag.id) drag = null; });
{
  const stick = $('stick'); let id = null;
  const move = e => {
    if (e.pointerId !== id) return;
    const b = stick.getBoundingClientRect(); let x = (e.clientX - b.left - b.width / 2) / 46, y = (e.clientY - b.top - b.height / 2) / 46;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    stickDir.x = l < .18 ? 0 : x; stickDir.z = l < .18 ? 0 : y; $('nub').style.transform = `translate(${x * 40}px,${y * 40}px)`;
  };
  const end = e => { if (e.pointerId === id) { id = null; stickDir.x = stickDir.z = 0; $('nub').style.transform = ''; } };
  stick.addEventListener('pointerdown', e => { id = e.pointerId; stick.setPointerCapture(id); move(e); });
  stick.addEventListener('pointermove', move); stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  // holding Attack also aims, so the bow can be drawn and pointed with one thumb
  const hit = $('tHit'); let from = null;
  hit.addEventListener('pointerdown', e => { hit.setPointerCapture(e.pointerId); held.left = true; from = {x: e.clientX, y: e.clientY}; });
  hit.addEventListener('pointermove', e => { if (from) { look(-(e.clientX - from.x) * .007, -(e.clientY - from.y) * .006); from = {x: e.clientX, y: e.clientY}; } });
  for (const t of ['pointerup', 'pointercancel']) hit.addEventListener(t, () => { held.left = false; from = null; });
  $('tJump').addEventListener('pointerdown', () => keysDown.add('Space'));
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('tJump').addEventListener(t, () => keysDown.delete('Space'));
}
for (const seg of document.querySelectorAll('.seg[data-opt]')) {
  const k = seg.dataset.opt, list = {size: [2, 4, 6, 8, 10].map(n => [n, n]), mode: [['online', 'Anyone'], ['code', 'Friends'], ['npc', 'NPCs']]}[k];
  seg.innerHTML = list.map(([v, t]) => `<label><input type="radio" id="${k}-${v}" name="${k}" value="${v}"${opts[k] === v ? ' checked' : ''}><span>${t}</span></label>`).join('');
  seg.addEventListener('change', e => { opts[k] = list.find(c => String(c[0]) === e.target.value)[0]; saveOpts(); showCode(); });
}
$('name').value = opts.name; $('name').addEventListener('input', e => { opts.name = e.target.value.slice(0, 12); saveOpts(); });
// ---------- join codes ----------
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', CODE_LONG = 5;      // no look-alikes such as 0 and O
const cleanCode = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LONG);
const linkable = !window.claude?.use && /^https?:$/.test(location.protocol), copyLabel = linkable ? 'Copy invite link' : 'Copy code';
function showCode() { $('codeRow').hidden = opts.mode !== 'code'; if ($('code').value !== opts.code) $('code').value = opts.code; }
$('code').addEventListener('input', e => { opts.code = cleanCode(e.target.value); e.target.value = opts.code; saveOpts(); });
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') play(); });
$('newCode').onclick = () => {
  opts.code = opts.made = [...crypto.getRandomValues(new Uint32Array(CODE_LONG))].map(n => LETTERS[n % LETTERS.length]).join(''); saveOpts(); showCode();
  $('status').textContent = `Your code is ${opts.code}. Press Play to open the game, then give friends the code.`;
};
$('copy').onclick = () => navigator.clipboard.writeText(linkable ? location.href.split('#')[0] + '#join-' + opts.code.toLowerCase() : opts.code).then(() => $('copy').textContent = 'Copied', () => $('copy').textContent = 'Could not copy');
function readLink() {              // an invite link ends in #join-code
  const c = /^#join-([a-z0-9]+)$/i.exec(location.hash); if (!c || cleanCode(c[1]).length !== CODE_LONG) return false;
  opts.code = cleanCode(c[1]); opts.mode = 'code'; saveOpts(); $('mode-code').checked = true; showCode(); return true;
}
$('keys').innerHTML = (coarse
  ? [['Stick', 'Move'], ['Drag the view', 'Look and aim'], ['Use', 'Swing, throw, drink. Hold for the bow'], ['Tap an item', 'Hold it']]
  : [['WASD, Space', 'Move, jump'], ['Mouse', 'Look and aim'], ['Click', 'Use item. Hold for the bow'], ['Wheel, Q, E, 1 to 0', 'Switch item']]
).map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('');
function showProgress() {
  const begun = my.rounds > 0 || my.platform > 0;
  $('status').textContent = begun ? `Platform ${my.platform + 1} of ${THEMES.length}, ${THEMES[my.platform].name}. Bag ${my.items.length} of ${RULES.bag}, trades ${my.trades} of ${RULES.trades}.` : 'Knock everyone into the void. The last one standing wins the round.';
  $('play').textContent = begun ? 'Continue' : 'Play'; $('reset').hidden = !begun; $('reset').textContent = 'Start over'; sure = false; showPlatforms();
}
let sure = false;
function showPlatforms() {         // go back to any platform you have reached, for example to join a friend there
  $('where').hidden = !my.best; if (!my.best) return;
  $('where').lastElementChild.innerHTML = THEMES.slice(0, my.best + 1).map((t, i) => `<label><input type="radio" id="where-${i}" name="where" value="${i}" aria-label="${t.name}"${i === my.platform ? ' checked' : ''}><span>${i + 1}</span></label>`).join('');
}
$('where').addEventListener('change', e => { my.platform = clamp(+e.target.value, 0, my.best); my.trades = 0; saveMy(); showProgress(); });
$('reset').onclick = () => { if (!sure) { sure = true; $('reset').textContent = 'Press again to lose your items and stats'; return; } my = fresh(); for (const k in botMemory) delete botMemory[k]; mySel = 0; saveMy(); showProgress(); };
function showMute() {
  $('mute').innerHTML = `<svg viewBox="0 0 24 24"><path d="M2 9v6h4l6 5V4L6 9z"/>${opts.muted ? '<path d="M15 9l6 6M21 9l-6 6" stroke="currentColor" stroke-width="2.5"/>' : '<path d="M15 9h2v6h-2zM19 6h2v12h-2z"/>'}</svg>`;
  $('mute').setAttribute('aria-label', opts.muted ? 'Turn sound on' : 'Turn sound off');
}
$('mute').onclick = () => { opts.muted = !opts.muted; saveOpts(); showMute(); $('mute').blur(); };
$('pause').onclick = () => setPanel(!panel);
$('play').onclick = play;
$('again').onclick = () => { wakeAudio(); setPanel(false); };
$('toMenu').onclick = toMenu;
$('skip').onclick = skipRound;
addEventListener('resize', resize);

$('direct').hidden = !!window.claude?.use;
addEventListener('hashchange', () => { if (readLink() && phase === 'menu') $('status').textContent = `Press Play to join the game with code ${opts.code}.`; });
showCode(); resize(); showMute(); toMenu(); if (readLink()) $('status').textContent = `Press Play to join the game with code ${opts.code}.`; requestAnimationFrame(frame);
