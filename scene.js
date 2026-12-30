import * as THREE from 'three';
import { RoomEnvironment } from 'three/room';
import { LOOKS, buildFigure } from './figure.js';
import { office, plan, seatTeam, goHome, visit, gather, takeBreak, officeWeather, officeLife } from './office.js';
import { SKIES, sky, hills, fall } from './weather.js';

export { setBoard } from './office.js';

const stage = document.getElementById('stage');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FOV = 28;
const now = () => performance.now() / 1000;

function makeRenderer(alpha) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha });
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.shadowMap.enabled = true;
  return r;
}
function light(scene, renderer, strength) {
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = strength;
}

/* ---------- portraits for lists and the face picker ---------- */
export function portraits() {
  const r = makeRenderer(true);
  r.setSize(280, 280, false);
  const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
  cam.position.set(0.5, 2.15, 5.3);
  cam.lookAt(0, 1.88, 0);
  const s = new THREE.Scene();
  light(s, r, 0.4);
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(2, 4, 5);
  s.add(key);
  const out = {};
  for (const id of Object.keys(LOOKS)) {
    const { root } = buildFigure(id);
    s.add(root);
    r.render(s, cam);
    out[id] = r.domElement.toDataURL();
    s.remove(root);
  }
  r.dispose();
  r.forceContextLoss();
  return out;
}

/* ---------- the room ---------- */
const renderer = makeRenderer(false);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
stage.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b1b1d);
scene.fog = new THREE.Fog(0x1b1b1d, 17, 34);
light(scene, renderer, 0.35);
office.environment = scene.environment;
office.environmentIntensity = 0.45;
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);

const key = new THREE.SpotLight(0xfff4e6, 260, 40, 0.62, 0.9);
key.position.set(3, 10, 9);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0005;
key.shadow.normalBias = 0.03;
const rim = new THREE.DirectionalLight(0xbfd0ff, 0.9);
rim.position.set(-6, 6, -2);
scene.add(key, key.target, rim);
key.target.position.set(0, 1, 0);

function concrete(joints) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#77767a';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = Math.random() * 255;
    g.fillStyle = `rgba(${v},${v},${v},.05)`;
    const r = Math.random() * 5;
    g.fillRect(Math.random() * 512, Math.random() * 512, r, r);
  }
  if (joints) { // cast-panel seams and tie holes
    g.strokeStyle = 'rgba(0,0,0,.35)';
    g.lineWidth = 3;
    g.strokeRect(0, 0, 512, 512);
    g.fillStyle = 'rgba(0,0,0,.5)';
    for (const x of [90, 422]) for (const y of [90, 422]) { g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function slab(geometry, repeat, joints) {
  const map = concrete(joints);
  map.repeat.set(...repeat);
  const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, roughness: 0.95 }));
  m.receiveShadow = m.castShadow = true;
  scene.add(m);
  return m;
}
const wall = slab(new THREE.PlaneGeometry(60, 24), [20, 8], true);
wall.position.set(0, 12, -5);
const ground = slab(new THREE.PlaneGeometry(60, 40), [12, 8], false);
ground.rotation.x = -Math.PI / 2;
const STEP = 1.45, TOP = 1.95;
const step = slab(new THREE.BoxGeometry(1, STEP, 1.8), [6, 0.6], false);
const podium = slab(new THREE.BoxGeometry(1.5, TOP, 1.5), [1, 0.8], false);

/* ---------- weather ---------- */
let world = null; // everything the weather added
const studio = { background: scene.background, fog: scene.fog, floor: ground.material };
export function setWeather(mode, words) { // 'studio' is the plain concrete room
  if (world) { scene.remove(world.group); world.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); scene.background.dispose?.(); }
  world = null;
  officeWeather(mode);
  wall.visible = mode === 'studio';
  scene.background = studio.background;
  scene.fog = studio.fog;
  ground.material = studio.floor;
  key.color.set(SKIES[mode]?.[3] ?? 0xfff4e6);
  scene.environmentIntensity = mode === 'studio' ? 0.35 : 0.35 + 0.25 * SKIES[mode][4];
  if (mode === 'studio') return;
  const [, bottom, floor] = SKIES[mode];
  const group = new THREE.Group();
  scene.background = sky(mode);
  scene.fog = new THREE.Fog(bottom, 20, 46);
  ground.material = new THREE.MeshStandardMaterial({ color: floor, roughness: 1 });
  const title = headline(words);
  group.add(hills(mode), title);
  const drops = mode === 'snow' ? fall('snow', [0, 0, 2, 22, 9, 12], 650) : mode === 'rain' ? fall('rain', [0, 0, 2, 22, 10, 12], 420) : null;
  if (drops) group.add(drops.object);
  scene.add(group);
  world = { group, title, update: drops?.update };
}
function headline([left, right]) { // big words standing behind the team, with room for Mira in the middle
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 300;
  const g = c.getContext('2d');
  g.font = '600 215px -apple-system, system-ui';
  g.fillStyle = '#ffffffd9';
  g.textAlign = 'right';
  g.fillText(left, 850, 215);
  g.textAlign = 'left';
  g.fillText(right, 1190, 215);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(15, 2.2), new THREE.MeshBasicMaterial({ map, transparent: true, fog: false, toneMapped: false }));
  m.position.set(0, 5, -3.4);
  return m;
}

/* ---------- the cast ---------- */
let cast = [];
let crowd = true;
let halfWidth = 3;
const pointer = { x: 0, y: 0 };
addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / innerWidth) * 2 - 1;
  pointer.y = 1 - (e.clientY / innerHeight) * 2;
});

function layout() {
  const workers = cast.filter((c) => !c.boss);
  const back = Math.floor(workers.length / 2);
  const front = workers.length - back;
  halfWidth = 1.5;
  workers.forEach((c, i) => {
    if (i < back) {
      const side = i % 2 ? 1 : -1;
      c.home.set(side * (1.5 + Math.floor(i / 2) * 1.4), STEP, -1);
    } else {
      c.home.set((i - back - (front - 1) / 2) * 1.45, 0, 1.1);
    }
    halfWidth = Math.max(halfWidth, Math.abs(c.home.x) + 0.8);
  });
  step.scale.x = halfWidth * 2 + 1;
}

export function setTeam(list) { // [{ name, look, boss }]
  for (const c of cast) if (!list.some((a) => a.name === c.name)) { c.root.removeFromParent(); c.tag.remove(); }
  cast = list.map((a, i) => {
    const old = cast.find((c) => c.name === a.name);
    if (old) return old;
    const tag = document.createElement('button');
    tag.className = 'tag';
    const label = document.createElement('small');
    const bubble = document.createElement('span');
    label.textContent = a.job;
    bubble.className = 'bubble';
    bubble.hidden = true;
    tag.append(Object.assign(document.createElement('b'), { textContent: a.name }), label, bubble);
    tag.onclick = () => pick(a.name);
    stage.append(tag);
    const figure = buildFigure(a.look);
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.62), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    paper.position.set(0, 1.08, 0.66);
    paper.visible = false;
    figure.body.add(paper);
    const c = { ...a, ...figure, tag, label, bubble, paper, steps: [], sayUntil: 0, home: new THREE.Vector3(), here: 0, wait: i * 0.09, state: 'idle', since: 0, seed: i * 1.7 };
    if (a.boss) c.root.scale.setScalar(1.12);
    (inOffice ? office : scene).add(c.root);
    c.root.visible = false;
    c.fresh = true;
    return c;
  });
  layout();
  seatTeam(cast);
  if (inOffice) settle();
}
const pick = (name) => stage.dispatchEvent(new CustomEvent('pick', { detail: name }));
export function setCrowd(on) {
  crowd = on;
  cast.forEach((c, i) => { c.wait = i * 0.05; });
}
export function setState(name, state) { // idle | working | done | failed
  const c = cast.find((o) => o.name === name);
  if (!c) return;
  c.state = state;
  c.since = now();
  if (state === 'idle') c.label.textContent = c.job;
  if (state === 'working' && c.casual) { c.casual = false; goHome(c); }
  c.tag.classList.toggle('busy', state === 'working');
}

export function setLabel(name, text) {
  const c = cast.find((o) => o.name === name);
  if (c) c.label.textContent = text;
}

/* ---------- the office ---------- */
let inOffice = false;
let meeting = false;
let nextChat = 0;
let panel = 0; // pixels covered by the open profile
export const setPanel = (px) => { panel = px; };
const walking = () => inOffice && !calm;
function settle() { // everybody at their own desk
  meeting = false;
  for (const c of cast) {
    c.steps = [];
    c.casual = false;
    c.bubble.hidden = true;
    c.root.position.copy(c.seat);
    c.root.rotation.y = c.yaw;
  }
}
export function setMeeting(on) {
  if (!walking() || on === meeting) return;
  meeting = on;
  if (on) gather(cast);
  else cast.forEach(goHome);
}
export function handOver(from, to, text) { // one agent walks over and gives finished work to another
  const [a, b] = [from, to].map((name) => cast.find((c) => c.name === name));
  if (a && b && walking()) visit(a, b, text, true);
}
function smallTalk(t) {
  if (t < nextChat || meeting || calm) return;
  nextChat = t + 6 + Math.random() * 5;
  const free = cast.filter((c) => !c.boss && c.state === 'idle' && !c.steps.length);
  if (free.length < 2 || cast.filter((c) => c.casual).length > 1) return;
  const [a, b] = free.sort(() => Math.random() - 0.5);
  a.casual = true;
  const kind = ['chat', 'coffee', 'game'][Math.floor(Math.random() * 3)];
  if (kind === 'chat') visit(a, b, '…', false);
  else takeBreak(a, kind, Math.floor(Math.random() * 3));
}
function live(c, t, dt) { // moves one agent through its steps; returns whether it is walking
  const p = c.root.position;
  c.root.visible = true;
  const step = c.steps[0];
  c.paper.visible = Boolean(step?.carry);
  if (t > c.sayUntil) c.bubble.hidden = true;
  let face = c.yaw, moving = false;
  if (step?.to) {
    const left = p.distanceTo(step.to), stride = 3.6 * dt;
    if (left > stride) {
      moving = true;
      face = Math.atan2(step.to.x - p.x, step.to.z - p.z);
      p.lerp(step.to, stride / left);
    } else { p.copy(step.to); c.steps.shift(); face = c.root.rotation.y; }
  } else if (step) {
    face = step.face;
    if (step.since === undefined) {
      step.since = t;
      if (step.say) { c.bubble.textContent = step.say; c.bubble.hidden = false; c.sayUntil = t + (step.brief ?? step.wait); }
    }
    if (t - step.since > step.wait) c.steps.shift();
  }
  if (!c.steps.length) c.casual = false;
  const turn = Math.atan2(Math.sin(face - c.root.rotation.y), Math.cos(face - c.root.rotation.y));
  c.root.rotation.y += turn * (1 - Math.exp(-dt * 10));
  const busy = c.state === 'working';
  c.lamp.material.color.set(busy ? 0x5aa9ff : 0x777777);
  const { line, bead, from, to } = c.link;
  line.material.color.set(busy ? 0x5aa9ff : 0xffffff);
  line.material.opacity = busy ? 0.95 : 0.3;
  bead.visible = busy && !calm;
  bead.position.lerpVectors(from, to, (t * 0.6 + c.seed) % 1);
  return moving;
}
/* ---------- the cleaner and Jarvis ---------- */
const helper = (name, job) => {
  const tag = document.createElement('button');
  tag.className = 'tag helper';
  tag.append(Object.assign(document.createElement('b'), { textContent: name }), Object.assign(document.createElement('small'), { textContent: job }));
  tag.onclick = () => stage.dispatchEvent(new CustomEvent('helper', { detail: name }));
  stage.append(tag);
  return tag;
};
const dusty = { ...buildFigure('panda'), tag: helper('Dusty', 'Cleaner') };
const broom = new THREE.Group();
for (const [size, color, y] of [[[0.05, 1.5, 0.05], 0xb98d5f, 0.85], [[0.5, 0.16, 0.14], 0xe0b34c, 0.09]]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color }));
  m.position.y = y;
  m.castShadow = true;
  broom.add(m);
}
broom.position.set(0, 0, 0.72);
dusty.root.add(broom);
dusty.root.scale.setScalar(0.88);
office.add(dusty.root);
const jarvis = { tag: helper('Jarvis', 'Ready'), root: new THREE.Group(), busy: false };
const core = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 24), new THREE.MeshBasicMaterial({ color: 0x9fe2ff, toneMapped: false }));
jarvis.root.add(core, ...[0.42, 0.54, 0.66].map((r) => new THREE.Mesh(new THREE.TorusGeometry(r, 0.014, 8, 64), new THREE.MeshBasicMaterial({ color: 0x5ac8ff, transparent: true, opacity: 0.8, toneMapped: false }))));
jarvis.root.position.set(0, 2.15, 0);
office.add(jarvis.root);
export function setJarvis(busy) { jarvis.busy = busy; jarvis.tag.querySelector('small').textContent = busy ? 'Checking things' : 'Ready'; }
function helpers(t) {
  const m = calm ? 0 : 1;
  const a = Math.sin(t * 0.09) * 1.5 * m; // sweeps the open floor on your side of the table
  const x = Math.sin(a) * plan.rx * 0.56, z = Math.cos(a) * plan.rz * 0.56;
  const ahead = Math.cos(t * 0.09) > 0 ? 1 : -1;
  dusty.root.position.set(x, 0, z);
  dusty.root.rotation.y = ahead * (Math.PI / 2 - 0.6) - a * 0.3;
  dusty.body.rotation.z = Math.sin(t * 5) * 0.04 * m;
  broom.rotation.z = Math.sin(t * 5) * 0.28 * m;
  dusty.arms.forEach((arm, i) => { arm.rotation.x = -0.95; arm.rotation.z = (i ? -1 : 1) * 0.25 + Math.sin(t * 5) * 0.12 * m; });
  const fast = jarvis.busy ? 3 : 1;
  jarvis.root.children.slice(1).forEach((ring, i) => ring.rotation.set(t * 0.5 * fast * m + i, t * (0.7 - i * 0.25) * fast * m, i));
  core.scale.setScalar(1 + Math.sin(t * (jarvis.busy ? 7 : 2)) * 0.09 * m);
  for (const [tag, px, py, pz] of [[dusty.tag, x, 2.5, z], [jarvis.tag, 0, 3.05, 0]]) {
    spot.set(px, py, pz).project(camera);
    tag.style.left = `${((spot.x + 1) / 2) * stage.clientWidth}px`;
    tag.style.top = `${((1 - spot.y) / 2) * stage.clientHeight}px`;
  }
}
stage.addEventListener('click', (e) => {
  if (!inOffice || e.target !== renderer.domElement) return;
  let best = null, reach = 55;
  for (const c of cast) {
    spot.copy(c.root.position).setY(1.4).project(camera);
    const gap = Math.hypot(((spot.x + 1) / 2) * stage.clientWidth - e.offsetX, ((1 - spot.y) / 2) * stage.clientHeight - e.offsetY);
    if (gap < reach) { reach = gap; best = c.name; }
  }
  pick(best);
});

const ease = (from, to, dt, speed) => from + (to - from) * (calm ? 1 : 1 - Math.exp(-dt * speed));
const bounce = (x) => x < 0.45 ? (x / 0.45) ** 2 : 1 - 0.1 * Math.sin(((x - 0.45) / 0.55) * Math.PI) * (1 - x);

let distance = 15;
const spot = new THREE.Vector3();
let last = now();
renderer.setAnimationLoop(() => {
  const t = now();
  const dt = Math.min(t - last, 0.05);
  last = t;
  const { view } = document.body.dataset;
  if (view !== 'home' && view !== 'org') return;
  if (inOffice !== (view === 'org')) {
    inOffice = !inOffice;
    for (const c of cast) {
      (inOffice ? office : scene).add(c.root);
      c.root.rotation.y = 0;
      c.paper.visible = false;
      c.bubble.hidden = true;
      c.tag.inert = !inOffice; // on the home page the names are only labels
      if (inOffice) c.root.visible = true;
      else { c.fresh = true; c.ground = undefined; }
    }
    if (inOffice) { settle(); nextChat = t + 3; } else camera.clearViewOffset();
  }

  const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  distance = ease(distance, crowd ? Math.max(18.5, (halfWidth * 1.15) / (tan * camera.aspect) + 1) : 13, dt, 4);
  if (inOffice) {
    const { clientWidth: w, clientHeight: h } = stage, left = 0;
    const far = Math.max((plan.rx + 2.6) / (tan * ((w - left - panel) / h)) + plan.rz * 0.5, (plan.rz * 2 + 5) / (2 * tan) * 0.72);
    office.far = ease(office.far ?? far, far, dt, 5);
    office.shift = ease(office.shift ?? (panel - left) / 2, (panel - left) / 2, dt, 5);
    camera.position.set(pointer.x * 0.5, office.far * 0.56, office.far * 0.83 - 1);
    camera.lookAt(0, 0.9, -2.3);
    camera.setViewOffset(w, h, office.shift, 0, w, h);
    smallTalk(t);
    officeLife(calm ? 0 : t);
    helpers(t);
  } else {
    const height = 2 * distance * tan;
    camera.position.set(pointer.x * 0.25, height * 0.17 + distance * 0.08, distance);
    camera.lookAt(0, height * 0.17, 0);
  }
  step.position.set(0, ease(step.position.y, crowd ? STEP / 2 : -STEP, dt, 6), -1);
  podium.position.set(0, ease(podium.position.y, crowd ? TOP / 2 : -TOP, dt, 6), -1);

  if (!inOffice && !calm) world?.update?.(t);
  if (world) {
    const wide = camera.aspect / 1.6; // the sky fills the window without stretching
    scene.background.repeat.set(Math.min(1, wide), Math.min(1, 1 / wide));
    scene.background.offset.set((1 - scene.background.repeat.x) / 2, 1 - scene.background.repeat.y);
    world.title.position.y = 5 - Math.max(0, 18.5 - distance) * 0.24; // Mira alone is seen from closer
  }
  world?.title.scale.setScalar(Math.min(1, (2 * tan * (distance + 3.4) * camera.aspect) / 15)); // always fits the window
  for (const c of cast) {
    const present = crowd || c.boss;
    let moving = false;
    const p = c.root.position;
    if (inOffice) moving = live(c, t, dt);
    else {
      if (c.wait > 0) c.wait -= dt;
      else c.here = calm ? Number(present) : THREE.MathUtils.clamp(c.here + (present ? dt : -dt) / 0.75, 0, 1);
      c.root.visible = c.here > 0;
      if (c.boss) c.home.set(0, crowd ? TOP : 0, crowd ? -1 : 0);
      if (c.fresh) { c.root.position.copy(c.home); c.fresh = false; }
      p.x = ease(p.x, c.home.x, dt, 6);
      p.z = ease(p.z, c.home.z, dt, 6);
      c.ground = ease(c.ground ?? c.home.y, c.home.y, dt, 6);
      const drop = present ? 1 - bounce(c.here) : (1 - c.here) ** 2;
      p.y = c.ground + drop * 8;
    }
    const settled = !inOffice || !c.steps.length;

    const age = t - c.since;
    if (c.state === 'done' && age > 3.5) setState(c.name, 'idle');
    const move = calm ? 0 : 1;
    const breathe = Math.sin(t * 1.8 + c.seed) * move;
    const working = c.state === 'working' && settled;
    const carrying = inOffice && (c.paper.visible || (c.steps[0]?.play && !moving));
    const hop = moving ? Math.abs(Math.sin(t * 9 + c.seed)) * 0.09 : c.state === 'done' && settled ? Math.abs(Math.sin(age * 6)) * 0.18 * move : 0;
    const squash = 1 + breathe * 0.008 + (hop ? (hop - 0.09) * 0.25 : 0);
    c.body.position.y = hop;
    c.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    c.body.rotation.z = moving ? Math.sin(t * 9 + c.seed) * 0.06 : Math.sin(t * 0.9 + c.seed) * 0.015 * move;

    // look at the pointer, with an occasional glance away
    const glance = Math.sin(t * 0.35 + c.seed * 3) > 0.85 ? 0.5 : 0;
    c.head.rotation.y = ease(c.head.rotation.y, working || moving || !settled ? 0 : pointer.x * 0.45 - (inOffice ? c.yaw * 0.6 : p.x * 0.03) + glance, dt, 5);
    c.head.rotation.x = ease(c.head.rotation.x, c.state === 'failed' ? 0.4 : working ? 0.22 : -pointer.y * 0.18, dt, 5);
    c.head.rotation.z = ease(c.head.rotation.z, c.state === 'failed' ? 0.2 : breathe * 0.025, dt, 5);

    const typing = working ? Math.sin(t * 16 + c.seed) * 0.12 * move : 0;
    const [left, right] = c.arms;
    left.rotation.x = ease(left.rotation.x, carrying ? -1.05 : working ? -1.15 + typing : moving ? Math.sin(t * 9 + c.seed) * 0.6 : breathe * 0.04, dt, 14);
    right.rotation.x = ease(right.rotation.x, carrying ? -1.05 : working ? -1.15 - typing : moving ? -Math.sin(t * 9 + c.seed) * 0.6 : -breathe * 0.04, dt, 14);
    left.rotation.z = ease(left.rotation.z, working ? 0.1 : -c.rest, dt, 10);
    right.rotation.z = ease(right.rotation.z, c.state === 'done' && settled ? 2.5 + Math.sin(t * 11) * 0.3 * move : working ? -0.1 : c.rest, dt, 10);
    const shut = (t + c.seed * 1.3) % 4.2 < 0.11;
    for (const eye of c.eyes) eye.scale.y = shut ? 0.1 : 1;

    c.tag.hidden = !inOffice && (!crowd || c.here < 0.45);
    if (!c.tag.hidden) {
      // back row and boss are labelled above the head, the front row under the feet
      if (inOffice) spot.set(p.x, c.boss ? 3.5 : 2.75, p.z).project(camera);
      else spot.set(p.x, p.y + (c.home.y ? (c.boss ? 3.55 : 2.75) : -0.12), p.z + (c.home.y ? 0 : 0.4)).project(camera);
      c.tag.style.left = `${((spot.x + 1) / 2) * stage.clientWidth}px`;
      c.tag.style.top = `${((1 - spot.y) / 2) * stage.clientHeight}px`;
    }
  }
  renderer.render(inOffice ? office : scene, camera);
});

new ResizeObserver(() => {
  const { clientWidth: w, clientHeight: h } = stage;
  if (!w || !h) return; // hidden while another page is open
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}).observe(stage);
