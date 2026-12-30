// Original cast: small animal toys in streetwear, built from code (no model files).
import * as THREE from 'three';

// species, fur, muzzle, outfit, main colour, trousers, accent
export const LOOKS = Object.fromEntries([
  ['boss', 'bunny', 0xcfc4ee, 0xf6f1ff, 'suit', 0x2b2d4a, 0x2b2d4a, 0xe8b84a],
  ['fox', 'fox', 0xe07a35, 0xfff1e2, 'hoodie', 0x3f5b4c, 0xcdb994, 0xf2e6cf],
  ['cat', 'cat', 0x4a4d5a, 0xd9dbe3, 'coat', 0xc9a27a, 0x33343d, 0xf4efe6],
  ['frog', 'frog', 0x7fb56a, 0xb4d795, 'raincoat', 0xf3c84b, 0x4b6b8a, 0xffffff],
  ['bear', 'bear', 0x9a6a45, 0xe9cfae, 'overalls', 0x4a6da0, 0x4a6da0, 0xf3ead9],
  ['deer', 'deer', 0xc08a5a, 0xf7e6cf, 'puffer', 0x7d8f6b, 0xb9a98c, 0xe9e2d0],
  ['duck', 'duck', 0xf7f3e8, 0xf2a23c, 'raincoat', 0x4d8fd6, 0x2f4a68, 0xffffff],
  ['mouse', 'mouse', 0xa9adba, 0xf3dfe0, 'suit', 0x5b4038, 0x5b4038, 0xd9574a],
  ['sheep', 'sheep', 0xf4ead8, 0x5a4a45, 'hoodie', 0xe79ab0, 0x6f6a86, 0xffffff],
  ['panda', 'panda', 0xf6f5f2, 0xffffff, 'puffer', 0xd9503f, 0x2c2d33, 0xffffff],
  ['rabbit', 'bunny', 0xa77b5b, 0xf5e3d0, 'overalls', 0xc97b4a, 0xc97b4a, 0xe8efe2],
  ['kitten', 'cat', 0xf0b46a, 0xfff3df, 'hoodie', 0x4a55a8, 0x2f3142, 0xf2d15c],
  ['polar', 'bear', 0xe9eef5, 0xffffff, 'coat', 0x6d5a8c, 0x3a3348, 0xd9cdea],
  ['arctic', 'fox', 0xdfe6ee, 0xffffff, 'puffer', 0x2f8f8a, 0x3b4550, 0xf0f5f5],
].map(([id, species, fur, muzzle, outfit, top, bottom, accent]) => [id, { species, fur, muzzle, outfit, top, bottom, accent }]));

function noise(size, spread) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const d = g.createImageData(size, size);
  for (let i = 0; i < d.data.length; i += 4) {
    d.data[i] = d.data[i + 1] = d.data[i + 2] = 128 + (Math.random() - 0.5) * spread;
    d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const weave = noise(128, 200);
weave.repeat.set(5, 5);

const vinyl = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 });
const cloth = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.92, bumpMap: weave, bumpScale: 0.6, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.4) });
const gloss = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.08, clearcoat: 1 });

const ball = new THREE.SphereGeometry(1, 48, 32);
function add(parent, geometry, material, [x, y, z], scale = 1, [rx, ry, rz] = [0, 0, 0]) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  Array.isArray(scale) ? m.scale.set(...scale) : m.scale.setScalar(scale);
  m.rotation.set(rx, ry, rz);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
// Smooth body of revolution through [radius, height] points.
function lathe(points) {
  const curve = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y)));
  return new THREE.LatheGeometry(curve.getPoints(40), 56);
}
const tube = (points, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 24, r, 10);
const both = (fn) => [-1, 1].map(fn);

function dress(body, { outfit, top, bottom, accent }) {
  const main = cloth(top), trim = cloth(accent), shoe = vinyl(0xf1efea), sole = vinyl(0x2a2a2e);
  const small = outfit === 'raincoat';
  both((s) => {
    add(body, lathe([[0.001, 0.16], [0.2, 0.17], [0.235, 0.24], [0.225, 0.45], [0.23, 0.8]]), cloth(bottom), [s * 0.2, 0, 0]);
    add(body, ball, shoe, [s * 0.21, 0.12, 0.08], [0.2, 0.13, 0.28]);
    add(body, ball, sole, [s * 0.21, 0.05, 0.08], [0.21, 0.05, 0.29]);
  });
  const shape = {
    hoodie: [[0.001, 0.62], [0.36, 0.63], [0.45, 0.7], [0.47, 0.85], [0.42, 1.15], [0.3, 1.36], [0.001, 1.42]],
    puffer: [[0.001, 0.62], [0.42, 0.63], [0.5, 0.72], [0.45, 0.82], [0.52, 0.93], [0.45, 1.03], [0.47, 1.14], [0.38, 1.23], [0.36, 1.33], [0.001, 1.42]],
    suit: [[0.001, 0.56], [0.42, 0.57], [0.44, 0.66], [0.38, 0.9], [0.41, 1.15], [0.28, 1.36], [0.001, 1.42]],
    coat: [[0.001, 0.3], [0.5, 0.31], [0.51, 0.4], [0.41, 0.85], [0.42, 1.15], [0.29, 1.36], [0.001, 1.42]],
    raincoat: [[0.001, 0.34], [0.6, 0.35], [0.61, 0.42], [0.5, 0.75], [0.38, 1.15], [0.26, 1.38], [0.001, 1.42]],
    overalls: [[0.001, 0.6], [0.4, 0.62], [0.45, 0.75], [0.44, 0.9], [0.41, 1.15], [0.29, 1.36], [0.001, 1.42]],
  }[outfit];
  add(body, lathe(shape), outfit === 'overalls' ? trim : main, [0, 0, 0], [1, 1, 0.88]);

  if (outfit === 'hoodie') {
    add(body, new THREE.TorusGeometry(0.31, 0.11, 20, 48), main, [0, 1.34, -0.03], [1, 1, 0.9], [Math.PI / 2 + 0.15, 0, 0]);
    add(body, ball, main, [0, 0.8, 0.33], [0.24, 0.12, 0.1]);
    both((s) => add(body, tube([[s * 0.1, 1.3, 0.36], [s * 0.12, 1.15, 0.42], [s * 0.11, 1, 0.43]], 0.014), trim, [0, 0, 0]));
  } else if (outfit === 'puffer') {
    add(body, new THREE.TorusGeometry(0.29, 0.1, 20, 48), main, [0, 1.36, 0], [1, 1, 0.9], [Math.PI / 2, 0, 0]);
    add(body, tube([[0, 0.68, 0.45], [0, 0.93, 0.465], [0, 1.14, 0.42], [0, 1.33, 0.36]], 0.018), trim, [0, 0, 0]);
  } else if (outfit === 'raincoat') {
    add(body, new THREE.TorusGeometry(0.28, 0.08, 20, 48), main, [0, 1.36, 0], [1, 1, 0.8], [Math.PI / 2, 0, 0]);
    [[1.12, 0.36], [0.9, 0.42], [0.68, 0.48]].forEach(([y, z]) => add(body, ball, gloss(accent), [0, y, z], [0.04, 0.04, 0.02]));
  } else if (outfit === 'overalls') {
    add(body, lathe([[0.42, 0.6], [0.47, 0.72], [0.46, 0.88]]), main, [0, 0, 0], [1, 1, 0.88]);
    add(body, ball, main, [0, 0.98, 0.32], [0.25, 0.2, 0.1]);
    both((s) => {
      add(body, tube([[s * 0.18, 1.08, 0.39], [s * 0.23, 1.25, 0.3], [s * 0.22, 1.36, 0.1]], 0.035), main, [0, 0, 0]);
      add(body, ball, gloss(0xe8c25a), [s * 0.18, 1.08, 0.425], [0.035, 0.035, 0.02]);
    });
  } else { // suit and coat share an open front
    const shirt = cloth(outfit === 'suit' ? 0xf5f3ee : accent);
    add(body, ball, shirt, [0, 1.17, 0.27], [0.14, 0.2, 0.12]);
    both((s) => add(body, ball, main, [s * 0.13, 1.14, 0.35], [0.06, 0.23, 0.045], [-0.15, s * 0.3, -s * 0.38]));
    if (outfit === 'suit') {
      add(body, ball, cloth(accent), [0, 1.27, 0.385], [0.045, 0.035, 0.03]);
      add(body, ball, cloth(accent), [0, 1.12, 0.4], [0.04, 0.13, 0.02]);
      add(body, ball, gloss(0x1d1d22), [0, 0.86, 0.35], [0.028, 0.028, 0.015]);
    } else {
      add(body, lathe([[0.43, 0.8], [0.445, 0.84], [0.425, 0.88]]), cloth(bottom), [0, 0, 0], [1, 1, 0.88]);
      add(body, ball, gloss(0xe8c25a), [0, 0.84, 0.385], [0.06, 0.05, 0.02]);
    }
  }
  return { main: outfit === 'overalls' ? trim : main, small };
}

function face(head, { species, fur, muzzle }) {
  const skin = vinyl(fur), pale = vinyl(muzzle), dark = vinyl(0x2b2327), inner = vinyl(0xe9a7a5);
  const duck = species === 'duck', sheep = species === 'sheep';
  add(head, ball, sheep ? pale : skin, [0, 0, 0], [0.66, 0.57, 0.58]);
  if (duck) {
    add(head, ball, pale, [0, -0.1, 0.6], [0.23, 0.06, 0.2]);
    add(head, ball, pale, [0, -0.17, 0.56], [0.18, 0.045, 0.16]);
    add(head, tube([[0, 0.52, 0], [0.03, 0.68, -0.02], [0.14, 0.74, 0]], 0.045), skin, [0, 0, 0]);
  } else {
    if (!sheep) add(head, ball, pale, [0, -0.17, 0.42], [species === 'frog' ? 0.44 : 0.27, 0.19, 0.2]);
    if (species !== 'frog') add(head, ball, sheep ? inner : gloss(0x2b2327), [0, sheep ? -0.08 : -0.09, 0.61], [0.065, 0.045, 0.04]);
    add(head, new THREE.TorusGeometry(species === 'frog' ? 0.14 : 0.06, 0.012, 8, 24, Math.PI), sheep ? inner : dark,
      [0, -0.17, 0.622], 1, [0.12, 0, Math.PI]);
  }
  both((s) => add(head, ball, inner, [s * 0.4, -0.12, 0.42], [0.085, 0.05, 0.03], [0, s * 0.7, 0]));

  if (species === 'fox' || species === 'cat') {
    const [w, h] = species === 'fox' ? [0.24, 0.5] : [0.22, 0.36];
    both((s) => {
      const ear = new THREE.Group();
      ear.position.set(s * 0.38, 0.5, 0);
      ear.rotation.z = -s * 0.32;
      head.add(ear);
      const shape = lathe([[w, 0], [w * 0.8, h * 0.4], [w * 0.4, h * 0.8], [0.001, h]]);
      add(ear, shape, skin, [0, -0.08, 0], [1, 1, 0.55]);
      add(ear, shape, species === 'fox' ? pale : inner, [0, -0.05, 0.07], [0.65, 0.75, 0.35]);
    });
  } else if (species === 'bunny') {
    both((s) => {
      add(head, ball, skin, [s * 0.24, 0.86, -0.02], [0.13, 0.42, 0.09], [0, 0, -s * 0.16]);
      add(head, ball, inner, [s * 0.245, 0.86, 0.045], [0.07, 0.32, 0.04], [0, 0, -s * 0.16]);
    });
  } else if (species === 'bear' || species === 'panda' || species === 'mouse') {
    const r = species === 'mouse' ? 0.31 : 0.19;
    both((s) => {
      add(head, ball, species === 'panda' ? dark : skin, [s * 0.47, 0.42 + r * 0.3, 0], [r, r, r * 0.5]);
      add(head, ball, species === 'panda' ? dark : species === 'mouse' ? inner : pale, [s * 0.47, 0.42 + r * 0.3, r * 0.32], [r * 0.65, r * 0.65, r * 0.3]);
      if (species === 'panda') add(head, ball, dark, [s * 0.25, 0.05, 0.47], [0.13, 0.16, 0.08], [0, s * 0.35, -s * 0.35]);
    });
  } else if (species === 'deer') {
    const horn = vinyl(0x6d4a33);
    both((s) => {
      add(head, ball, skin, [s * 0.62, 0.26, -0.02], [0.24, 0.11, 0.07], [0, 0, s * 0.35]);
      add(head, tube([[s * 0.2, 0.48, 0], [s * 0.27, 0.7, 0], [s * 0.38, 0.9, 0]], 0.035), horn, [0, 0, 0]);
      add(head, tube([[s * 0.26, 0.68, 0], [s * 0.2, 0.8, 0.02], [s * 0.19, 0.88, 0.02]], 0.028), horn, [0, 0, 0]);
    });
  } else if (sheep) {
    for (let i = 0; i < 46; i++) { // wool: puffs spread over the back and crown, leaving the face open
      const y = 1 - (i / 45) * 1.5, r = Math.sqrt(1 - y * y), a = i * 2.4;
      const p = [Math.cos(a) * r, y, Math.sin(a) * r];
      if (p[2] < 0.45 || p[1] > 0.7) add(head, ball, skin, [p[0] * 0.6, p[1] * 0.53, p[2] * 0.52 - 0.03], 0.17);
    }
    both((s) => add(head, ball, pale, [s * 0.74, 0.05, 0.05], [0.2, 0.09, 0.07], [0, 0, -s * 0.35]));
  }

  const frog = species === 'frog';
  return both((s) => {
    const eye = new THREE.Group();
    eye.position.set(s * (frog ? 0.33 : 0.25), frog ? 0.5 : 0.05, frog ? 0.2 : 0.53);
    head.add(eye);
    if (frog) add(head, ball, skin, [s * 0.33, 0.46, 0.06], 0.2);
    const light = species === 'panda' || sheep;
    if (light) add(eye, ball, vinyl(0xffffff), [0, 0, 0.005], [0.085, 0.105, 0.045]);
    add(eye, ball, gloss(0x17141a), [0, 0, 0.02], light ? [0.06, 0.08, 0.045] : [0.075, 0.1, 0.05]);
    add(eye, ball, new THREE.MeshBasicMaterial({ color: 0xffffff }), [0.025, 0.04, 0.062], 0.018);
    return eye;
  });
}

export function buildFigure(lookId) {
  const look = LOOKS[lookId] ?? LOOKS.fox;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const { main, small } = dress(body, look);
  const arms = both((s) => {
    const arm = new THREE.Group();
    arm.position.set(s * 0.33, 1.24, 0);
    body.add(arm);
    const fat = look.outfit === 'puffer' ? 1.2 : 1;
    add(arm, lathe([[0.001, 0.08], [0.11, 0.04], [0.13, -0.1], [0.15, -0.42], [0.13, -0.5], [0.001, -0.5]]), main, [0, 0, 0], [fat, 1, fat]);
    add(arm, ball, vinyl(look.species === 'sheep' ? look.muzzle : look.fur), [0, -0.54, 0], 0.105);
    return arm;
  });
  const head = new THREE.Group();
  head.position.y = 1.86;
  body.add(head);
  const eyes = face(head, look);
  return { root, body, head, eyes, arms, rest: small ? 0.42 : 0.3 };
}
