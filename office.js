// The office: one desk per agent in a horseshoe around a shared table, a wall screen with the real plan, and routes to walk.
import * as THREE from 'three';
import { LOOKS } from './figure.js';
import { fall, sky, SKIES } from './weather.js';

export const office = new THREE.Scene();
office.background = new THREE.Color(0x26282b);
const paint = (color, roughness = 0.75) => new THREE.MeshStandardMaterial({ color, roughness });
function put(parent, geometry, material, [x, y, z], [rx, ry, rz] = [0, 0, 0]) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (parent, [w, h, d], material, at, turn) => put(parent, new THREE.BoxGeometry(w, h, d), material, at, turn);
const drum = (parent, top, bottom, h, material, at) => put(parent, new THREE.CylinderGeometry(top, bottom, h, 40), material, at);

const OAK = paint(0xb98d5f), DARK = paint(0x2e3036), WHITE = paint(0xeeebe4), LEAF = paint(0x4f8a57), POT = paint(0xd9cbb8);

function planks() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  for (let y = 0; y < 8; y++) for (let x = -1; x < 2; x++) {
    const l = 38 + ((y * 7 + x * 5 + 20) % 6) * 1.6;
    g.fillStyle = `hsl(28 26% ${l}%)`;
    g.fillRect(x * 256 + (y % 2) * 128, y * 64, 255, 63);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(20, 20);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
put(office, new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ map: planks(), roughness: 0.8 }), [0, 0, 0], [-Math.PI / 2, 0, 0]);

const back = new THREE.Group(); // everything on the back wall moves together when the team grows
office.add(back);
box(back, [90, 12, 0.3], paint(0x55645f, 0.95), [0, 6, 0]);
box(back, [90, 0.35, 0.4], WHITE, [0, 0.17, 0.05]);
const GLASS = new THREE.MeshBasicMaterial({ color: 0x9fc4dd });
const WINDOWS = [-10.5, -6.4, 6.4];
for (const x of WINDOWS) {
  box(back, [3.3, 3.4, 0.2], WHITE, [x, 3.5, 0.1]);
  put(back, new THREE.PlaneGeometry(3, 3.1), GLASS, [x, 3.5, 0.22]);
  box(back, [0.08, 3.1, 0.06], WHITE, [x, 3.5, 0.24]);
}

function plant(parent, [x, z], size = 1) {
  const p = new THREE.Group();
  p.position.set(x, 0, z);
  p.scale.setScalar(size);
  parent.add(p);
  drum(p, 0.42, 0.32, 0.7, POT, [0, 0.35, 0]);
  for (let i = 0; i < 9; i++) {
    const leaf = put(p, new THREE.SphereGeometry(1, 16, 12), LEAF, [Math.cos(i * 2.4) * 0.3, 1.2 + (i % 3) * 0.28, Math.sin(i * 2.4) * 0.3], [Math.sin(i * 2.4) * 0.6, 0, -Math.cos(i * 2.4) * 0.6]);
    leaf.scale.set(0.16, 0.55, 0.07);
  }
}
for (const s of [-1, 1]) plant(back, [s * 4.1, 1], 1.15);

/* ---------- coffee corner (left) and game room (right) ---------- */
const glow = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
const STEEL = paint(0xaeb4bd, 0.3);
function sign(text, color, [x, y, z], width) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const g = c.getContext('2d');
  g.font = '700 62px -apple-system, system-ui';
  g.textAlign = 'center';
  g.fillStyle = g.shadowColor = color;
  g.shadowBlur = 16;
  g.fillText(text, 256, 68);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  put(back, new THREE.PlaneGeometry(width, width * 96 / 512), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false }), [x, y, z]).castShadow = false;
}
box(back, [4.4, 1, 0.9], paint(0x3b4540), [-9, 0.5, 0.75]);
box(back, [4.6, 0.09, 1], OAK, [-9, 1.04, 0.75]);
box(back, [1.1, 0.95, 0.65], STEEL, [-9.4, 1.56, 0.7]); // the machine
box(back, [0.9, 0.3, 0.06], DARK, [-9.4, 1.8, 1.04]);
box(back, [0.9, 0.05, 0.36], DARK, [-9.4, 1.14, 1.1]);
for (const x of [-9.6, -9.2]) { drum(back, 0.03, 0.03, 0.2, DARK, [x, 1.56, 1.1]); drum(back, 0.075, 0.055, 0.13, WHITE, [x, 1.24, 1.12]); }
const ready = put(back, new THREE.CircleGeometry(0.045, 16), glow(0x7ddba3), [-9.72, 1.8, 1.08]);
for (let i = 0; i < 4; i++) drum(back, 0.09, 0.07, 0.15, [WHITE, POT, paint(0xc96f4a), LEAF][i], [-8 + (i % 2) * 0.28, 1.17, 0.6 + Math.floor(i / 2) * 0.3]);
drum(back, 0.17, 0.17, 0.4, paint(0x5a3a28), [-10.7, 1.28, 0.7]);
sign('COFFEE', '#ffd9a0', [-8.45, 5.75, 0.3], 2.6);
const steam = Array.from({ length: 5 }, () => { const m = put(back, new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }), [0, 0, 0]); m.castShadow = false; return m; });

put(back, new THREE.PlaneGeometry(5, 3.6), paint(0x3c2f63, 1), [10.6, 0.015, 2.1], [-Math.PI / 2, 0, 0]);
box(back, [3, 1.75, 0.12], DARK, [10.6, 3.3, 0.3]);
const game = document.createElement('canvas');
game.width = 256;
game.height = 144;
const gameMap = new THREE.CanvasTexture(game);
gameMap.colorSpace = THREE.SRGBColorSpace;
put(back, new THREE.PlaneGeometry(2.84, 1.6), new THREE.MeshBasicMaterial({ map: gameMap, toneMapped: false }), [10.6, 3.3, 0.37]);
box(back, [3, 0.5, 0.6], DARK, [10.6, 0.25, 0.6]);
box(back, [0.7, 0.14, 0.42], WHITE, [10.3, 0.57, 0.6]); // console
for (const x of [9, 12.2]) box(back, [0.06, 3.6, 0.06], glow(x < 10 ? 0xb06bff : 0x3fd0ff), [x, 3, 0.25]).castShadow = false;
sign('GAME ROOM', '#d9a5ff', [10.6, 5.05, 0.3], 3);
const arcade = new THREE.Group();
arcade.position.set(8, 0, 0.95);
back.add(arcade);
box(arcade, [0.95, 2.3, 0.8], paint(0x5b3fa0), [0, 1.15, 0]);
box(arcade, [0.8, 0.6, 0.04], glow(0x3fd0ff), [0, 1.7, 0.42], [-0.12, 0, 0]).castShadow = false;
box(arcade, [0.95, 0.1, 0.45], DARK, [0, 1.2, 0.5], [0.2, 0, 0]);
drum(arcade, 0.05, 0.05, 0.18, paint(0xe0503f), [-0.2, 1.33, 0.52]);
box(arcade, [0.95, 0.3, 0.1], glow(0xff9fd0), [0, 2.2, 0.42]).castShadow = false;
for (const [x, color] of [[9.8, 0xd9503f], [11.4, 0x3f8fd9]]) { const bag = put(back, new THREE.SphereGeometry(0.62, 28, 20), paint(color, 1), [x, 0.35, 3.1]); bag.scale.y = 0.65; }
function playing(t) { // a tiny game on the TV
  const g = game.getContext('2d');
  g.fillStyle = '#14102b';
  g.fillRect(0, 0, 256, 144);
  g.fillStyle = '#7ddba3';
  g.fillRect(0, 122, 256, 22);
  g.fillStyle = '#ffd36b';
  for (let i = 0; i < 5; i++) g.fillRect(((i * 62 - t * 45) % 310 + 310) % 310 - 20, 70, 9, 9);
  g.fillStyle = '#ff6b8b';
  g.fillRect(54, 104 - Math.abs(Math.sin(t * 2.6)) * 42, 18, 18);
  gameMap.needsUpdate = true;
}
const PLACES = { coffee: [[-9.4, 2.15], [-8.1, 2.15], [-10.7, 2.15]], game: [[8, 2.35], [9.8, 3.75], [11.4, 3.75]] };

/* ---------- windows ---------- */
let outside = [];
export function officeWeather(mode) {
  for (const o of outside) { back.remove(o.object); o.object.geometry.dispose(); }
  outside = [];
  GLASS.map?.dispose();
  GLASS.map = mode === 'studio' ? null : sky(mode);
  GLASS.color.set(mode === 'studio' ? 0x9fc4dd : 0xffffff);
  GLASS.needsUpdate = true;
  const [, , , color, strength] = SKIES[mode] ?? [0, 0, 0, 0xfff0dc, 1];
  sun.color.set(color);
  sun.intensity = 2.1 * strength;
  if (mode === 'snow' || mode === 'rain') outside = WINDOWS.map((x) => fall(mode, [x, 1.96, 0.24, 2.9, 3, 0.01], mode === 'rain' ? 26 : 46));
  for (const o of outside) back.add(o.object);
}
export function officeLife(t) {
  for (const o of outside) o.update(t);
  steam.forEach((m, i) => { const k = (t * 0.35 + i / 5) % 1; m.position.set(-9.4 + Math.sin(t + i * 2) * 0.07, 1.45 + k * 1.1, 1.15); m.scale.setScalar(0.5 + k); m.material.opacity = (1 - k) * 0.35; });
  ready.visible = t % 2 < 1.6;
  playing(t);
}

/* ---------- the wall screen ---------- */
const screen = document.createElement('canvas');
screen.width = 1024;
screen.height = 448;
const picture = new THREE.CanvasTexture(screen);
picture.colorSpace = THREE.SRGBColorSpace;
picture.anisotropy = 8;
box(back, [6.7, 3, 0.18], DARK, [0, 4.5, 0.2]);
put(back, new THREE.PlaneGeometry(6.4, 2.8), new THREE.MeshBasicMaterial({ map: picture, toneMapped: false }), [0, 4.5, 0.31]);
export function setBoard(title, rows = []) { // rows: [{ agent, title, state }]
  const g = screen.getContext('2d');
  const fit = (text, width) => { while (g.measureText(text).width > width) text = `${text.slice(0, -2)}…`; return text; };
  g.fillStyle = '#17191d';
  g.fillRect(0, 0, 1024, 448);
  g.fillStyle = '#fff';
  g.font = '600 58px -apple-system, system-ui';
  g.fillText(fit(title, 930), 46, 84);
  rows.slice(0, 5).forEach((r, i) => {
    const y = 162 + i * 64;
    g.fillStyle = { working: '#5aa9ff', done: '#7ddba3', failed: '#ff6b5e' }[r.state] ?? '#777';
    g.beginPath();
    g.arc(62, y - 15, 14, 0, 7);
    g.fill();
    g.fillStyle = '#fff';
    g.font = '600 46px -apple-system, system-ui';
    g.fillText(fit(r.agent, 190), 96, y);
    g.fillStyle = '#b9bcc4';
    g.font = '46px -apple-system, system-ui';
    g.fillText(fit(r.title, 650), 310, y);
  });
  picture.needsUpdate = true;
}

/* ---------- the shared table ---------- */
put(office, new THREE.CircleGeometry(3.7, 64), paint(0x3f4d68, 1), [0, 0.012, 0], [-Math.PI / 2, 0, 0]);
drum(office, 1.45, 1.45, 0.1, OAK, [0, 0.95, 0]);
drum(office, 0.16, 0.5, 0.9, DARK, [0, 0.45, 0]);
for (let i = 0; i < 4; i++) box(office, [0.42, 0.02, 0.56], WHITE, [Math.cos(i * 1.7) * 0.8, 1.01, Math.sin(i * 1.7) * 0.8], [0, i, 0]);
drum(office, 0.13, 0.1, 0.2, POT, [0, 1.1, 0]);
put(office, new THREE.SphereGeometry(0.22, 16, 12), LEAF, [0, 1.32, 0]);

/* ---------- desks ---------- */
const HUB = new THREE.Vector3();
const desks = new THREE.Group();
office.add(desks);
export const plan = { rx: 6, rz: 4.5 };

function desk(c) {
  const d = new THREE.Group();
  d.position.copy(c.seat);
  d.rotation.y = c.yaw;
  desks.add(d);
  const colour = paint(LOOKS[c.look]?.top ?? 0x888888, 0.9);
  const w = c.boss ? 2.7 : 2.1;
  box(d, [w, 0.09, 1], OAK, [0, 0.93, 0.95]);
  for (const s of [-1, 1]) box(d, [0.08, 0.9, 0.86], DARK, [s * (w / 2 - 0.12), 0.45, 0.95]);
  box(d, [w - 0.3, 0.5, 0.05], colour, [0, 0.62, 1.38]);
  box(d, [1, 0.85, 0.14], colour, [0, 1.05, -0.62]); // chair
  drum(d, 0.07, 0.07, 0.6, DARK, [0, 0.35, -0.6]);
  box(d, [0.72, 0.03, 0.46], DARK, [0, 0.99, 0.86]);
  box(d, [0.72, 0.44, 0.03], paint(0xb9bdc6, 0.4), [0, 1.2, 1.15], [0.25, 0, 0]);
  c.lamp = put(d, new THREE.CircleGeometry(0.06, 24), new THREE.MeshBasicMaterial({ color: 0x777777 }), [0, 1.2, 1.175], [0.25, 0, 0]);
  drum(d, 0.075, 0.065, 0.16, colour, [w / 2 - 0.3, 1.06, 0.95]);
  box(d, [0.36, 0.05, 0.48], WHITE, [-w / 2 + 0.36, 1, 0.95], [0, 0.2, 0]);

  // a line on the floor joins every desk to the shared table
  const from = HUB.clone().add(c.front.clone().setLength(1.6)).setY(0.03);
  const to = c.seat.clone().lerp(c.front, 0.72).setY(0.03);
  const line = put(desks, new THREE.CylinderGeometry(0.035, 0.035, from.distanceTo(to), 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 }), from.clone().lerp(to, 0.5).toArray());
  line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  line.castShadow = false;
  const bead = put(desks, new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshBasicMaterial({ color: 0x8cc4ff }), [0, 0, 0]);
  bead.castShadow = false;
  c.link = { line, bead, from, to };
}

export function seatTeam(cast) {
  for (const m of desks.children) m.traverse((o) => o.geometry?.dispose());
  desks.clear();
  const workers = cast.filter((c) => !c.boss);
  const per = Math.ceil(workers.length / 2);
  plan.rx = Math.max(5.6, 1.9 + per * 1.55);
  plan.rz = plan.rx * 1.08;
  back.position.z = -plan.rz - 2.4;
  cast.forEach((c) => {
    const i = workers.indexOf(c);
    const side = i % 2 ? 1 : -1;
    const turn = c.boss ? 0 : 0.62 + (per > 1 ? Math.floor(i / 2) / (per - 1) : 0.5) * 1.55;
    c.seat = new THREE.Vector3(side * plan.rx * Math.sin(turn), 0, -plan.rz * Math.cos(turn) - (c.boss ? 0.5 : 0));
    c.yaw = Math.atan2(-c.seat.x, plan.rz * 1.5 + 5 - c.seat.z); // towards the table, but never away from you
    const ahead = new THREE.Vector3(Math.sin(c.yaw), 0, Math.cos(c.yaw));
    const inward = new THREE.Vector3(ahead.z, 0, -ahead.x).multiplyScalar(c.seat.x > 0 ? -1 : 1);
    c.beside = c.seat.clone().addScaledVector(inward, c.boss ? 1.9 : 1.55);
    c.front = c.seat.clone().addScaledVector(ahead, 2.2);
    desk(c);
  });
}

/* ---------- walking ---------- */
// Straight there, unless the shared table is in the way.
function walk(from, to) {
  const way = to.clone().sub(from);
  const k = THREE.MathUtils.clamp(-from.dot(way) / (way.lengthSq() || 1), 0, 1);
  const near = from.clone().addScaledVector(way, k);
  if (k === 0 || k === 1 || near.length() > 2.2) return [{ to }];
  if (near.length() < 0.05) near.set(-way.z, 0, way.x);
  return [{ to: near.setLength(2.5) }, { to }];
}
const atDesk = (c) => c.root.position.distanceTo(c.seat) < 0.05;
const aisle = (c) => c.beside.clone().lerp(c.front, 0.9);
const leave = (c) => (atDesk(c) ? [{ to: c.beside }, { to: aisle(c) }] : []);
const comeBack = (c) => [{ to: aisle(c) }, { to: c.beside }, { to: c.seat }];
const facing = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

export function goHome(c) {
  if (!atDesk(c)) c.steps = [...walk(c.root.position, aisle(c)), ...comeBack(c)];
}
export function visit(c, other, say, carry) {
  const spot = other.front.clone();
  const start = c.steps.length || atDesk(c) ? aisle(c) : c.root.position.clone();
  c.steps.push(...(c.steps.length ? [{ to: c.beside }, { to: aisle(c) }] : leave(c)), ...walk(start, spot).map((s) => ({ ...s, carry })),
    { wait: 2.6, face: facing(spot, other.seat), say, carry }, ...walk(spot, aisle(c)), ...comeBack(c));
}
// A short break: round the back between Mira and the first desk, to the coffee machine or the game room.
export function takeBreak(c, kind, place) {
  const [x, z] = PLACES[kind][place];
  const side = Math.sign(x), hall = back.position.z + 2.3;
  const gap = new THREE.Vector3(side * 2.6, 0, -plan.rz * 0.75), door = new THREE.Vector3(side * 2.6, 0, hall);
  const spot = new THREE.Vector3(x, 0, back.position.z + z);
  const along = new THREE.Vector3(x, 0, hall);
  const face = kind === 'game' && place ? facing(spot, new THREE.Vector3(10.6, 0, back.position.z)) : Math.PI;
  c.steps.push(...leave(c), ...walk(aisle(c), gap), { to: door }, { to: along }, { to: spot }, { wait: kind === 'game' ? 11 : 6, face, say: kind === 'game' ? 'One quick game' : 'Coffee break', brief: 2.5, play: kind === 'game' },
    { to: along }, { to: door }, { to: gap }, ...walk(gap, aisle(c)), ...comeBack(c));
}
export function gather(cast) {
  cast.forEach((c, i) => {
    const a = Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.min(0.62, 5.4 / cast.length); // Mira at the head, the camera side left open
    const spot = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(2.35 + cast.length * 0.05);
    const start = atDesk(c) ? aisle(c) : c.root.position.clone();
    c.steps = [...leave(c), ...walk(start, spot), { wait: Infinity, face: facing(spot, HUB) }];
  });
}

/* ---------- light ---------- */
const sun = new THREE.DirectionalLight(0xfff0dc, 2.1);
sun.position.set(7, 15, 11);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.04;
Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, far: 50 });
office.add(sun, new THREE.HemisphereLight(0xdfeaff, 0x8a6a4c, 0.7));
setBoard('No work right now');
