// Weather: sky colours and falling snow or rain, for the home page and the office windows.
import * as THREE from 'three';

// sky top, sky bottom, ground, light colour, light strength
export const SKIES = {
  snow: ['#7f9cc4', '#e6edf5', '#f4f8ff', 0xeaf2ff, 1],
  rain: ['#38465a', '#8b99a9', '#5f6b78', 0xcfdcf0, 0.7],
  sun: ['#3f97dd', '#d4ecfb', '#8fb57c', 0xfff1d6, 1.15],
  sunset: ['#3d4b8c', '#f4a57c', '#a97c78', 0xffc9a0, 1],
  night: ['#0a1130', '#3a4778', '#39446a', 0xaebfff, 0.6],
};

export function sky(mode) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const g = c.getContext('2d');
  const [top, bottom] = SKIES[mode];
  const fade = g.createLinearGradient(0, 0, 0, 480);
  fade.addColorStop(0, top);
  fade.addColorStop(1, bottom);
  g.fillStyle = fade;
  g.fillRect(0, 0, 1024, 640);
  if (mode === 'night') {
    g.fillStyle = '#fff';
    for (let i = 0; i < 140; i++) { g.globalAlpha = 0.3 + (i % 7) / 10; g.fillRect((i * 397) % 1024, (i * 151) % 360, 1.6, 1.6); }
    g.globalAlpha = 1;
    g.fillStyle = '#f2efe0';
    g.beginPath(); g.arc(110, 105, 28, 0, 7); g.fill();
  } else if (mode === 'sun' || mode === 'sunset') {
    const [x, y] = mode === 'sun' ? [850, 90] : [820, 330];
    const glow = g.createRadialGradient(x, y, 0, x, y, 200);
    glow.addColorStop(0, '#fffbe8');
    glow.addColorStop(0.18, '#ffeeb4aa');
    glow.addColorStop(1, '#ffeeb400');
    g.fillStyle = glow;
    g.fillRect(0, 0, 1024, 640);
  }
  g.filter = 'blur(16px)'; // soft clouds
  g.fillStyle = mode === 'night' ? '#6d7bb022' : '#ffffff38';
  for (let i = 0; i < (mode === 'sun' ? 7 : 13); i++) { g.beginPath(); g.ellipse((i * 233) % 1024, 70 + (i * 67) % 250, 120 + (i % 3) * 50, 14 + (i % 4) * 7, 0, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function hills(mode) { // two ridges far behind the team
  const group = new THREE.Group();
  const [, bottom, ground] = SKIES[mode];
  [[-13, 5.2, 0.55, 11], [-9, 2.7, 0.25, 5]].forEach(([z, height, mix, seed]) => {
    const shape = new THREE.Shape().moveTo(-40, 0);
    for (let x = -40; x <= 40; x += 0.4) shape.lineTo(x, height * (0.45 + 0.3 * Math.sin(x * 0.31 + seed) + 0.2 * Math.sin(x * 0.83 + seed * 2) + 0.06 * Math.sin(x * 2.3)));
    shape.lineTo(40, 0);
    const color = new THREE.Color(ground).multiplyScalar(0.72).lerp(new THREE.Color(bottom), mix);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false }));
    m.position.z = z;
    group.add(m);
  });
  return group;
}

// Falling particles in a box [x, y, z, width, height, depth]; returns the object and its update.
export function fall(mode, [x, y, z, w, h, d], count) {
  const rain = mode === 'rain';
  const drops = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), z: Math.random(), v: 0.7 + Math.random() * 0.6, s: Math.random() * 7 }));
  const points = new Float32Array(count * (rain ? 6 : 3));
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(points, 3));
  const object = rain
    ? new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xdfeaf7, transparent: true, opacity: 0.45 }))
    : new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffffff, map: flake(), size: h > 5 ? 0.21 : 0.09, transparent: true, depthWrite: false, opacity: 0.95 }));
  object.frustumCulled = false;
  const speed = rain ? 9 : 0.75;
  const update = (t) => {
    drops.forEach((p, i) => {
      const down = ((p.y - (t * speed * p.v) / h) % 1 + 1) % 1;
      const px = x + ((p.x + (rain ? 0 : Math.sin(t * 0.6 + p.s) * 0.35 / w)) - 0.5) * w, py = y + down * h, pz = z + (p.z - 0.5) * d;
      if (rain) points.set([px, py, pz, px - 0.03, Math.max(y, py - 0.34), pz], i * 6);
      else points.set([px, py, pz], i * 3);
    });
    geometry.attributes.position.needsUpdate = true;
  };
  update(0);
  return { object, update };
}
let soft;
function flake() {
  if (soft) return soft;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const fade = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(0.5, '#fffc');
  fade.addColorStop(1, '#fff0');
  g.fillStyle = fade;
  g.fillRect(0, 0, 32, 32);
  return (soft = new THREE.CanvasTexture(c));
}
