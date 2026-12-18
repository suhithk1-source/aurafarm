import * as THREE from 'three';
import type { Season } from '../config';
import { farmState, rankAura, type FarmObjectId, type FarmState, type RankAura } from '../game/growth';
import { INK, PALETTES, copyPalette, lerpPalette, type Palette } from './palette';
import {
  G, canopy, createMaterials, gableRoof, mesh, place, radialTexture, seeded, type Materials,
} from './models';

export type WorldMode = 'landing' | 'descent' | 'play' | 'harvest';
export interface Insets { top: number; bottom: number; left: number; right: number }

/** A scalar spring: quick, slightly springy growth that never blocks anything. */
class Spring {
  v: number;
  vel = 0;
  constructor(public target = 0, v = target) {
    this.v = v;
  }
  step(dt: number, k: number, damp: number) {
    const a = (this.target - this.v) * k - this.vel * damp;
    this.vel += a * dt;
    this.v += this.vel * dt;
    if (Math.abs(this.target - this.v) < 1e-4 && Math.abs(this.vel) < 1e-4) {
      this.v = this.target;
      this.vel = 0;
    }
  }
  snap() {
    this.v = this.target;
    this.vel = 0;
  }
}

interface Part {
  obj: THREE.Object3D;
  spring: Spring;
  /** Delay (s) before the spring starts toward a new target — staggers rapid growth. */
  delay: number;
  pick?: FarmObjectId;
}

interface CropField {
  mesh: THREE.InstancedMesh;
  plot: THREE.Mesh;
  part: Part;
  spots: { x: number; z: number; h: number; d: number }[];
  growth: Spring;
}

const AZIMUTH = Math.PI / 4;
/** Layout in screen-aligned coords: u → right on screen, v → toward the viewer. */
const uv = (u: number, v: number): [number, number] => [(u + v) / Math.SQRT2, (v - u) / Math.SQRT2];
const ELEVATION = THREE.MathUtils.degToRad(32);
const withY = ([x, z]: [number, number]): [number, number, number] => [x, 0.02, z];
/** The farm parts standing for a farm state (keys of `World.parts`). */
export function activeParts(s: FarmState): string[] {
  const keys = ['tree'];
  for (let i = 1; i <= s.orchard; i++) keys.push(`orchard${i}`);
  if (s.house > 0) keys.push(`house${s.house}`);
  if (s.path) keys.push('path');
  if (s.barn >= 1) keys.push('barn');
  if (s.barn >= 2) keys.push('granary');
  if (s.windmill) keys.push('windmill');
  if (s.pond) keys.push('pond');
  if (s.islets) keys.push('islets');
  if (s.market) keys.push('market', 'cart');
  if (s.banners) for (let i = 0; i < 4; i++) keys.push(`banners${i}`);
  if (s.obelisks) for (let i = 0; i < 2; i++) keys.push(`obelisks${i}`);
  if (s.crops[0] > 0) keys.push('cropsA');
  if (s.crops[1] > 0) keys.push('cropsB');
  if (s.crops[2] > 0) keys.push('cropsC');
  return keys;
}
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const dampT = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);

/**
 * Baseline island radius by answers. The island is also widened, whenever needed, so every visible
 * part sits fully on it with a margin (see `World.radiusFor`).
 */
export const islandRadius = (n: number) => 2.3 + 3.25 * (1 - Math.exp(-n / 12)) + Math.min(0.6, Math.max(0, n - 40) * 0.04);
/** Clear ground kept between a part's footprint and the island's edge. */
const EDGE_MARGIN = 0.16;
/** Aura Tree height. */
const treeHeight = (n: number, bonus: number) => 0.55 + 3.3 * (1 - Math.exp(-n / 16)) + bonus * 0.06;
const canopyRadius = (n: number, bonus: number) => (n === 0 ? 0.16 : 0.32 + 1.2 * (1 - Math.exp(-n / 14)) + bonus * 0.025);

export class World {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  private M: Materials = createMaterials();
  private snowCaps: THREE.Object3D[] = [];
  private parts = new Map<string, Part>();
  /** Farthest reach of each part from the island centre, measured at full size. */
  private reach = new Map<string, number>();
  private footprints: { key: string; x: number; z: number; r: number }[] = [];
  private inscribed = 0.9;
  /** Loose stones on the bare soil; cleared once the meadow spreads. */
  private barrenStones: THREE.Object3D[] = [];
  private fields: CropField[] = [];
  private clock = new THREE.Clock();
  private raf = 0;
  private time = 0;
  private disposed = false;

  private hemi = new THREE.HemisphereLight('#fff', '#888', 1.2);
  private sun = new THREE.DirectionalLight('#fff', 2.5);
  private backdrop!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  private palette: Palette = copyPalette(PALETTES.fall());
  private targetPalette: Palette = PALETTES.fall();
  private paletteTau = 0.38;
  season: Season = 'fall';

  // Farm
  /** The physical farm: built by correct answers only. */
  state: FarmState = farmState(0);
  /**
   * The rank's aura (light, colour, atmosphere, celestial effects): none while playing, the
   * final percentile rank afterwards. It never changes what stands on the farm.
   */
  aura: RankAura = rankAura(0);
  /** Ascension animation when the rank is first revealed. */
  private ascendT = -1;
  private ascendPower = 0;
  private ascendEnv = 0;
  private island = new THREE.Group();
  private islandTop!: THREE.Mesh;
  private underside!: THREE.Mesh;
  private grassDisc!: THREE.Mesh;
  private R = new Spring(islandRadius(0));
  private floatAmt = new Spring(0);
  private tree = new THREE.Group();
  private trunk!: THREE.Mesh;
  private branches: THREE.Mesh[] = [];
  private blobs: { g: THREE.Group; ox: number; oy: number; oz: number; s: number; minN: number; sp: Spring }[] = [];
  private seedLeaves!: THREE.Group;
  private tH = new Spring(treeHeight(0, 0));
  private tC = new Spring(canopyRadius(0, 0));
  private gold = new Spring(0);
  private glow = new Spring(0);
  private auraLevel = new Spring(0);
  private celestial = new Spring(0);
  private glowSprite!: THREE.Sprite;
  private halo = new THREE.Group();
  private tufts!: THREE.InstancedMesh;
  private flowers: THREE.InstancedMesh[] = [];
  private fruitMeshes: THREE.Mesh[] = [];
  private windmillBlades = new THREE.Group();
  private islets = new THREE.Group();
  /** Flag cloths that sway in the wind. */
  private flags: THREE.Object3D[] = [];
  /** Rank set pieces that need per-frame animation. */
  private rim!: THREE.Mesh;
  private rimAmt = new Spring(0);
  private beam!: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  private beamAmt = new Spring(0);
  private orbs = new THREE.Group();
  private orbAmt = new Spring(0);
  private crown = new THREE.Group();
  private crownAmt = new Spring(0);
  private sigil!: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private sigilAmt = new Spring(0);
  private shock!: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private shockT = -1;
  private shockPower = 0;
  private clouds: { obj: THREE.Object3D; base: THREE.Vector3; speed: number; minLevel: number; s: Spring }[] = [];
  private descentClouds = new THREE.Group();
  private planet = new THREE.Group();
  private weather: { pts: THREE.Points; vel: Float32Array; kind: 'leaves' | 'flakes' | 'pollen' | 'motes' }[] = [];
  private auraMotes!: THREE.Points;

  // Camera
  private mode: WorldMode = 'landing';
  private insets: Insets = { top: 0, bottom: 0, left: 0, right: 0 };
  private viewH = new Spring(14);
  private centerY = new Spring(3);
  private az = new Spring(AZIMUTH);
  private el = new Spring(ELEVATION);
  private zoom = new Spring(1);
  private descent: { t0: number; dur: number; from: number; done: () => void; stepTimer: number } | null = null;
  private reduced: boolean;
  private quality: 'high' | 'low';
  private pixelRatioCap: number;
  private frameTimes: number[] = [];

  constructor(private host: HTMLElement, opts: { reducedMotion: boolean; quality: 'high' | 'low' }) {
    this.reduced = opts.reducedMotion;
    this.quality = opts.quality;
    this.pixelRatioCap = opts.quality === 'high' ? 2 : 1;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.pixelRatioCap));
    this.renderer.shadowMap.enabled = opts.quality === 'high';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.className = 'world';
    this.renderer.domElement.setAttribute('aria-label', 'Your miniature aura farm');
    this.renderer.domElement.setAttribute('role', 'img');
    host.appendChild(this.renderer.domElement);

    this.buildLights();
    this.buildBackdrop();
    this.buildIsland();
    this.buildTree();
    this.buildFarm();
    this.measureParts();
    this.buildSky();
    this.buildWeather();
    this.setFarm(12, false); // landing showcase
    this.resize();
    this.loop();
  }

  /* ───────────────────────────── construction ───────────────────────────── */

  private buildLights() {
    this.scene.add(this.hemi);
    this.sun.position.set(-6, 12, 9);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -11; sc.right = 11; sc.top = 11; sc.bottom = -11; sc.near = 1; sc.far = 50;
    this.sun.shadow.bias = -0.0015;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);
  }

  private buildBackdrop() {
    const mat = new THREE.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      uniforms: {
        top: { value: new THREE.Color() },
        bottom: { value: new THREE.Color() },
        stars: { value: 0 },
        time: { value: 0 },
        aspect: { value: 1 },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
      fragmentShader: `
        varying vec2 vUv; uniform vec3 top; uniform vec3 bottom; uniform float stars; uniform float time; uniform float aspect;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        void main(){
          vec3 col = mix(bottom, top, smoothstep(0.05, 1.0, vUv.y));
          if (stars > 0.001) {
            vec2 p = vec2(vUv.x * aspect, vUv.y) * 70.0;
            vec2 id = floor(p); vec2 f = fract(p) - 0.5;
            float h = hash(id); float h2 = hash(id + 7.13);
            float d = length(f - (vec2(h, h2) - 0.5) * 0.6);
            float tw = 0.65 + 0.35 * sin(time * (0.8 + h2 * 1.4) + h * 50.0);
            float s = step(0.955, h) * smoothstep(0.09 + h2 * 0.05, 0.0, d) * tw;
            col += s * stars * smoothstep(0.15, 0.85, vUv.y) * vec3(1.0, 0.94, 0.82);
          }
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.backdrop.frustumCulled = false;
    this.backdrop.renderOrder = -10;
    this.scene.add(this.backdrop);
  }

  private buildIsland() {
    const M = this.M;
    const seg = 11;
    // Slightly irregular low-poly plinth, built at unit radius and scaled by R.
    const top = new THREE.CylinderGeometry(1, 0.985, 0.16, seg, 1);
    const jitter = (g: THREE.BufferGeometry, amt: number) => {
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const a = Math.atan2(z, x);
        const r = 1 + Math.sin(a * 3 + 1.3) * amt + Math.sin(a * 5 + 0.4) * amt * 0.6;
        pos.setX(i, x * r);
        pos.setZ(i, z * r);
      }
      g.computeVertexNormals();
      return g;
    };
    this.islandTop = mesh(jitter(top, 0.035), M.soil);
    this.islandTop.position.y = -0.08;
    this.islandTop.castShadow = false;
    const side = mesh(jitter(new THREE.CylinderGeometry(0.985, 0.93, 0.55, seg, 1), 0.035), M.soilSide);
    side.position.y = -0.435;
    const side2 = mesh(jitter(new THREE.CylinderGeometry(0.93, 0.84, 0.32, seg, 1), 0.035), M.soilDeep);
    side2.position.y = -0.87;
    this.underside = mesh(jitter(new THREE.ConeGeometry(0.84, 1, seg, 2).rotateX(Math.PI).translate(0, -0.5, 0), 0.05), M.rockDark);
    this.underside.position.y = -1.03;
    this.underside.scale.y = 0.001;
    this.grassDisc = mesh(jitter(new THREE.CylinderGeometry(1, 1, 0.04, seg, 1), 0.035), M.grass);
    this.grassDisc.position.y = 0.01;
    this.grassDisc.castShadow = false;
    const scaled = new THREE.Group();
    scaled.add(this.islandTop, side, side2, this.underside);
    scaled.name = 'plinth';
    this.island.add(scaled, this.grassDisc);
    this.scene.add(this.island);

    // Barren details: a few stones.
    const rnd = seeded(7);
    for (let i = 0; i < 5; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 1.0 + rnd() * 0.95;
      const s = mesh(G.dodeca(), i % 2 ? M.rock : M.rockDark);
      this.barrenStones.push(s);
      place(s, Math.cos(a) * r, 0.02, Math.sin(a) * r, 0.08 + rnd() * 0.08, 0.06 + rnd() * 0.05, 0.09 + rnd() * 0.07);
      this.island.add(s);
    }

    // Grass tufts (instanced) scattered over the meadow.
    const count = 36;
    this.tufts = new THREE.InstancedMesh(G.tuft(), M.grassDark, count);
    this.tufts.castShadow = false;
    this.tufts.userData.spots = Array.from({ length: count }, () => {
      const a = rnd() * Math.PI * 2;
      return { a, r: 0.6 + Math.sqrt(rnd()) * 5.6, s: 0.6 + rnd() * 0.8 };
    });
    this.island.add(this.tufts);

    // Spring flowers (three colours).
    for (const m of [M.blossomPink, M.flowerWhite, M.flowerYellow]) {
      const inst = new THREE.InstancedMesh(G.petal(), m, 22);
      inst.castShadow = false;
      inst.userData.spots = Array.from({ length: 22 }, () => {
        const a = rnd() * Math.PI * 2;
        return { a, r: 0.8 + Math.sqrt(rnd()) * 5.4, s: 0.7 + rnd() * 0.7 };
      });
      this.flowers.push(inst);
      this.island.add(inst);
    }
  }

  private buildTree() {
    const M = this.M;
    const [tx, tz] = uv(0, -0.3);
    this.tree.position.set(tx, 0.02, tz);
    this.trunk = mesh(G.taper(0.55), M.auraTrunk);
    this.tree.add(this.trunk);
    // Branches (appear as the tree matures).
    const bDefs = [
      { y: 0.62, rz: 0.75, ry: 0.3 },
      { y: 0.7, rz: -0.7, ry: 2.4 },
      { y: 0.55, rz: 0.8, ry: 4.2 },
      { y: 0.78, rz: -0.6, ry: 5.4 },
    ];
    for (const b of bDefs) {
      const br = mesh(G.taper(0.45, 5), M.auraTrunk);
      br.userData = b;
      this.branches.push(br);
      this.tree.add(br);
    }
    // Canopy blobs: offsets in canopy-radius units.
    const defs = [
      { ox: 0, oy: 0.15, oz: 0, s: 1, minN: 1 },
      { ox: 0.72, oy: -0.18, oz: 0.25, s: 0.72, minN: 5 },
      { ox: -0.68, oy: -0.12, oz: 0.3, s: 0.7, minN: 9 },
      { ox: 0.1, oy: -0.22, oz: -0.72, s: 0.74, minN: 13 },
      { ox: 0.05, oy: 0.62, oz: 0.05, s: 0.66, minN: 18 },
      { ox: -0.5, oy: 0.35, oz: -0.45, s: 0.55, minN: 25 },
      { ox: 0.55, oy: 0.4, oz: -0.35, s: 0.55, minN: 32 },
    ];
    defs.forEach((d, i) => {
      const g = canopy(M.auraLeaf, M, this.snowCaps, i * 0.9, 1);
      this.tree.add(g);
      this.blobs.push({ g, ...d, sp: new Spring(0) });
    });
    // Seedling leaves for the barren start.
    this.seedLeaves = new THREE.Group();
    for (const s of [-1, 1]) {
      const leaf = mesh(G.ico(), M.auraLeaf);
      leaf.scale.set(0.17, 0.05, 0.1);
      leaf.position.set(s * 0.13, 0, 0);
      leaf.rotation.z = s * 0.45;
      this.seedLeaves.add(leaf);
    }
    this.tree.add(this.seedLeaves);
    // Aura glow and halo.
    const glowMat = new THREE.SpriteMaterial({
      map: radialTexture('rgba(255,236,170,1)', 'rgba(255,220,150,0)'),
      color: INK.goldBright.clone(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0,
    });
    this.glowSprite = new THREE.Sprite(glowMat);
    this.glowSprite.renderOrder = 5;
    this.tree.add(this.glowSprite);
    for (const [i, color] of [[0, '#f1d27a'], [1, '#b9a3e3']] as const) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1, 0.018, 5, 64),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }),
      );
      ring.rotation.x = Math.PI / 2 + (i ? 0.5 : -0.25);
      ring.rotation.y = i ? 0.4 : -0.2;
      this.halo.add(ring);
    }
    this.halo.scale.setScalar(0.001);
    this.tree.add(this.halo);
    this.island.add(this.tree);
    this.register('tree', this.tree, 1, 'tree');
  }

  /** Register a growable part; it pops in/out by scaling. */
  private register(key: string, obj: THREE.Object3D, initial = 0, pick?: FarmObjectId) {
    const p: Part = { obj, spring: new Spring(initial), delay: 0, pick };
    obj.userData.farmId = pick;
    this.parts.set(key, p);
    return p;
  }

  private orchardTree(seed: number) {
    const M = this.M;
    const g = new THREE.Group();
    const trunk = mesh(G.taper(0.6, 6), M.trunk);
    trunk.scale.set(0.09, 0.55, 0.09);
    g.add(trunk);
    const c1 = canopy(M.foliage, M, this.snowCaps, seed);
    c1.position.set(0, 0.82, 0);
    c1.scale.set(0.46, 0.42, 0.46);
    const c2 = canopy(M.foliage2, M, this.snowCaps, seed + 3);
    c2.position.set(0.2, 0.66, 0.12);
    c2.scale.set(0.3, 0.28, 0.3);
    g.add(c1, c2);
    const rnd = seeded(seed * 97 + 3);
    for (let i = 0; i < 5; i++) {
      const f = mesh(G.ico(), M.fruit, false);
      const a = rnd() * Math.PI * 2;
      const y = 0.65 + rnd() * 0.35;
      f.position.set(Math.cos(a) * 0.4, y, Math.sin(a) * 0.4);
      f.scale.setScalar(0.055);
      this.fruitMeshes.push(f);
      g.add(f);
    }
    return g;
  }

  private buildFarm() {
    const M = this.M;
    // Orchard.
    const orchardSpots: [number, number, number][] = [
      [-1.5, -0.4, 1], [1.2, -2.2, 1.05], [-1.1, -2.5, 0.95], [2.2, -2.65, 1.0], [-3.15, -0.45, 1.15],
    ];
    orchardSpots.forEach(([u, v, s], i) => {
      const [x, z] = uv(u, v);
      const t = this.orchardTree(i + 1);
      place(t, x, 0.02, z, s);
      t.rotation.y = i * 1.7;
      this.island.add(t);
      this.register(`orchard${i + 1}`, t, 0, `orchard${i + 1}` as FarmObjectId);
    });

    // Crop fields.
    const fieldDefs: { x: number; z: number; w: number; d: number; rows: number; cols: number; mat: THREE.Material; ry: number }[] = [
      { x: uv(1.6, 0.7)[0], z: uv(1.6, 0.7)[1], w: 1.7, d: 1.25, rows: 4, cols: 8, mat: M.cropA, ry: 0 },
      { x: uv(0.1, 2.3)[0], z: uv(0.1, 2.3)[1], w: 1.5, d: 1.1, rows: 4, cols: 7, mat: M.cropB, ry: 0 },
    ];
    fieldDefs.forEach((f, i) => this.makeField(f, this.island, i === 0 ? 'cropsA' : 'cropsB'));

    // Homestead (four tiers at one spot).
    const home = new THREE.Group();
    place(home, ...withY(uv(-2.6, 1.3)));
    home.rotation.y = Math.PI / 4;
    this.island.add(home);
    const tiers = [this.shack(), this.farmhouse(), this.keep(), this.palace(), this.citadel()];
    tiers.forEach((t, i) => {
      home.add(t);
      this.register(`house${i + 1}`, t, 0, 'house');
    });

    // Path stones from the house to the tree.
    const path = new THREE.Group();
    const rnd = seeded(11);
    // From the farmhouse door to the tree; the first stones sit under the larger keeps and are hidden then.
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const s = mesh(G.cyl(6), M.path, false);
      const [px, pz] = uv(-1.85 + t * 1.42 + (rnd() - 0.5) * 0.08, 1.14 - t * 0.99 + (rnd() - 0.5) * 0.08);
      s.userData.underKeep = i < 4;
      place(s, px, 0.03, pz, 0.13 + rnd() * 0.04, 0.03, 0.11 + rnd() * 0.04);
      s.rotation.y = rnd() * 3;
      path.add(s);
    }
    this.island.add(path);
    this.register('path', path, 0, 'house');

    // Barn and granary.
    const barn = this.barn();
    place(barn, ...withY(uv(2.45, -1.45)));
    barn.rotation.y = Math.PI / 4 + Math.PI / 2;
    this.island.add(barn);
    this.register('barn', barn, 0, 'barn');
    const silo = new THREE.Group();
    const body = mesh(G.cyl(10), M.trim);
    place(body, 0, 0.75, 0, 0.3, 1.5, 0.3);
    const dome = mesh(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), M.gold);
    place(dome, 0, 1.5, 0, 0.31);
    const band = mesh(G.cyl(10), M.barnRed);
    place(band, 0, 1.1, 0, 0.315, 0.08, 0.315);
    const siloSnow = mesh(new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 3), M.snow, false);
    place(siloSnow, 0, 1.52, 0, 0.32);
    siloSnow.userData.snowBase = 0.32;
    this.snowCaps.push(siloSnow);
    silo.add(body, dome, band, siloSnow);
    place(silo, ...withY(uv(3.45, -0.7)));
    this.island.add(silo);
    this.register('granary', silo, 0, 'barn');

    // Windmill.
    const wm = new THREE.Group();
    const tower = mesh(G.taper(0.6, 8), M.wall);
    tower.scale.set(0.36, 1.55, 0.36);
    const cap = mesh(G.cone(8), M.roofRed);
    place(cap, 0, 1.5, 0, 0.3, 0.42, 0.3);
    const capSnow = mesh(G.cone(8), M.snow, false);
    place(capSnow, 0, 1.68, 0, 0.24, 0.26, 0.24);
    capSnow.userData.snowBase = 0.26;
    this.snowCaps.push(capSnow);
    const door = mesh(G.box(), M.door, false);
    place(door, 0, 0.18, 0.33, 0.14, 0.3, 0.05);
    this.windmillBlades.position.set(0, 1.35, 0.33);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;
      const blade = mesh(G.box(), M.trim);
      place(blade, 0, 0.42, 0, 0.13, 0.78, 0.02);
      const spar = mesh(G.box(), M.woodDark);
      place(spar, -0.04, 0.42, 0.015, 0.025, 0.86, 0.02);
      arm.add(blade, spar);
      this.windmillBlades.add(arm);
    }
    const hub = mesh(G.cyl(6), M.woodDark);
    hub.rotation.x = Math.PI / 2;
    place(hub, 0, 1.35, 0.32, 0.06, 0.08, 0.06);
    wm.add(tower, cap, capSnow, door, hub, this.windmillBlades);
    place(wm, ...withY(uv(-2.7, -1.9)));
    wm.rotation.y = Math.PI / 4;
    this.island.add(wm);
    this.register('windmill', wm, 0, 'windmill');

    // Pond.
    const pond = new THREE.Group();
    const water = mesh(G.cyl(9), M.water, false);
    place(water, 0, 0.035, 0, 0.64, 0.03, 0.45);
    pond.add(water);
    const rr = seeded(5);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rr() * 0.4;
      const s = mesh(G.dodeca(), i % 2 ? M.rock : M.stone);
      place(s, Math.cos(a) * 0.7, 0.04, Math.sin(a) * 0.5, 0.09 + rr() * 0.05, 0.06, 0.08 + rr() * 0.05);
      pond.add(s);
    }
    place(pond, ...withY(uv(2.6, 2.05)));
    this.island.add(pond);
    this.register('pond', pond, 0, 'pond');

    // Floating islets (Messiah+).
    this.buildIslets();
    this.buildRankPieces();

  }

  private makeField(
    f: { x: number; z: number; w: number; d: number; rows: number; cols: number; mat: THREE.Material; ry: number },
    parent: THREE.Object3D,
    id: FarmObjectId,
  ) {
    const g = new THREE.Group();
    place(g, f.x, 0.02, f.z);
    g.rotation.y = f.ry;
    const plot = mesh(G.box(), this.M.plot, false);
    place(plot, 0, 0.025, 0, f.w, 0.05, f.d);
    g.add(plot);
    const count = f.rows * f.cols;
    const inst = new THREE.InstancedMesh(G.clump(), f.mat, count);
    inst.castShadow = this.quality === 'high';
    const rnd = seeded(f.rows * 31 + f.cols);
    const spots = [];
    for (let r = 0; r < f.rows; r++) {
      for (let c = 0; c < f.cols; c++) {
        spots.push({
          x: (c / (f.cols - 1) - 0.5) * (f.w - 0.22) + (rnd() - 0.5) * 0.03,
          z: (r / (f.rows - 1) - 0.5) * (f.d - 0.22),
          h: 0.8 + rnd() * 0.45,
          d: (r * f.cols + c) / count,
        });
      }
    }
    g.add(inst);
    parent.add(g);
    const part = this.register(id, g, 0, id);
    this.fields.push({ mesh: inst, plot, part, spots, growth: new Spring(0) });
  }

  private shack() {
    const M = this.M;
    const g = new THREE.Group();
    const body = mesh(G.box(), M.wood);
    place(body, 0, 0.24, 0, 0.62, 0.48, 0.5);
    const roof = gableRoof(0.62, 0.5, 0.22, M.woodDark, M, this.snowCaps);
    roof.position.y = 0.48;
    const door = mesh(G.box(), M.door, false);
    place(door, 0.1, 0.16, 0.26, 0.15, 0.3, 0.02);
    const plank = mesh(G.box(), M.woodDark, false);
    place(plank, -0.15, 0.3, 0.255, 0.18, 0.04, 0.02);
    g.add(body, roof, door, plank);
    return g;
  }

  private houseWindows(g: THREE.Group, xs: number[], y: number, z: number, w = 0.14, h = 0.14) {
    for (const x of xs) {
      const win = mesh(G.box(), this.M.window, false);
      place(win, x, y, z, w, h, 0.02);
      g.add(win);
    }
  }

  private farmhouse() {
    const M = this.M;
    const g = new THREE.Group();
    const body = mesh(G.box(), M.wall);
    place(body, 0, 0.34, 0, 1.0, 0.68, 0.72);
    const roof = gableRoof(1.0, 0.72, 0.4, M.roofRed, M, this.snowCaps);
    roof.position.y = 0.68;
    const chimney = mesh(G.box(), M.roofRed);
    place(chimney, 0.28, 1.0, -0.12, 0.12, 0.32, 0.12);
    const door = mesh(G.box(), M.door, false);
    place(door, 0, 0.17, 0.365, 0.17, 0.34, 0.02);
    this.houseWindows(g, [-0.3, 0.3], 0.42, 0.365);
    const porch = mesh(G.box(), M.woodDark, false);
    place(porch, 0, 0.025, 0.46, 0.5, 0.05, 0.2);
    g.add(body, roof, chimney, door, porch);
    return g;
  }

  private manor() {
    const M = this.M;
    const g = new THREE.Group();
    const body = mesh(G.box(), M.wall);
    place(body, 0, 0.5, 0, 1.25, 1.0, 0.85);
    const roof = gableRoof(1.25, 0.85, 0.48, M.roofSlate, M, this.snowCaps);
    roof.position.y = 1.0;
    for (const s of [-1, 1]) {
      const wing = mesh(G.box(), M.wall);
      place(wing, s * 0.92, 0.3, 0.05, 0.6, 0.6, 0.7);
      const wr = gableRoof(0.6, 0.7, 0.28, M.roofSlate, M, this.snowCaps);
      wr.position.set(s * 0.92, 0.6, 0.05);
      g.add(wing, wr);
      this.houseWindows(g, [s * 0.92], 0.34, 0.41);
    }
    for (const x of [-0.18, 0.18]) {
      const col = mesh(G.cyl(6), M.trim);
      place(col, x, 0.3, 0.5, 0.045, 0.6, 0.045);
      g.add(col);
    }
    const pediment = mesh(G.box(), M.trim);
    place(pediment, 0, 0.62, 0.5, 0.5, 0.06, 0.16);
    const door = mesh(G.box(), M.door, false);
    place(door, 0, 0.18, 0.43, 0.2, 0.36, 0.02);
    this.houseWindows(g, [-0.4, 0.4], 0.38, 0.43);
    this.houseWindows(g, [-0.4, 0, 0.4], 0.75, 0.43, 0.13, 0.12);
    g.add(body, roof, pediment, door);
    return g;
  }

  private palace() {
    const M = this.M;
    const g = new THREE.Group();
    const base = mesh(G.box(), M.marble);
    place(base, 0, 0.07, 0, 2.1, 0.14, 1.15);
    const body = mesh(G.box(), M.marble);
    place(body, 0, 0.6, 0, 1.3, 0.95, 0.85);
    const dome = mesh(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.gold);
    place(dome, 0, 1.07, 0, 0.42);
    const drum = mesh(G.cyl(12), M.marble);
    place(drum, 0, 1.12, 0, 0.36, 0.14, 0.36);
    dome.position.y = 1.18;
    const spire = mesh(G.cone(6), M.gold);
    place(spire, 0, 1.58, 0, 0.05, 0.32, 0.05);
    const domeSnow = mesh(new THREE.SphereGeometry(1, 12, 4, 0, Math.PI * 2, 0, Math.PI / 3.2), M.snow, false);
    place(domeSnow, 0, 1.2, 0, 0.43);
    domeSnow.userData.snowBase = 0.43;
    this.snowCaps.push(domeSnow);
    g.add(base, body, drum, dome, spire, domeSnow);
    for (const s of [-1, 1]) {
      const tower = mesh(G.cyl(8), M.marble);
      place(tower, s * 0.85, 0.75, 0.05, 0.22, 1.5, 0.22);
      const roof = mesh(G.cone(8), M.roofPurple);
      place(roof, s * 0.85, 1.5, 0.05, 0.27, 0.55, 0.27);
      const tip = mesh(G.ico(), M.gold, false);
      place(tip, s * 0.85, 2.08, 0.05, 0.05);
      const rs = mesh(G.cone(8), M.snow, false);
      place(rs, s * 0.85, 1.72, 0.05, 0.2, 0.24, 0.2);
      rs.userData.snowBase = 0.24;
      this.snowCaps.push(rs);
      g.add(tower, roof, tip, rs);
      this.houseWindows(g, [s * 0.85], 1.0, 0.27, 0.08, 0.16);
    }
    for (const x of [-0.42, -0.14, 0.14, 0.42]) {
      const col = mesh(G.cyl(6), M.marble);
      place(col, x, 0.5, 0.5, 0.045, 0.75, 0.045);
      g.add(col);
    }
    const lintel = mesh(G.box(), M.gold);
    place(lintel, 0, 0.9, 0.5, 1.05, 0.06, 0.14);
    const door = mesh(G.box(), M.gold, false);
    place(door, 0, 0.32, 0.43, 0.2, 0.38, 0.02);
    g.add(lintel, door);
    // Imperial banners on the towers.
    for (const sx of [-1, 1]) {
      const f = this.flag(0.42, M.bannerRed, 0.32, 0.18, M.gold);
      f.position.set(sx * 0.85, 2.1, 0.05);
      g.add(f);
    }
    g.scale.setScalar(1.12);
    const wrap = new THREE.Group();
    wrap.add(g);
    return wrap;
  }


  /** A flag on a pole; the cloth sways. Origin at the pole's foot. */
  private flag(h: number, cloth: THREE.Material, w = 0.3, ch = 0.18, poleMat: THREE.Material = this.M.woodDark) {
    const g = new THREE.Group();
    const pole = mesh(G.cyl(5), poleMat, false);
    place(pole, 0, h / 2, 0, 0.018, h, 0.018);
    const tip = mesh(G.ico(), this.M.gold, false);
    place(tip, 0, h + 0.02, 0, 0.035);
    const pivot = new THREE.Group();
    pivot.position.y = h - ch / 2 - 0.02;
    const c = mesh(G.box(), cloth, false);
    place(c, w / 2, 0, 0, w, ch, 0.015);
    pivot.add(c);
    pivot.userData.phase = this.flags.length * 1.3;
    this.flags.push(pivot);
    g.add(pole, tip, pivot);
    return g;
  }

  /** A hanging banner on a T-pole (Lord rank). */
  private bannerPole(h = 1.35) {
    const M = this.M;
    const g = new THREE.Group();
    const pole = mesh(G.cyl(6), M.woodDark);
    place(pole, 0, h / 2, 0, 0.03, h, 0.03);
    const bar = mesh(G.box(), M.woodDark, false);
    place(bar, 0, h - 0.06, 0, 0.36, 0.03, 0.03);
    const finial = mesh(G.ico(), M.gold, false);
    place(finial, 0, h + 0.04, 0, 0.05);
    const pivot = new THREE.Group();
    pivot.position.y = h - 0.08;
    const cloth = mesh(G.box(), M.banner, false);
    place(cloth, 0, -0.27, 0.02, 0.3, 0.52, 0.02);
    const stripe = mesh(G.box(), M.gold, false);
    place(stripe, 0, -0.5, 0.032, 0.3, 0.05, 0.01);
    const crest = mesh(G.ico(), M.gold, false);
    place(crest, 0, -0.24, 0.035, 0.06);
    pivot.add(cloth, stripe, crest);
    pivot.userData.phase = this.flags.length * 1.7;
    pivot.userData.hang = true;
    this.flags.push(pivot);
    g.add(pole, bar, finial, pivot);
    return g;
  }

  /** Crenellations along the top edge of a box of width w and depth d. */
  private merlons(g: THREE.Group, w: number, d: number, y: number, mat: THREE.Material, cx = 0, cz = 0) {
    const step = 0.16;
    for (let x = -w / 2 + 0.06; x <= w / 2 - 0.05; x += step) {
      for (const z of [-d / 2, d / 2]) {
        const m = mesh(G.box(), mat, false);
        place(m, cx + x, y + 0.05, cz + z, 0.08, 0.1, 0.07);
        g.add(m);
      }
    }
    for (let z = -d / 2 + 0.06 + step; z <= d / 2 - 0.05 - step * 0.5; z += step) {
      for (const x of [-w / 2, w / 2]) {
        const m = mesh(G.box(), mat, false);
        place(m, cx + x, y + 0.05, cz + z, 0.07, 0.1, 0.08);
        g.add(m);
      }
    }
  }

  /** Aura Lord: a stone keep with round towers, a gatehouse and banners. */
  private keep() {
    const M = this.M;
    const g = new THREE.Group();
    const court = mesh(G.box(), M.castleDark);
    place(court, 0, 0.04, 0.05, 2.15, 0.08, 1.35);
    const keep = mesh(G.box(), M.castle);
    place(keep, 0, 0.7, -0.1, 0.92, 1.4, 0.8);
    this.merlons(g, 0.92, 0.8, 1.4, M.castle, 0, -0.1);
    const roof = mesh(G.box(), M.castleDark, false);
    place(roof, 0, 1.4, -0.1, 0.84, 0.02, 0.72);
    g.add(court, keep, roof);
    // Curtain wall in front, with a gate.
    for (const s of [-1, 1]) {
      const wall = mesh(G.box(), M.castle);
      place(wall, s * 0.52, 0.3, 0.55, 0.6, 0.6, 0.16);
      g.add(wall);
      this.merlons(g, 0.6, 0.16, 0.6, M.castle, s * 0.52, 0.55);
    }
    const gate = mesh(G.box(), M.castle);
    place(gate, 0, 0.42, 0.55, 0.46, 0.84, 0.26);
    this.merlons(g, 0.46, 0.26, 0.84, M.castle, 0, 0.55);
    const arch = mesh(G.box(), M.door, false);
    place(arch, 0, 0.22, 0.685, 0.22, 0.4, 0.02);
    const archTop = mesh(G.cyl(8), M.door, false);
    archTop.rotation.x = Math.PI / 2;
    place(archTop, 0, 0.42, 0.685, 0.11, 0.02, 0.11);
    const gateTrim = mesh(G.box(), M.gold, false);
    place(gateTrim, 0, 0.7, 0.685, 0.3, 0.05, 0.02);
    g.add(gate, arch, archTop, gateTrim);
    // Banners down the keep's front.
    for (const x of [-0.24, 0.24]) {
      const b = mesh(G.box(), M.banner, false);
      place(b, x, 1.05, 0.305, 0.18, 0.5, 0.02);
      const bs = mesh(G.box(), M.gold, false);
      place(bs, x, 0.83, 0.315, 0.18, 0.05, 0.01);
      const crest = mesh(G.ico(), M.gold, false);
      place(crest, x, 1.12, 0.32, 0.045);
      g.add(b, bs, crest);
    }
    this.houseWindows(g, [-0.24, 0.24], 0.55, 0.305, 0.08, 0.14);
    // Round towers with slate cones and flags.
    for (const s of [-1, 1]) {
      const tower = mesh(G.cyl(9), M.castle);
      place(tower, s * 0.86, 0.85, 0.5, 0.24, 1.7, 0.24);
      const ring = mesh(G.cyl(9), M.castleDark, false);
      place(ring, s * 0.86, 1.72, 0.5, 0.28, 0.06, 0.28);
      const cone = mesh(G.cone(9), M.roofSlate);
      place(cone, s * 0.86, 1.74, 0.5, 0.29, 0.6, 0.29);
      const cs = mesh(G.cone(9), M.snow, false);
      place(cs, s * 0.86, 1.98, 0.5, 0.2, 0.36, 0.2);
      cs.userData.snowBase = 0.36;
      this.snowCaps.push(cs);
      const f = this.flag(0.45, s < 0 ? M.banner : M.bannerRed);
      f.position.set(s * 0.86, 2.3, 0.5);
      g.add(tower, ring, cone, cs, f);
      this.houseWindows(g, [s * 0.86], 1.1, 0.745, 0.07, 0.15);
    }
    // A tall banner flag atop the keep.
    const top = this.flag(0.7, M.banner, 0.42, 0.24);
    top.position.set(0, 1.42, -0.1);
    g.add(top);
    const wrap = new THREE.Group();
    wrap.add(g);
    g.scale.setScalar(1.05);
    return wrap;
  }

  /** The Chosen One: the palace, ascended — a central spire, gold minarets and a floating star. */
  private citadel() {
    const M = this.M;
    const wrap = this.palace();
    const g = wrap.children[0] as THREE.Group;
    const spire = mesh(G.taper(0.45, 10), M.marble);
    place(spire, 0, 1.25, -0.15, 0.24, 1.9, 0.24);
    const band = mesh(G.cyl(10), M.gold, false);
    place(band, 0, 2.15, -0.15, 0.2, 0.08, 0.2);
    const cap = mesh(G.cone(10), M.gold);
    place(cap, 0, 3.12, -0.15, 0.12, 0.7, 0.12);
    const star = mesh(G.ico1(), M.gold, false);
    place(star, 0, 4.05, -0.15, 0.14);
    star.userData.spin = true;
    g.add(spire, band, cap, star);
    for (const [x, z] of [[-1.0, -0.4], [1.0, -0.4], [-1.0, 0.5], [1.0, 0.5]]) {
      const m = mesh(G.cyl(8), M.marble);
      place(m, x, 0.6, z, 0.13, 1.2, 0.13);
      const d = mesh(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), M.gold);
      place(d, x, 1.2, z, 0.15);
      const tip = mesh(G.cone(6), M.gold, false);
      place(tip, x, 1.32, z, 0.035, 0.22, 0.035);
      g.add(m, d, tip);
    }
    const stair = mesh(G.box(), M.gold, false);
    place(stair, 0, 0.1, 0.72, 0.5, 0.06, 0.25);
    g.add(stair);
    return wrap;
  }

  /** Aura Merchant: a striped market stall with crates and a cart. */
  private market() {
    const M = this.M;
    const g = new THREE.Group();
    const counter = mesh(G.box(), M.wood);
    place(counter, 0, 0.18, 0.1, 0.82, 0.36, 0.32);
    const top = mesh(G.box(), M.woodDark, false);
    place(top, 0, 0.37, 0.1, 0.88, 0.04, 0.38);
    g.add(counter, top);
    for (const [x, z] of [[-0.4, -0.12], [0.4, -0.12], [-0.4, 0.3], [0.4, 0.3]]) {
      const post = mesh(G.box(), M.woodDark, false);
      place(post, x, 0.42, z, 0.04, 0.84, 0.04);
      g.add(post);
    }
    for (let i = 0; i < 6; i++) {
      const slat = mesh(G.box(), i % 2 ? M.awning : M.bannerRed, false);
      place(slat, -0.44 + i * 0.176 + 0.088, 0.9, 0.1, 0.176, 0.035, 0.62);
      slat.rotation.x = -0.32;
      g.add(slat);
    }
    const rnd = seeded(23);
    for (let i = 0; i < 7; i++) {
      const goods = mesh(G.ico(), i % 3 === 0 ? M.gold : i % 3 === 1 ? M.fruit : M.flowerYellow, false);
      place(goods, -0.32 + i * 0.105, 0.43, 0.05 + (rnd() - 0.5) * 0.12, 0.05);
      g.add(goods);
    }
    for (const [x, z, s] of [[0.62, 0.32, 0.2], [0.68, 0.05, 0.16], [-0.62, 0.3, 0.18]]) {
      const crate = mesh(G.box(), M.wood);
      place(crate, x, s / 2, z, s, s, s);
      crate.rotation.y = x;
      const fill = mesh(G.ico(), x > 0 ? M.fruit : M.gold, false);
      place(fill, x, s + 0.03, z, s * 0.32);
      g.add(crate, fill);
    }
    return g;
  }

  /** The merchant's cart, parked by the barn. */
  private cart() {
    const M = this.M;
    const cart = new THREE.Group();
    const bed = mesh(G.box(), M.wood);
    place(bed, 0, 0.22, 0, 0.5, 0.14, 0.32);
    cart.add(bed);
    for (const s of [-1, 1]) {
      const wheel = mesh(G.cyl(8), M.woodDark);
      wheel.rotation.x = Math.PI / 2;
      place(wheel, 0.02, 0.13, s * 0.19, 0.13, 0.04, 0.13);
      cart.add(wheel);
    }
    const handle = mesh(G.box(), M.woodDark, false);
    place(handle, 0.38, 0.22, 0, 0.36, 0.03, 0.2);
    const load = mesh(G.ico(), M.gold, false);
    place(load, -0.05, 0.36, 0, 0.12);
    const sack = mesh(G.ico(), M.cropA, false);
    place(sack, 0.12, 0.34, 0.06, 0.09, 0.11, 0.09);
    cart.add(handle, load, sack);
    return cart;
  }

  /** Aura Emperor: a gold-capped marble obelisk. */
  private obelisk() {
    const M = this.M;
    const g = new THREE.Group();
    const base = mesh(G.box(), M.gold);
    place(base, 0, 0.06, 0, 0.32, 0.12, 0.32);
    const shaft = mesh(G.taper(0.6, 4), M.marble);
    shaft.rotation.y = Math.PI / 4;
    place(shaft, 0, 0.12, 0, 0.16, 1.25, 0.16);
    const cap = mesh(G.cone(4), M.gold);
    cap.rotation.y = Math.PI / 4;
    place(cap, 0, 1.36, 0, 0.1, 0.2, 0.1);
    g.add(base, shaft, cap);
    return g;
  }

  private buildRankPieces() {
    const M = this.M;
    // Merchant.
    const market = this.market();
    place(market, ...withY(uv(-1.6, 2.75)));
    market.rotation.y = Math.PI / 4 - 0.25;
    this.island.add(market);
    this.register('market', market, 0, 'house');
    const cart = this.cart();
    place(cart, ...withY(uv(1.75, 2.6)), 1.15);
    cart.userData.baseScale = 1.15;
    cart.rotation.y = -0.6;
    this.island.add(cart);
    this.register('cart', cart, 0, 'house');
    // Lord: banner poles lining the path.
    [[-0.8, 0.84], [-1.2, 0.25], [-0.3, 0.49], [-0.7, -0.1]].forEach(([u, v], i) => {
      const b = this.bannerPole();
      place(b, ...withY(uv(u, v)));
      b.rotation.y = Math.PI / 4;
      this.island.add(b);
      this.register(`banners${i}`, b, 0, 'house');
    });
    // Emperor: twin obelisks behind the tree.
    [[0.95, -1.0], [-0.95, -1.05]].forEach(([u, v], i) => {
      const o = this.obelisk();
      place(o, ...withY(uv(u, v)));
      this.island.add(o);
      this.register(`obelisks${i}`, o, 0, 'house');
    });
    // Emperor: a gold rim around the island's edge.
    this.rim = mesh(new THREE.TorusGeometry(1, 0.016, 4, 44), M.gold, false);
    this.rim.rotation.x = Math.PI / 2;
    this.rim.position.y = 0.0;
    this.island.add(this.rim);

    const additive = (color: string, map?: THREE.Texture) =>
      new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

    // Messiah: a pillar of light onto the Aura Tree.
    const cv = document.createElement('canvas');
    cv.width = 4;
    cv.height = 128;
    const ctx = cv.getContext('2d')!;
    const grd = ctx.createLinearGradient(0, 128, 0, 0);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.2, 'rgba(255,255,255,0.5)');
    grd.addColorStop(0.65, 'rgba(255,255,255,0.08)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 4, 128);
    const beamTex = new THREE.CanvasTexture(cv);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0), additive('#ffe7a6', beamTex));
    this.beam.renderOrder = 6;
    // A wider, fainter sheath softens the beam's edges.
    const sheath = new THREE.Mesh(this.beam.geometry, this.beam.material);
    sheath.scale.set(1.9, 1, 1.9);
    sheath.renderOrder = 6;
    this.beam.add(sheath);
    this.tree.add(this.beam);

    // Messiah: golden orbs circling the island.
    const orbMat = new THREE.MeshBasicMaterial({ color: '#ffe08a' });
    for (let i = 0; i < 10; i++) {
      const o = new THREE.Mesh(G.ico1(), orbMat);
      o.userData.a = (i / 10) * Math.PI * 2;
      o.userData.h = 0.6 + (i % 3) * 0.45;
      this.orbs.add(o);
    }
    this.island.add(this.orbs);

    // Chosen One: a crown floating over the Aura Tree.
    const band = mesh(new THREE.CylinderGeometry(1, 0.92, 0.32, 14, 1, true), M.gold, false);
    (band.material as THREE.Material).side = THREE.DoubleSide;
    this.crown.add(band);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const spike = mesh(G.cone(4), M.gold, false);
      place(spike, Math.cos(a) * 0.96, 0.14, Math.sin(a) * 0.96, 0.15, 0.5, 0.15);
      const gem = mesh(G.ico(), i % 2 ? M.banner : M.bannerRed, false);
      place(gem, Math.cos(a) * 1.0, 0.0, Math.sin(a) * 1.0, 0.1);
      const pearl = mesh(G.ico(), M.marble, false);
      place(pearl, Math.cos(a) * 0.96, 0.68, Math.sin(a) * 0.96, 0.07);
      this.crown.add(spike, gem, pearl);
    }
    this.tree.add(this.crown);

    // Chosen One: a turning rune halo around the island.
    const rc = document.createElement('canvas');
    rc.width = rc.height = 512;
    const r = rc.getContext('2d')!;
    r.translate(256, 256);
    r.strokeStyle = 'rgba(255,255,255,0.95)';
    r.fillStyle = 'rgba(255,255,255,0.95)';
    r.lineWidth = 5;
    for (const rad of [246, 196]) {
      r.beginPath();
      r.arc(0, 0, rad, 0, Math.PI * 2);
      r.stroke();
    }
    r.lineWidth = 3;
    r.beginPath();
    r.arc(0, 0, 222, 0, Math.PI * 2);
    r.stroke();
    for (let i = 0; i < 36; i++) {
      r.save();
      r.rotate((i / 36) * Math.PI * 2);
      if (i % 3 === 0) {
        r.beginPath();
        r.moveTo(0, -238);
        r.lineTo(9, -222);
        r.lineTo(0, -206);
        r.lineTo(-9, -222);
        r.closePath();
        r.fill();
      } else {
        r.fillRect(-2, -232, 4, 20);
      }
      r.restore();
    }
    const runeTex = new THREE.CanvasTexture(rc);
    this.sigil = new THREE.Mesh(new THREE.RingGeometry(0.74, 1, 72, 1), additive('#ffd98a', runeTex));
    // RingGeometry UVs map the full square, so the canvas circle lines up with the ring.
    this.sigil.rotation.x = -Math.PI / 2;
    this.sigil.position.y = -0.12;
    this.sigil.renderOrder = 4;
    this.island.add(this.sigil);

    // Rank-up shockwave.
    this.shock = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64, 1), additive('#ffe6a0'));
    this.shock.rotation.x = -Math.PI / 2;
    this.shock.position.y = 0.12;
    this.shock.renderOrder = 7;
    this.island.add(this.shock);
  }

  /** A golden ring that sweeps across the island when the rank goes up. */
  private rankUpPulse(level: number) {
    this.shockT = this.time;
    this.shockPower = 0.45 + level * 0.07;
  }

  private updateRankPieces(dt: number) {
    const t = this.time;
    const R = this.R.v;
    const H = this.tH.v;
    const C = this.tC.v;
    const calm = this.reduced ? 0 : 1;
    // Flags.
    for (const f of this.flags) {
      const ph = f.userData.phase as number;
      if (f.userData.hang) f.rotation.x = calm * Math.sin(t * 1.6 + ph) * 0.12;
      else f.rotation.y = calm * Math.sin(t * 2.3 + ph) * 0.35;
    }
    // Gold rim.
    const rim = clamp01(this.rimAmt.v);
    this.rim.visible = rim > 0.01;
    this.rim.scale.set(R * 1.002, R * 1.002, Math.max(0.001, rim) * 3);
    // Beam.
    const beam = clamp01(this.beamAmt.v);
    const flare = this.ascendEnv * this.ascendPower;
    this.beam.visible = beam > 0.01 || flare > 0.01;
    const bw = C * (0.22 + Math.max(beam, flare * 0.8) * 0.26);
    this.beam.position.y = H + C * 0.4;
    this.beam.scale.set(bw, 26, bw);
    this.beam.material.opacity = Math.max(beam * (0.17 + Math.sin(t * 1.3) * 0.03 * calm), flare * 0.22);
    // Orbs.
    const orb = clamp01(this.orbAmt.v);
    this.orbs.visible = orb > 0.01;
    this.orbs.children.forEach((o, i) => {
      const a = (o.userData.a as number) + t * 0.18 * (calm || 0.2);
      const rr = R + 0.75 + Math.sin(t * 0.8 + i) * 0.12 * calm;
      o.position.set(Math.cos(a) * rr, o.userData.h + Math.sin(t * 1.1 + i * 2) * 0.18 * calm, Math.sin(a) * rr);
      o.scale.setScalar(Math.max(0.001, orb * (0.085 + (i % 2) * 0.03)));
    });
    // Crown.
    const cr = Math.max(0, this.crownAmt.v);
    this.crown.visible = cr > 0.01;
    this.crown.position.set(0, H + C * 1.38 + Math.sin(t * 1.2) * 0.08 * calm, 0);
    this.crown.scale.setScalar(Math.max(0.001, cr * C * 0.42));
    this.crown.rotation.y += dt * 0.35 * calm;
    // Rune halo.
    const sg = clamp01(this.sigilAmt.v);
    this.sigil.visible = sg > 0.01;
    const sr = R + 1.25;
    this.sigil.scale.set(sr, sr, 1);
    this.sigil.rotation.z += dt * 0.08 * calm;
    this.sigil.material.opacity = sg * (0.55 + Math.sin(t * 0.9) * 0.08 * calm);
    // Shockwave.
    if (this.shockT >= 0 && t < this.shockT) this.shock.visible = false;
    else if (this.shockT >= 0) {
      const p = (t - this.shockT) / (this.reduced ? 0.6 : 1.25);
      if (p >= 1) {
        this.shockT = -1;
        this.shock.visible = false;
      } else {
        const e = 1 - Math.pow(1 - p, 3);
        const sc = R * (0.15 + e * 1.55);
        this.shock.visible = true;
        this.shock.scale.set(sc, sc, 1);
        this.shock.material.opacity = (1 - p) * this.shockPower;
      }
    } else this.shock.visible = false;
  }

  private barn() {
    const M = this.M;
    const g = new THREE.Group();
    const body = mesh(G.box(), M.barnRed);
    place(body, 0, 0.38, 0, 0.95, 0.76, 1.2);
    const roof = gableRoof(0.95, 1.2, 0.45, M.roofSlate, M, this.snowCaps);
    roof.position.y = 0.76;
    const doorFrame = mesh(G.box(), M.trim, false);
    place(doorFrame, 0, 0.28, 0.605, 0.46, 0.52, 0.02);
    const doorIn = mesh(G.box(), M.barnRed, false);
    place(doorIn, 0, 0.27, 0.612, 0.38, 0.46, 0.02);
    g.add(body, roof, doorFrame, doorIn);
    for (const s of [-1, 1]) {
      const x = mesh(G.box(), M.trim, false);
      place(x, 0, 0.27, 0.622, 0.04, 0.58, 0.015);
      x.rotation.z = s * 0.69;
      g.add(x);
    }
    const loft = mesh(G.box(), M.trim, false);
    place(loft, 0, 0.92, 0.605, 0.18, 0.18, 0.02);
    g.add(loft);
    return g;
  }

  private buildIslets() {
    const M = this.M;
    const defs = [
      { x: uv(5.6, -1.2)[0], y: 1.9, z: uv(5.6, -1.2)[1], r: 1.05, kind: 'wheat' },
      { x: uv(-5.4, -1.6)[0], y: 2.7, z: uv(-5.4, -1.6)[1], r: 0.75, kind: 'tree' },
      { x: uv(-1.2, -6.2)[0], y: 3.6, z: uv(-1.2, -6.2)[1], r: 0.6, kind: 'shrine' },
    ];
    defs.forEach((d, i) => {
      const g = new THREE.Group();
      const top = mesh(new THREE.CylinderGeometry(1, 0.95, 0.12, 8), M.grass);
      top.scale.set(d.r, 1, d.r);
      const under = mesh(new THREE.ConeGeometry(0.95, 1.4, 8).rotateX(Math.PI).translate(0, -0.7, 0), M.soilSide);
      under.scale.set(d.r, d.r, d.r);
      under.position.y = -0.06;
      g.add(top, under);
      if (d.kind === 'wheat') {
        this.makeField({ x: 0, z: 0, w: 1.15, d: 0.9, rows: 3, cols: 6, mat: M.cropC, ry: 0.3 }, g, 'cropsC');
        g.children[g.children.length - 1].position.y = 0.06;
      } else if (d.kind === 'tree') {
        const t = this.orchardTree(40);
        t.position.y = 0.06;
        t.scale.setScalar(0.8);
        ((t.children[1] as THREE.Group).children[0] as THREE.Mesh).material = M.gold;
        g.add(t);
      } else {
        const ped = mesh(G.cyl(6), M.marble);
        place(ped, 0, 0.25, 0, 0.12, 0.45, 0.12);
        const orb = mesh(G.ico1(), M.gold);
        place(orb, 0, 0.6, 0, 0.16);
        g.add(ped, orb);
      }
      g.position.set(d.x, d.y, d.z);
      g.userData.base = new THREE.Vector3(d.x, d.y, d.z);
      g.userData.phase = i * 1.7;
      this.islets.add(g);
    });
    this.island.add(this.islets);
    this.register('islets', this.islets, 0, 'islets');
  }

  private buildSky() {
    const M = this.M;
    const makeCloud = (seed: number) => {
      const g = new THREE.Group();
      const r = seeded(seed);
      const n = 3 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const b = mesh(G.ico1(), M.cloud, false);
        const s = 0.35 + r() * 0.35;
        place(b, (i - n / 2) * 0.42 + r() * 0.2, r() * 0.15, (r() - 0.5) * 0.4, s * 1.2, s * 0.8, s);
        b.rotation.set(r() * 3, r() * 3, r() * 3);
        g.add(b);
      }
      return g;
    };
    // Clouds around and beneath the island once the farm rises (Emperor+).
    const spots: [number, number, number, number, number][] = [
      [5.8, -1.6, 2.6, 1.1, 6], [-6.4, -1.2, 1.4, 1.0, 6], [3.2, -2.6, 5.6, 1.2, 6],
      [-3.8, -2.4, 5.2, 0.9, 7], [6.8, 1.4, -2.4, 0.9, 7], [-7.2, 2.2, -1.0, 0.8, 7],
      [1.6, 5.6, -6.8, 1.0, 8], [-4.6, 6.2, -4.4, 0.8, 8],
    ];
    spots.forEach(([x, y, z, s, lvl], i) => {
      const c = makeCloud(i + 20);
      const base = new THREE.Vector3(x, y, z);
      c.position.copy(base);
      c.scale.setScalar(0.001);
      this.clouds.push({ obj: c, base, speed: 0.08 + (i % 3) * 0.03, minLevel: lvl, s: new Spring(0) });
      this.scene.add(c);
      c.userData.size = s;
    });
    // Descent clouds: sit between camera and farm, drift upward out of view.
    for (let i = 0; i < 6; i++) {
      const c = makeCloud(i + 60);
      c.userData.offset = new THREE.Vector3((i % 3 - 1) * 2.6 + (i > 2 ? 1.3 : 0), i * 1.4, (i % 2) * 1.2);
      c.scale.setScalar(1.3);
      this.descentClouds.add(c);
    }
    this.descentClouds.visible = false;
    this.scene.add(this.descentClouds);
    // A distant ringed planet for The Chosen One.
    const planet = mesh(G.ico1(), M.roofPurple, false);
    planet.scale.setScalar(0.9);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.07, 3, 40),
      new THREE.MeshBasicMaterial({ color: '#e8cf8f', transparent: true, opacity: 0.8 }),
    );
    ring.rotation.x = 1.2;
    ring.rotation.y = 0.35;
    this.planet.add(planet, ring);
    this.planet.scale.setScalar(0.001);
    this.scene.add(this.planet);
  }

  private buildWeather() {
    const tex = radialTexture();
    const make = (kind: 'leaves' | 'flakes' | 'pollen' | 'motes', count: number, color: string, size: number) => {
      const n = this.reduced ? Math.ceil(count / 3) : this.quality === 'low' ? Math.ceil(count / 2) : count;
      const pos = new Float32Array(n * 3);
      const vel = new Float32Array(n * 3);
      const r = seeded(count + size * 100);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = (r() - 0.5) * 16;
        pos[i * 3 + 1] = r() * 9 - 1;
        pos[i * 3 + 2] = (r() - 0.5) * 16;
        vel[i * 3] = r();
        vel[i * 3 + 1] = 0.5 + r() * 0.5;
        vel[i * 3 + 2] = r() * Math.PI * 2;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        color, size, map: tex, transparent: true, depthWrite: false, opacity: 0, sizeAttenuation: false,
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      this.scene.add(pts);
      this.weather.push({ pts, vel, kind });
    };
    make('leaves', 36, '#d27a32', 7);
    make('flakes', 110, '#ffffff', 5);
    make('pollen', 40, '#f6e7a2', 4);
    make('motes', 30, '#fff0c2', 4);
    // Aura motes rising around the tree.
    const n = this.reduced ? 14 : 44;
    const pos = new Float32Array(n * 3);
    const r = seeded(99);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = r();
      pos[i * 3 + 1] = r();
      pos[i * 3 + 2] = r();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos.slice(), 3));
    geo.userData.seed = pos;
    this.auraMotes = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: '#f3d98a', size: 5, map: tex, transparent: true, depthWrite: false, opacity: 0, sizeAttenuation: false, blending: THREE.AdditiveBlending }),
    );
    this.auraMotes.frustumCulled = false;
    this.scene.add(this.auraMotes);
  }

  /* ───────────────────────────── public API ───────────────────────────── */

  /**
   * Show the transformation for a rank level on top of the answer growth (the final, percentile
   * rank; 0 for none). A higher rank sends a gold shockwave across the island.
   */
  setRank(level: number, animate = true) {
    const prev = this.aura;
    const next = rankAura(level);
    if (next.level === prev.level) return;
    this.aura = next;
    this.applyAura();
    if (!animate) {
      this.snapAura();
      return;
    }
    if (prev.level === 0 && next.level > 0) this.ascend(next.level);
    else if (next.level > prev.level) this.rankUpPulse(next.level);
  }

  /** Point the aura springs at the current rank (and at the glow and gold the answers earned). */
  private applyAura() {
    const a = this.aura;
    const s = this.state;
    this.rimAmt.target = a.rim ? 1 : 0;
    this.beamAmt.target = a.beam;
    this.orbAmt.target = a.orbs ? 1 : 0;
    this.crownAmt.target = a.crown ? 1 : 0;
    this.sigilAmt.target = a.sigil ? 1 : 0;
    this.floatAmt.target = a.lift;
    this.auraLevel.target = a.aura;
    this.celestial.target = a.celestial;
    this.gold.target = Math.max(s.treeGold, a.leafGold);
    this.glow.target = Math.max(s.treeGlow, a.treeGlow);
    this.clouds.forEach((c) => (c.s.target = a.clouds >= c.minLevel ? 1 : 0));
  }

  private snapAura() {
    for (const sp of [this.floatAmt, this.gold, this.glow, this.auraLevel, this.celestial, this.rimAmt, this.beamAmt, this.orbAmt, this.crownAmt, this.sigilAmt]) sp.snap();
    this.clouds.forEach((c) => c.s.snap());
    this.ascendT = -1;
    this.shockT = -1;
  }

  /**
   * The rank reveal: the island rises gently on a swell of light, a column of light flares and
   * fades to the rank's own, and a gold ring sweeps outward; then everything settles into the
   * rank's aura. Stronger for higher ranks; brief and still with reduced motion.
   */
  private ascend(level: number) {
    this.ascendT = this.time;
    this.ascendPower = 0.35 + level * 0.08;
    this.shockT = this.time + (this.reduced ? 0.1 : 0.7);
    this.shockPower = 0.45 + level * 0.07;
  }

  /** Grow (or rewind) the farm to n correct answers. The rank's aura is applied on top. */
  setFarm(n: number, animate = true) {
    const s = farmState(n);
    const prev = this.state;
    this.state = s;
    const on = (key: string, v: boolean, delay = 0) => {
      const p = this.parts.get(key)!;
      const t = v ? 1 : 0;
      if (p.spring.target !== t) p.delay = animate ? delay : 0;
      p.spring.target = t;
    };
    on('tree', true);
    for (let i = 1; i <= 5; i++) on(`orchard${i}`, s.orchard >= i);
    for (let i = 1; i <= 5; i++) on(`house${i}`, s.house === i, s.house === i && prev.house !== i && prev.house > 0 ? 0.12 : 0);
    on('path', s.path);
    on('barn', s.barn >= 1);
    on('granary', s.barn >= 2);
    on('windmill', s.windmill);
    on('pond', s.pond);
    on('islets', s.islets);
    on('market', s.market);
    on('cart', s.market, 0.15);
    for (let i = 0; i < 4; i++) on(`banners${i}`, s.banners, i * 0.08);
    for (let i = 0; i < 2; i++) on(`obelisks${i}`, s.obelisks, i * 0.12);
    on('cropsA', s.crops[0] > 0);
    on('cropsB', s.crops[1] > 0);
    on('cropsC', s.crops[2] > 0);
    this.fields.forEach((f, i) => (f.growth.target = s.crops[i] > 0 ? 1 : 0));
    this.R.target = this.radiusFor(n);
    this.tH.target = treeHeight(n, s.bonus);
    this.tC.target = canopyRadius(n, s.bonus);
    this.blobs.forEach((b) => (b.sp.target = n >= b.minN ? 1 : 0));
    this.applyAura();
    if (!animate) this.snapAll();
  }

  private snapAll() {
    for (const p of this.parts.values()) p.spring.snap();
    for (const f of this.fields) f.growth.snap();
    for (const sp of [this.R, this.floatAmt, this.tH, this.tC, this.gold, this.glow, this.auraLevel, this.celestial, this.rimAmt, this.beamAmt, this.orbAmt, this.crownAmt, this.sigilAmt]) sp.snap();
    this.shockT = -1;
    this.ascendT = -1;
    this.blobs.forEach((b) => b.sp.snap());
    this.clouds.forEach((c) => c.s.snap());
  }

  setSeason(season: Season, instant = false) {
    this.season = season;
    this.targetPalette = PALETTES[season]();
    if (instant) this.palette = copyPalette(this.targetPalette);
  }

  setMode(mode: WorldMode) {
    this.mode = mode;
    if (mode !== 'harvest') {
      this.az.target = AZIMUTH;
      this.el.target = ELEVATION;
      this.zoom.target = 1;
    }
    this.renderer.domElement.style.cursor = mode === 'harvest' ? 'grab' : '';
  }

  setInsets(i: Insets) {
    this.insets = i;
  }

  setReducedMotion(r: boolean) {
    this.reduced = r;
  }

  setQuality(q: 'high' | 'low') {
    this.quality = q;
    this.pixelRatioCap = q === 'high' ? 2 : 1;
    this.renderer.shadowMap.enabled = q === 'high';
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) m.needsUpdate = true;
    });
    this.warmed = false;
    this.resize();
  }

  /** Opening descent: from the prosperous showcase down to barren soil. */
  startDescent(onDone: () => void) {
    this.mode = 'descent';
    this.aura = rankAura(0);
    if (this.reduced) {
      this.setFarm(0, false);
      this.viewH.snap();
      window.setTimeout(onDone, 350);
      return;
    }
    const from = this.state.n;
    this.descent = { t0: this.time, dur: 2.0, from, done: onDone, stepTimer: 0 };
    this.descentClouds.visible = true;
  }

  /** Reset the inspection camera. */
  resetView() {
    this.az.target = AZIMUTH;
    this.el.target = ELEVATION;
    this.zoom.target = 1;
  }

  rotateBy(dx: number, dy: number) {
    this.az.target -= dx * 0.008;
    this.el.target = THREE.MathUtils.clamp(this.el.target + dy * 0.006, 0.18, 1.2);
  }

  zoomBy(f: number) {
    this.zoom.target = THREE.MathUtils.clamp(this.zoom.target * f, 0.55, 2.6);
  }

  private sized = '';
  resize() {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
    // Reallocating the drawing buffer is expensive: only do it when something changed.
    const key = `${w}x${h}@${pr}`;
    if (key === this.sized) return;
    this.sized = key;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
  }

  /**
   * Render a still of the farm for sharing. Returns a canvas (sky included).
   * `insets` reserve room (in output px) for the share card's text.
   */
  snapshot(w: number, h: number, insets: Insets): HTMLCanvasElement {
    const prevSize = new THREE.Vector2();
    this.renderer.getSize(prevSize);
    const prevPR = this.renderer.getPixelRatio();
    const prevInsets = this.insets;
    const prevZoom = this.zoom.v;
    const prevAz = this.az.v;
    const prevEl = this.el.v;
    this.sized = '';
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.insets = insets;
    this.zoom.v = 1;
    this.az.v = AZIMUTH;
    this.el.v = ELEVATION;
    this.updateCamera(w, h, true);
    this.renderer.render(this.scene, this.camera);
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    out.getContext('2d')!.drawImage(this.renderer.domElement, 0, 0, w, h);
    this.insets = prevInsets;
    this.zoom.v = prevZoom;
    this.az.v = prevAz;
    this.el.v = prevEl;
    this.renderer.setPixelRatio(prevPR);
    this.renderer.setSize(prevSize.x, prevSize.y, false);
    this.updateCamera(prevSize.x, prevSize.y, true);
    this.renderer.render(this.scene, this.camera);
    return out;
  }

  destroy() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /* ───────────────────────────── per-frame ───────────────────────────── */

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const raw = this.clock.getDelta();
    const dt = Math.min(0.05, raw);
    this.time += dt;
    this.adaptResolution(raw);
    this.update(dt);
    if (!this.warmed) this.prewarm();
    this.renderer.render(this.scene, this.camera);
  };

  private warmed = false;
  /**
   * Compile every shader up front (including shadow passes) by drawing one frame with
   * every object forced visible, so later growth, seasons and ranks never stall on a compile.
   * The real frame is drawn right after in the same task, so this one is never shown.
   */
  private prewarm() {
    this.warmed = true;
    const saved: [THREE.Object3D, boolean, boolean][] = [];
    this.scene.traverse((o) => {
      saved.push([o, o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
    });
    try {
      this.renderer.render(this.scene, this.camera);
    } finally {
      for (const [o, v, f] of saved) {
        o.visible = v;
        o.frustumCulled = f;
      }
    }
  }

  /** Drop resolution on slow devices so typing and timers stay smooth. */
  private adaptResolution(dt: number) {
    if (document.hidden || dt > 0.25) return; // skip one-off stalls (tab switch, GC)
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    const pr = this.renderer.getPixelRatio();
    if (avg > 1 / 32 && pr > 0.75) {
      this.pixelRatioCap = Math.max(0.75, pr - 0.5);
      if (this.renderer.shadowMap.enabled && pr <= 1.25) this.renderer.shadowMap.enabled = false;
      this.resize();
    }
  }

  private update(dt: number) {
    const k = this.reduced ? 90 : 150;
    const damp = this.reduced ? 2 * Math.sqrt(k) : 2 * Math.sqrt(k) * 0.6;
    const t = this.time;

    // Descent choreography.
    if (this.descent) {
      const d = this.descent;
      const p = clamp01((t - d.t0) / d.dur);
      const target = Math.round(d.from * (1 - clamp01(p / 0.75)));
      if (target !== this.state.n) this.setFarm(target, true);
      if (p >= 1) {
        this.descent = null;
        this.descentClouds.visible = false;
        this.mode = 'play';
        d.done();
      }
    }

    // Rank ascension: a swell that rises and settles (0 → 1 → 0).
    if (this.ascendT >= 0) {
      const p = (t - this.ascendT) / (this.reduced ? 0.9 : 2.6);
      if (p >= 1) {
        this.ascendT = -1;
        this.ascendEnv = 0;
      } else this.ascendEnv = Math.pow(Math.sin(Math.PI * clamp01(p)), 2);
    } else this.ascendEnv = 0;

    // Palette (season) interpolation.
    lerpPalette(this.palette, this.targetPalette, dampT(dt, this.paletteTau));
    const P = this.palette;

    // Springs.
    for (const p of this.parts.values()) {
      if (p.delay > 0) {
        p.delay -= dt;
        continue;
      }
      p.spring.step(dt, k, damp);
    }
    const slow = (s: Spring) => s.step(dt, 40, 2 * Math.sqrt(40) * 0.9);
    [this.R, this.tH, this.tC].forEach((s) => s.step(dt, 60, 2 * Math.sqrt(60) * 0.75));
    [this.gold, this.glow, this.auraLevel, this.celestial, this.floatAmt, this.rimAmt, this.beamAmt, this.orbAmt, this.sigilAmt].forEach(slow);
    this.crownAmt.step(dt, k * 0.5, damp * 0.7);
    this.blobs.forEach((b) => b.sp.step(dt, k, damp));
    this.fields.forEach((f) => f.growth.step(dt, 20, 2 * Math.sqrt(20)));
    this.clouds.forEach((c) => slow(c.s));

    // Apply part scales.
    for (const p of this.parts.values()) {
      if (p.obj === this.tree) continue;
      const s = Math.max(0, p.spring.v);
      p.obj.visible = s > 0.002;
      if (p.obj === this.islets) {
        p.obj.scale.setScalar(Math.max(0.001, s));
      } else {
        p.obj.scale.setScalar(Math.max(0.001, s) * (p.obj.userData.baseScale ?? 1));
      }
    }

    // The first path stones lie under the keep, palace and citadel.
    for (const c of this.parts.get('path')!.obj.children) c.visible = !(c.userData.underKeep && this.state.house >= 3);
    for (const st of this.barrenStones) st.visible = this.state.n < 3;

    // Island.
    const R = this.R.v;
    const plinth = this.island.children[0];
    plinth.scale.set(R, 1, R);
    const fl = this.floatAmt.v;
    this.underside.scale.y = Math.max(0.001, fl * 3.2);
    this.island.position.y = Math.sin(t * 0.6) * 0.06 * fl + (this.reduced ? 0 : this.ascendEnv * 0.32 * this.ascendPower);
    const meadow = this.state.n === 0 ? 0 : Math.min(1, 0.32 + this.state.n * 0.09 + this.state.meadow * 0.3);
    const gr = Math.max(0.001, this.lerpTo('meadowR', meadow * (R - 0.12), dt, 0.45));
    this.grassDisc.scale.set(gr, 1, gr);
    this.grassDisc.visible = gr > 0.05;

    // Tree.
    this.updateTree(dt);

    // Fields.
    const dummy = new THREE.Object3D();
    this.fields.forEach((f, fi) => {
      const g = f.growth.v;
      f.spots.forEach((s, i) => {
        const local = clamp01((g - s.d * 0.4) / 0.6);
        const sway = this.reduced ? 0 : Math.sin(t * 1.6 + s.x * 3 + s.z * 2) * 0.05;
        dummy.position.set(s.x, 0.05, s.z);
        dummy.rotation.set(sway, 0, sway * 0.6);
        const gs = Math.max(0.001, local);
        dummy.scale.set(gs, Math.max(0.001, local * s.h * (this.state.crops[fi] === 2 ? 1.2 : 1)), gs);
        dummy.updateMatrix();
        f.mesh.setMatrixAt(i, dummy.matrix);
      });
      f.mesh.instanceMatrix.needsUpdate = true;
    });

    // Windmill + islets + clouds + planet.
    if (!this.reduced) this.windmillBlades.rotation.z -= dt * 0.8;
    this.islets.children.forEach((g) => {
      const b = g.userData.base as THREE.Vector3;
      g.position.set(b.x, b.y + Math.sin(t * 0.7 + g.userData.phase) * 0.12, b.z);
    });
    this.updateRankPieces(dt);
    this.clouds.forEach((c) => {
      const sv = Math.max(0.001, c.s.v) * c.obj.userData.size;
      c.obj.scale.setScalar(sv);
      c.obj.visible = sv > 0.01;
      c.obj.position.set(c.base.x + Math.sin(t * c.speed + c.base.z) * 0.6, c.base.y + this.island.position.y, c.base.z);
    });
    const cel = this.celestial.v;
    const planetS = Math.max(0.001, clamp01((cel - 0.75) / 0.25));
    this.planet.scale.setScalar(planetS * 0.8);
    this.planet.visible = planetS > 0.01;

    this.updateMaterials(P);
    this.updateLights(P);
    this.updateWeather(dt, P);
    this.updateCamera(this.renderer.domElement.width / this.renderer.getPixelRatio(), this.renderer.domElement.height / this.renderer.getPixelRatio(), false, dt);

    // Planet sits up and to the left in screen space.
    const camRight = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const camUp = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    const camBack = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 2);
    const vh = this.viewH.v * this.zoomDiv();
    this.planet.position
      .set(0, this.centerY.v, 0)
      .addScaledVector(camRight, -vh * 0.42)
      .addScaledVector(camUp, vh * 0.36)
      .addScaledVector(camBack, -20);
    this.planet.rotation.y += dt * 0.05;

    // Descent clouds slide upward through view.
    if (this.descent) {
      const p = clamp01((t - this.descent.t0) / this.descent.dur);
      this.descentClouds.children.forEach((c) => {
        const o = c.userData.offset as THREE.Vector3;
        c.position
          .set(0, this.centerY.v, 0)
          .addScaledVector(camRight, o.x)
          .addScaledVector(camUp, o.y - 4 + easeInOut(p) * 16)
          .addScaledVector(camBack, 6 + o.z);
      });
    }
  }

  private lerpCache = new Map<string, number>();
  private lerpTo(key: string, target: number, dt: number, tau: number) {
    const cur = this.lerpCache.get(key) ?? target;
    const v = cur + (target - cur) * dampT(dt, tau);
    this.lerpCache.set(key, v);
    return v;
  }

  private updateTree(dt: number) {
    const H = this.tH.v;
    const C = this.tC.v;
    const n = this.state.n;
    const w = 0.05 + H * 0.075;
    this.trunk.scale.set(w, H, w);
    // Seedling leaves only while tiny.
    const seed = this.lerpTo('seed', n === 0 ? 1 : 0, dt, 0.25);
    this.seedLeaves.position.y = H;
    this.seedLeaves.scale.setScalar(Math.max(0.001, seed));
    this.seedLeaves.visible = seed > 0.02;
    // Branches.
    this.branches.forEach((b, i) => {
      const show = this.lerpTo(`br${i}`, n >= 4 + i * 6 ? 1 : 0, dt, 0.3);
      const d = b.userData as { y: number; rz: number; ry: number };
      b.position.set(0, H * d.y, 0);
      b.rotation.set(0, d.ry, d.rz);
      b.scale.set(w * 0.42 * show + 0.001, C * 0.95 * show + 0.001, w * 0.42 * show + 0.001);
      b.visible = show > 0.02;
    });
    // Canopy.
    const top = H;
    this.blobs.forEach((b) => {
      const s = Math.max(0.001, b.sp.v) * C * b.s;
      b.g.scale.setScalar(s);
      b.g.position.set(b.ox * C, top + b.oy * C, b.oz * C);
      b.g.visible = s > 0.005;
    });
    // Glow + halo.
    const aura = this.auraLevel.v;
    const swell = this.ascendEnv * this.ascendPower;
    const glowAmt = Math.min(1, aura * 0.55 + this.glow.v * 0.45 + swell * 0.6);
    this.glowSprite.position.set(0, top + C * 0.1, 0);
    const gs = C * (2.6 + aura * 1.4 + this.glow.v * 1.2 + swell * 1.6) * (1 + Math.sin(this.time * 1.4) * 0.03);
    this.glowSprite.scale.set(gs, gs, 1);
    const gm = this.glowSprite.material;
    gm.opacity = glowAmt * 0.75;
    gm.color.copy(INK.goldBright).lerp(INK.purple, 0.25 + Math.sin(this.time * 0.5) * 0.12);
    const haloS = clamp01((this.glow.v - 0.6) / 0.4);
    this.halo.visible = haloS > 0.01;
    this.halo.position.set(0, top + C * 0.2, 0);
    this.halo.scale.setScalar(Math.max(0.001, haloS * C * 1.75));
    if (!this.reduced) {
      this.halo.children[0].rotation.z += dt * 0.25;
      this.halo.children[1].rotation.z -= dt * 0.18;
    }
  }

  private updateMaterials(P: Palette) {
    const M = this.M;
    const gold = this.gold.v;
    const a = this.aura;
    const cel = this.celestial.v;
    M.grass.color.copy(P.grass);
    M.grassDark.color.copy(P.grassDark);
    if (a.grassGold > 0) M.grass.color.lerp(INK.gold, a.grassGold * (1 - P.snow * 0.8));
    M.soil.color.copy(P.soil);
    M.foliage.color.copy(P.foliage);
    M.foliage2.color.copy(P.foliage2);
    const og = Math.max(this.state.orchardGold ? 0.55 : 0, a.foliageGold);
    if (og > 0) {
      M.foliage.color.lerp(INK.goldBright, og);
      M.foliage2.color.lerp(INK.gold, og * 0.8);
    }
    M.auraLeaf.color.copy(P.auraLeaf).lerp(INK.goldBright, gold * 0.92);
    const glow = this.glow.v;
    M.auraLeaf.emissive.copy(INK.gold).multiplyScalar(gold * 0.22 + glow * 0.4);
    M.auraTrunk.color.set('#7a5a44').lerp(new THREE.Color('#efe2c4'), glow * 0.7);
    for (const [i, m] of [M.cropA, M.cropB].entries()) {
      m.color.copy(P.crop);
      if (this.state.crops[i] === 2) m.color.lerp(INK.goldBright, 0.75);
      m.color.lerp(new THREE.Color('#ffffff'), P.snow * 0.35);
    }
    M.path.color.set('#cfc6b6').lerp(INK.goldBright, clamp01(this.rimAmt.v) * 0.8);
    M.water.color.copy(P.water);
    M.fruit.color.copy(P.fruit);
    M.cloud.color.set('#ffffff').lerp(new THREE.Color('#e6dcff'), cel * 0.4);
    M.window.emissive.set('#5a4316').multiplyScalar(0.6 + cel * 0.8);
    for (const f of this.fruitMeshes) {
      const s = Math.max(0.001, P.fruitVis) * 0.055;
      f.scale.setScalar(s);
      f.visible = P.fruitVis > 0.03;
    }
    // Snow layers.
    const snow = P.snow;
    for (const c of this.snowCaps) {
      c.visible = snow > 0.02;
      const base = c.userData.snowBase as number;
      if (base === 1) c.scale.y = 0.07 * snow + 0.0001;
      else c.scale.y = base * Math.max(0.0001, snow);
    }
    // Flowers & tufts.
    const meadowR = this.grassDisc.scale.x;
    const dummy = new THREE.Object3D();
    const flowerAmt = P.flowers * Math.min(1, this.state.n / 6);
    this.flowers.forEach((inst, fi) => {
      const spots = inst.userData.spots as { a: number; r: number; s: number }[];
      spots.forEach((s, i) => {
        const inside = s.r < meadowR - 0.25 && !this.blocked(Math.cos(s.a) * s.r, Math.sin(s.a) * s.r);
        const sc = inside ? flowerAmt * s.s : 0;
        dummy.position.set(Math.cos(s.a) * s.r, 0.06, Math.sin(s.a) * s.r);
        dummy.scale.setScalar(Math.max(0.0001, sc));
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.visible = flowerAmt > 0.02 || fi < 0;
    });
    const tuftSpots = this.tufts.userData.spots as { a: number; r: number; s: number }[];
    tuftSpots.forEach((s, i) => {
      const inside = s.r < meadowR - 0.2 && !this.blocked(Math.cos(s.a) * s.r, Math.sin(s.a) * s.r);
      dummy.position.set(Math.cos(s.a) * s.r, 0.02, Math.sin(s.a) * s.r);
      dummy.rotation.set(0, s.a, 0);
      dummy.scale.setScalar(inside ? s.s * (1 - snow * 0.5) : 0.0001);
      dummy.updateMatrix();
      this.tufts.setMatrixAt(i, dummy.matrix);
    });
    this.tufts.instanceMatrix.needsUpdate = true;
  }

  /** Keep flowers/tufts off buildings, fields and paths. */
  private blocked(x: number, z: number) {
    return this.footprints.some((f) => this.parts.get(f.key)!.spring.target > 0 && (x - f.x) ** 2 + (z - f.z) ** 2 < f.r * f.r);
  }

  /**
   * Measure every part once, at full size, in island space: its farthest reach from the centre (the
   * island must cover it) and a footprint circle (flowers and tufts keep off it).
   */
  private measureParts() {
    this.island.updateMatrixWorld(true);
    const inv = this.island.matrixWorld.clone().invert();
    const v = new THREE.Vector3();
    // The plinth's smallest inscribed radius at unit scale (it is a jittered 11-gon).
    const pos = this.islandTop.geometry.attributes.position;
    const ring: [number, number][] = [];
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0 && Math.hypot(pos.getX(i), pos.getZ(i)) > 0.5) {
        const q: [number, number] = [pos.getX(i), pos.getZ(i)];
        if (!ring.some((r) => Math.hypot(r[0] - q[0], r[1] - q[1]) < 1e-4)) ring.push(q);
      }
    ring.sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
    let inscribed = Infinity;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len > 1e-6) inscribed = Math.min(inscribed, Math.abs(a[0] * b[1] - a[1] * b[0]) / len);
    });
    this.inscribed = inscribed;
    for (const [key, p] of this.parts) {
      if (key === 'tree' || key === 'islets' || key === 'cropsC') continue;
      const keep = p.obj.scale.clone();
      p.obj.scale.setScalar(p.obj.userData.baseScale ?? 1);
      p.obj.updateMatrixWorld(true);
      let reach = 0;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      p.obj.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
        const g = m.geometry.attributes.position;
        for (let i = 0; i < g.count; i++) {
          v.fromBufferAttribute(g, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
          reach = Math.max(reach, Math.hypot(v.x, v.z));
          minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
          minZ = Math.min(minZ, v.z); maxZ = Math.max(maxZ, v.z);
        }
      });
      p.obj.scale.copy(keep);
      this.reach.set(key, reach);
      if (key.startsWith('banners') || key.startsWith('obelisks')) continue;
      const x = (minX + maxX) / 2, z = (minZ + maxZ) / 2;
      this.footprints.push({ key, x, z, r: Math.min(maxX - minX, maxZ - minZ) / 2 + 0.12 });
    }
  }

  /** The island radius for n answers: the baseline, widened so every part that is up fits with a margin. */
  radiusFor(n: number) {
    const keys = activeParts(farmState(n));
    let need = 0;
    for (const k of keys) need = Math.max(need, ((this.reach.get(k) ?? 0) + EDGE_MARGIN) / this.inscribed);
    return Math.max(islandRadius(n), need);
  }

  private updateLights(P: Palette) {
    const cel = this.celestial.v;
    const bd = this.backdrop.material.uniforms;
    (bd.top.value as THREE.Color).copy(P.skyTop).lerp(INK.celestialTop, cel * 0.82);
    (bd.bottom.value as THREE.Color).copy(P.skyBottom).lerp(INK.celestialBottom, cel * 0.5);
    // Emperor: a faint lavender lift to the sky.
    const lift = clamp01(this.auraLevel.v - 0.5) * (1 - cel) * 0.12;
    (bd.top.value as THREE.Color).lerp(INK.purple, lift);
    bd.stars.value = clamp01(cel * 1.1 + this.state.stars * 0.04);
    bd.time.value = this.time;
    this.sun.color.copy(P.sun).lerp(new THREE.Color('#ffd9a0'), cel * 0.3);
    this.sun.intensity = P.sunIntensity * (1 - cel * 0.12);
    this.hemi.color.copy(P.hemiSky).lerp(new THREE.Color('#cbbcff'), cel * 0.45);
    this.hemi.groundColor.copy(P.hemiGround);
    this.hemi.intensity = P.hemiIntensity * (1 + cel * 0.1);
  }

  private updateWeather(dt: number, P: Palette) {
    const R = this.R.v;
    const t = this.time;
    const sp = this.reduced ? 0.4 : 1;
    for (const w of this.weather) {
      const weight = P[w.kind];
      const mat = w.pts.material as THREE.PointsMaterial;
      const base = w.kind === 'flakes' ? 0.9 : w.kind === 'leaves' ? 0.85 : 0.6;
      mat.opacity = weight * base;
      w.pts.visible = weight > 0.02;
      if (!w.pts.visible) continue;
      const pos = w.pts.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const span = R + 3.5;
      for (let i = 0; i < pos.count; i++) {
        const j = i * 3;
        const ph = w.vel[j + 2];
        if (w.kind === 'leaves') {
          arr[j] += (Math.sin(t * 1.3 + ph) * 0.5 + 0.25) * dt * sp;
          arr[j + 1] -= (0.35 + w.vel[j + 1] * 0.3) * dt * sp;
          arr[j + 2] += Math.cos(t * 1.1 + ph) * 0.35 * dt * sp;
        } else if (w.kind === 'flakes') {
          arr[j] += Math.sin(t * 0.8 + ph) * 0.18 * dt * sp;
          arr[j + 1] -= (0.45 + w.vel[j + 1] * 0.35) * dt * sp;
        } else if (w.kind === 'pollen') {
          arr[j] += Math.sin(t * 0.6 + ph) * 0.2 * dt * sp;
          arr[j + 1] += Math.sin(t * 0.9 + ph * 2) * 0.12 * dt * sp + 0.05 * dt * sp;
          arr[j + 2] += Math.cos(t * 0.5 + ph) * 0.2 * dt * sp;
        } else {
          arr[j + 1] += Math.sin(t * 0.7 + ph) * 0.1 * dt * sp + 0.04 * dt * sp;
        }
        const top = 8;
        if (arr[j + 1] < -1.2) arr[j + 1] = top;
        if (arr[j + 1] > top) arr[j + 1] = -1;
        if (arr[j] > span) arr[j] = -span;
        if (arr[j] < -span) arr[j] = span;
        if (arr[j + 2] > span) arr[j + 2] = -span;
        if (arr[j + 2] < -span) arr[j + 2] = span;
      }
      pos.needsUpdate = true;
    }
    // Aura motes.
    const aura = Math.min(1, Math.max(this.auraLevel.v, this.glow.v) + this.ascendEnv * this.ascendPower * 0.7);
    const am = this.auraMotes.material as THREE.PointsMaterial;
    am.opacity = aura * 0.9;
    this.auraMotes.visible = aura > 0.02;
    if (this.auraMotes.visible) {
      const pos = this.auraMotes.geometry.attributes.position as THREE.BufferAttribute;
      const seed = this.auraMotes.geometry.userData.seed as Float32Array;
      const C = this.tC.v;
      const H = this.tH.v;
      const spread = C * 1.6 + 0.4;
      for (let i = 0; i < pos.count; i++) {
        const a = seed[i * 3] * Math.PI * 2 + t * 0.15 * sp;
        const r = spread * (0.4 + seed[i * 3 + 2] * 0.8);
        const life = (seed[i * 3 + 1] + t * 0.07 * sp) % 1;
        pos.setXYZ(i, this.tree.position.x + Math.cos(a) * r, this.island.position.y + 0.2 + life * (H + C * 2), this.tree.position.z + Math.sin(a) * r);
      }
      pos.needsUpdate = true;
      am.color.set(Math.floor(t * 2) % 2 ? '#f3d98a' : '#c9b6ff').lerp(new THREE.Color('#fff2c9'), 0.4);
    }
  }

  private zoomDiv() {
    return 1 / Math.max(0.1, this.zoom.v);
  }

  /** Framing: stable, gently pulls back as the farm grows. */
  private frameFor(): { viewH: number; centerY: number } {
    const s = this.state;
    const R = this.R.target;
    const H = treeHeight(s.n, s.bonus) + canopyRadius(s.n, s.bonus) * 1.4;
    let viewH = Math.max(5.2, R * 1.3 + H * 0.55);
    let centerY = 0.35 + H * 0.28;
    if (this.aura.lift > 0) {
      viewH += 1.2;
      centerY -= 0.3;
    }
    if (s.islets) {
      viewH += 1.6;
      centerY += 0.5;
    }
    if (this.mode === 'landing') {
      viewH *= 1.06;
      centerY += 0.2;
    }
    const minW = R * 2.2 + (s.islets ? 5 : 0);
    return { viewH, centerY, ...{ minW } } as { viewH: number; centerY: number; minW: number };
  }

  private updateCamera(w: number, h: number, instant: boolean, dt = 0) {
    const f = this.frameFor() as { viewH: number; centerY: number; minW: number };
    const freeW = Math.max(80, w - this.insets.left - this.insets.right);
    const freeH = Math.max(80, h - this.insets.top - this.insets.bottom);
    const fitH = Math.max(f.viewH, f.minW / (freeW / freeH));
    let targetH = fitH;
    let targetY = f.centerY;
    if (this.descent) {
      const p = easeInOut(clamp01((this.time - this.descent.t0) / this.descent.dur));
      targetH = fitH;
      targetY = f.centerY + (1 - p) * 7;
      this.viewH.target = targetH * (1 + (1 - p) * 0.9);
      this.centerY.target = targetY;
      this.viewH.v = this.viewH.target;
      this.centerY.v = targetY;
    } else {
      this.viewH.target = targetH;
      this.centerY.target = targetY;
      if (instant) {
        this.viewH.v = targetH;
        this.centerY.v = targetY;
      } else {
        const tau = this.mode === 'play' ? 0.9 : 0.6;
        this.viewH.v += (this.viewH.target - this.viewH.v) * dampT(dt, tau);
        this.centerY.v += (this.centerY.target - this.centerY.v) * dampT(dt, tau);
      }
    }
    if (!instant) {
      [this.az, this.el, this.zoom].forEach((s) => s.step(dt, 60, 2 * Math.sqrt(60)));
    }
    const vh = this.viewH.v * this.zoomDiv();
    const totalH = vh * (h / freeH);
    const totalW = totalH * (w / h);
    const offY = ((this.insets.top - this.insets.bottom) / 2 / h) * totalH;
    const offX = (-(this.insets.left - this.insets.right) / 2 / w) * totalW;
    this.camera.left = -totalW / 2 + offX;
    this.camera.right = totalW / 2 + offX;
    this.camera.top = totalH / 2 + offY;
    this.camera.bottom = -totalH / 2 + offY;
    this.camera.updateProjectionMatrix();
    const target = new THREE.Vector3(0, this.centerY.v + this.island.position.y * 0.5, 0);
    const dist = 60;
    const el = this.el.v;
    const az = this.az.v;
    this.camera.position.set(
      target.x + Math.cos(el) * Math.sin(az) * dist,
      target.y + Math.sin(el) * dist,
      target.z + Math.cos(el) * Math.cos(az) * dist,
    );
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
    (this.backdrop.material.uniforms.aspect.value as number) = w / h;
    this.backdrop.material.uniforms.aspect.value = w / h;
    // Keep the sun's shadow frustum on the farm.
    this.sun.target.position.set(0, 0, 0);
    const sc = this.sun.shadow.camera;
    const ext = this.R.target + 2.5;
    if (sc.right !== ext) {
      sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext;
      sc.updateProjectionMatrix();
    }
  }

}
