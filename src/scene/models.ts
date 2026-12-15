import * as THREE from 'three';

/** Shared, matte, flat-shaded materials. Season/rank code recolors them in place. */
export function lambert(hex: string, extra: THREE.MeshLambertMaterialParameters = {}) {
  return new THREE.MeshLambertMaterial({ color: hex, flatShading: true, ...extra });
}

export type Materials = ReturnType<typeof createMaterials>;

export function createMaterials() {
  return {
    soil: lambert('#8a6444'),
    soilSide: lambert('#76593f'),
    soilDeep: lambert('#5a4534'),
    rock: lambert('#8d8478'),
    rockDark: lambert('#6c655d'),
    grass: lambert('#9cb36a'),
    grassDark: lambert('#86a058'),
    plot: lambert('#6b4b33'),
    trunk: lambert('#6e4d35'),
    auraTrunk: lambert('#7a5a44'),
    foliage: lambert('#d9822b'),
    foliage2: lambert('#c4572e'),
    auraLeaf: lambert('#d39a3a', { emissive: new THREE.Color('#000000') }),
    cropA: lambert('#d6a64e'),
    cropB: lambert('#d6a64e'),
    cropC: lambert('#f1d27a', { emissive: new THREE.Color('#6b4a10') }),
    wood: lambert('#9a6f4a'),
    woodDark: lambert('#6a4a33'),
    wall: lambert('#efe4cf'),
    roofRed: lambert('#a8513c'),
    roofSlate: lambert('#5d6378'),
    roofPurple: lambert('#6f5a96'),
    marble: lambert('#f3eee4'),
    gold: lambert('#d9b25c', { emissive: new THREE.Color('#3a2a08') }),
    barnRed: lambert('#a9473a'),
    trim: lambert('#f2ebde'),
    window: lambert('#f3d58c', { emissive: new THREE.Color('#5a4316') }),
    door: lambert('#5a3d2a'),
    snow: lambert('#f7fbff'),
    water: lambert('#7c99a3', { transparent: true, opacity: 0.92 }),
    fruit: lambert('#b83a2a'),
    blossomPink: lambert('#f2b8c6'),
    flowerWhite: lambert('#fbf6ec'),
    flowerYellow: lambert('#f3d36b'),
    cloud: lambert('#ffffff', { transparent: true, opacity: 0.92, emissive: new THREE.Color('#8a8798') }),
    stone: lambert('#cfc6b6'),
    path: lambert('#cfc6b6'),
    castle: lambert('#c8c0b2'),
    castleDark: lambert('#a49b8e'),
    banner: lambert('#5b3f8c'),
    bannerRed: lambert('#9e3030'),
    awning: lambert('#f2ebde'),
  };
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) geoCache.set(key, (g = make()));
  return g;
}

export const G = {
  ico: () => cached('ico', () => new THREE.IcosahedronGeometry(1, 0)),
  ico1: () => cached('ico1', () => new THREE.IcosahedronGeometry(1, 1)),
  dodeca: () => cached('dodeca', () => new THREE.DodecahedronGeometry(1, 0)),
  box: () => cached('box', () => new THREE.BoxGeometry(1, 1, 1)),
  cyl: (seg = 7) => cached(`cyl${seg}`, () => new THREE.CylinderGeometry(1, 1, 1, seg)),
  taper: (top: number, seg = 7) => cached(`taper${top}-${seg}`, () => new THREE.CylinderGeometry(top, 1, 1, seg).translate(0, 0.5, 0)),
  cone: (seg = 6) => cached(`cone${seg}`, () => new THREE.ConeGeometry(1, 1, seg).translate(0, 0.5, 0)),
  stalk: () => cached('stalk', () => new THREE.ConeGeometry(0.07, 0.42, 4).translate(0, 0.21, 0)),
  clump: () => cached('clump', () => new THREE.IcosahedronGeometry(0.1, 0).scale(1, 1.7, 1).translate(0, 0.15, 0)),
  tuft: () => cached('tuft', () => new THREE.ConeGeometry(0.09, 0.22, 4).translate(0, 0.11, 0)),
  petal: () => cached('petal', () => new THREE.IcosahedronGeometry(0.06, 0)),
};

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

export function place<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx): T {
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  return o;
}

/**
 * A gable roof from two slabs, with a snow layer on each slab that the season scales.
 * Origin at the eaves' centre.
 */
export function gableRoof(w: number, d: number, h: number, mat: THREE.Material, M: Materials, snowCaps: THREE.Object3D[]) {
  const g = new THREE.Group();
  const half = w / 2 + 0.06;
  const angle = Math.atan2(h, half);
  const len = Math.hypot(half, h);
  for (const side of [-1, 1]) {
    const slab = mesh(G.box(), mat);
    slab.scale.set(len, 0.07, d + 0.14);
    slab.position.set((side * half) / 2, h / 2, 0);
    slab.rotation.z = -side * angle;
    g.add(slab);
    const snow = mesh(G.box(), M.snow, false);
    snow.scale.set(len * 0.98, 0.07, d + 0.1);
    snow.position.set((side * half) / 2 + side * Math.sin(angle) * 0.06, h / 2 + Math.cos(angle) * 0.06, 0);
    snow.rotation.z = -side * angle;
    snow.userData.snowBase = 1;
    snowCaps.push(snow);
    g.add(snow);
  }
  return g;
}

/** A rounded low-poly canopy blob with an optional snow cap. */
export function canopy(mat: THREE.Material, M: Materials, snowCaps: THREE.Object3D[], seed = 0, detail = 0) {
  const g = new THREE.Group();
  const blob = mesh(detail ? G.ico1() : G.ico(), mat);
  blob.rotation.set(seed * 1.3, seed * 2.1, seed * 0.7);
  g.add(blob);
  const cap = mesh(G.ico(), M.snow, false);
  cap.position.y = detail ? 0.66 : 0.4;
  cap.scale.set(0.8, 0.45, 0.8);
  cap.rotation.y = seed;
  cap.userData.snowBase = 0.5;
  snowCaps.push(cap);
  g.add(cap);
  return g;
}

/** A soft radial sprite texture for glows and particles. */
export function radialTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 64) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.55)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Deterministic pseudo-random sequence for layout jitter. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
