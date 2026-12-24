import { CITY } from './extra';
import { biomeOf } from './extra';
import * as T from 'three';
import type { Settings } from './audio';
import type { Survival } from './Survival';
import type { ShotKind } from './Survival';
import type { ItemId } from './items';
import { TAU, clamp, distance, type Entity, type Kind } from './world';
import * as V from './voxels';

export type RemoteVisual = { id: string; name: string; x: number; z: number; yaw: number; held: ItemId | null; moving: boolean; hp: number };

const skyVertex = `
  varying vec3 vPosition;
  void main() {
    vPosition = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const skyFragment = `
  varying vec3 vPosition;
  uniform float dark;
  uniform float sunset;
  uniform vec3 sun;
  float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  void main() {
    vec3 dir = normalize(vPosition);
    float y = smoothstep(0.,.74,dir.y);
    vec3 base = mix(vec3(1.,.85,.66),vec3(1.,.55,.26),sunset);
    vec3 top = mix(vec3(.15,.55,.9),vec3(.35,.33,.65),sunset);
    vec3 col = mix(base,top,pow(y,.33));
    col = mix(col, mix(vec3(.18,.25,.44),vec3(.018,.032,.095),y),dark);
    float halo = max(dot(dir,sun),0.);
    vec3 glow = mix(vec3(1.,.63,.24),vec3(.3,.48,.95),dark);
    col += glow * (.19 * pow(halo,13.) + .34 * pow(halo,90.) + .57 * pow(halo,305.));
    vec3 right = normalize(cross(sun,vec3(0.,1.,0.)));
    vec3 up = cross(right,sun);
    float box = max(abs(dot(dir,right)),abs(dot(dir,up)));
    if (box < .056 && halo > .95) col = mix(vec3(1.,1.,.89),vec3(.85,.92,1.),dark);
    if (dark>.02 && dir.y>.06) {
      vec2 uv = dir.xz * (180. / (dir.y + 1.));
      float star = step(.99,hash(floor(uv))) * step(.65,fract(uv.x)) * step(.65,fract(uv.y));
      col += star * dark * .95;
    }
    gl_FragColor = vec4(col,1.);
  }`;
const waterFragment = `
  varying vec3 vPosition;
  uniform float time;
  uniform float dark;
  uniform vec3 haze;
  float hash(vec2 p) { return fract(sin(dot(p,vec2(41.73,23.31)))*4141.453); }
  void main() {
    vec2 uv = vec2(vPosition.x, -vPosition.y);
    float r = hash(floor(uv*1.3));
    float wave = sin(uv.x*2.2 + time*1.6) * cos(uv.y*2.7 - time*1.2);
    float shine = step(.86,hash(floor(uv*vec2(1.6,7.)))) * smoothstep(.1,.95,wave*.5+.5);
    vec3 col = mix(vec3(.07,.52,.62),vec3(.17,.77,.77),r*.38 + wave*.12 + .3);
    col += vec3(.38,.34,.28)*shine;
    col *= mix(vec3(1.),vec3(.23,.3,.55),dark);
    gl_FragColor = vec4(mix(col,haze,smoothstep(17.,84.,length(cameraPosition.xz-uv))),1.);
  }`;

type Piece = 'pine0' | 'pine1' | 'pine2' | 'birch' | 'rock' | 'bush' | 'ironRock' | 'crystal' | 'wall' | 'workbench' | 'torch' | 'furnace' | 'wallWood';
type Shape = { body: T.BufferGeometry; eyes: T.BufferGeometry; leg: T.BufferGeometry; legY: number; legs: [number, number][]; scale: number };
type MobView = { group: T.Group; legs: T.Mesh[]; mat: T.MeshLambertMaterial; kind: string; lastHp: number };
type RemoteView = { group: T.Group; legs: T.Object3D[]; arms: T.Object3D[]; mat: T.MeshLambertMaterial; itemKey: string; itemHolder: T.Group; label: T.Sprite; px: number; pz: number };
type Particle = { x: number; y: number; z: number; dx: number; dy: number; dz: number; life: number; max: number; color: number; smoke?: boolean };

function makeGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  grad.addColorStop(0, '#fffbd7');
  grad.addColorStop(0.25, '#ffb44899');
  grad.addColorStop(0.65, '#ff731138');
  grad.addColorStop(1, '#ff4a0000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 96, 96);
  return new T.CanvasTexture(canvas);
}

function makeNameTag(name: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0d1424aa';
  ctx.fillRect(10, 8, 236, 46);
  ctx.strokeStyle = '#ffc95c';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 8, 236, 46);
  ctx.font = 'bold 27px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff3cf';
  ctx.fillText(name.slice(0, 14), 128, 32);
  const tex = new T.CanvasTexture(canvas);
  const sprite = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sprite.renderOrder = 12;
  sprite.scale.set(1.65, 0.41, 1);
  return sprite;
}

export class WorldView {
  private fall = 0;
  private renderer: T.WebGLRenderer;
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(68, 1, 0.045, 420);
  private hud = new T.Scene();
  private handCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0.05, 12);
  private handGroup = new T.Group();
  private handItem?: T.Mesh;
  private handKey = '';
  private itemCache = new Map<string, T.BufferGeometry>();
  private texture = V.atlas();
  private surface = new T.MeshLambertMaterial({ map: this.texture, vertexColors: true });
  private bright = new T.MeshBasicMaterial({ vertexColors: true });
  private skyUniforms = { dark: { value: 0 }, sunset: { value: 0 }, sun: { value: new T.Vector3() } };
  private waterUniforms = { time: { value: 0 }, dark: this.skyUniforms.dark, haze: { value: new T.Color() } };
  private sky = new T.Mesh(new T.SphereGeometry(152, 28, 16), new T.ShaderMaterial({
    uniforms: this.skyUniforms, vertexShader: skyVertex, fragmentShader: skyFragment, depthWrite: false, side: T.BackSide,
  }));
  private peaks = new T.Mesh(V.highlands(), this.surface);
  private clouds = new T.Mesh(V.clouds(), new T.MeshBasicMaterial({ vertexColors: true, fog: false }));
  private fog = new T.FogExp2(0xffdfa1, 0.013);
  private sun = new T.DirectionalLight(0xffe5af, 2.5);
  private fill = new T.HemisphereLight(0xe2f2ff, 0xffdbb7, 1.8);
  private fireLight = new T.PointLight(0xff8631, 0, 11, 1.5);
  private fireLight2 = new T.PointLight(0xff943a, 0, 8, 1.6);
  private pieces = new Map<Piece, T.InstancedMesh>();
  private placeGeos = new Map<Kind, T.BufferGeometry>();
  private preview = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ transparent: true, opacity: 0.58, depthWrite: false }));
  private flames = new T.InstancedMesh(V.fireLight(), this.bright, 120);
  private shadows = new T.InstancedMesh(new T.CircleGeometry(0.78, 8).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x0e1422, transparent: true, opacity: 0.25, depthWrite: false }), 480);
  private bloodMesh = new T.InstancedMesh(new T.CircleGeometry(0.5, 7).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x8e0e20, transparent: true, opacity: 0.78, depthWrite: false }), 80);
  private glowMap = makeGlow();
  private glow = new T.SpriteMaterial({ map: this.glowMap, blending: T.AdditiveBlending, opacity: 0.62, depthWrite: false });
  private glows: T.Sprite[] = [];
  private particles: Particle[] = [];
  private specks = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ transparent: true, opacity: 0.62 }), 320);
  private fireflies: T.Points;
  private fireflyPos = new Float32Array(64 * 3);
  private crystalMat!: T.MeshLambertMaterial;
  private dragonObj: { group: T.Group; wingsL: T.Group; wingsR: T.Group } | null = null;
  private shotGeos = new Map<ShotKind, T.BufferGeometry>();
  private shotMeshes = new Map<number, T.Group>();
  private shotKinds = new Map<number, string>();
  private leaves = new T.InstancedMesh(new T.BoxGeometry(0.14, 0.04, 0.11), new T.MeshLambertMaterial({ color: 0x8eb845 }), 36);
  private shapes = new Map<string, Shape>();
  private mobViews = new Map<number, MobView>();
  private dogView: MobView | null = null;
  private remotes = new Map<string, RemoteView>();
  private survivor = V.survivorParts();
  private dropViews = new Map<number, T.Group>();
  private dropGeo = new Map<ItemId, T.BufferGeometry>();
  private shadowFigure: T.Group;
  private dummy = new T.Object3D();
  private color = new T.Color();
  private frustum = new T.Frustum();
  private bounds = new T.Sphere();
  private projection = new T.Matrix4();
  private clock = 0;
  private camY: number;
  private darkness = 0;
  private revision = -1;
  private quality: Settings['detail'];
  private ratio = 1;
  private frameTime = 0;
  private frames = 0;

  constructor(canvas: HTMLCanvasElement, private game: Survival, quality: Settings['detail'], private getRemotes: () => RemoteVisual[] = () => []) {
    this.quality = quality;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: quality === 'high', powerPreference: 'high-performance', alpha: false });
    this.renderer.autoClear = false;
    this.renderer.shadowMap.type = quality === 'high' ? T.PCFSoftShadowMap : T.BasicShadowMap;
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.camY = game.y;
    this.darkness = game.night ? 1 : 0;
    this.scene.fog = this.fog;
    this.sun.position.set(27, 46, -26);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1536, 1536);
    Object.assign(this.sun.shadow.camera, { left: -43, right: 43, bottom: -43, top: 43, near: 8, far: 115 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.036;
    this.sky.renderOrder = 8;
    this.scene.add(this.sky, this.sun, this.fill, this.fireLight, this.fireLight2, this.peaks, this.clouds);

    const ground = V.island(game.map);
    const land = new T.Mesh(ground.ground, this.surface);
    land.renderOrder = -1;
    land.receiveShadow = true; land.castShadow = true;
    const plantMat = this.surface.clone(); plantMat.side = T.DoubleSide;
    const herbs = new T.Mesh(ground.herbs, plantMat);
    herbs.renderOrder = 1; herbs.receiveShadow = true;
    for (const [dx, dz, color] of [[-3, 0, 0x3b6fd1], [3, 1.5, 0x3f9e4d], [0, -3, 0xd1568c]]) {
      const y = this.game.map.height(CITY.x + dx, CITY.z + dz);
      for (const [h, size, c] of [[0.55, 0.6, color], [1.3, 0.45, 0xf0b98d]]) {
        const part = new T.Mesh(new T.BoxGeometry(size, h < 1 ? 1.1 : size, size), new T.MeshBasicMaterial({ color: c }));
        part.position.set(CITY.x + dx, y + h, CITY.z + dz);
        this.scene.add(part);
      }
    }
    const water = new T.Mesh(new T.PlaneGeometry(560, 560), new T.ShaderMaterial({
      uniforms: this.waterUniforms, vertexShader: skyVertex, fragmentShader: waterFragment,
    }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.066;
    water.renderOrder = 2;
    this.scene.add(land, herbs, water);

    const add = (name: Piece, geo: T.BufferGeometry) => {
      const batch = new T.InstancedMesh(geo, this.surface, 300);
      batch.frustumCulled = false;
      batch.castShadow = batch.receiveShadow = true;
      this.pieces.set(name, batch);
      this.scene.add(batch);
    };
    add('pine0', V.pine(0)); add('pine1', V.pine(1)); add('pine2', V.pine(2));
    add('birch', V.birch()); add('bush', V.bush()); add('rock', V.boulder());
    add('wall', V.fence()); add('workbench', V.workbench()); add('torch', V.torchModel());
    add('ironRock', V.ironRockModel()); add('furnace', V.furnaceModel()); add('wallWood', V.woodWallModel());
    this.crystalMat = this.surface.clone();
    this.crystalMat.emissive = new T.Color(0x2f0d54);
    this.crystalMat.emissiveIntensity = 0.85;
    const crystalBatch = new T.InstancedMesh(V.crystalModel(), this.crystalMat, 300);
    crystalBatch.frustumCulled = false; crystalBatch.castShadow = crystalBatch.receiveShadow = true;
    this.pieces.set('crystal', crystalBatch);
    this.scene.add(crystalBatch);
    this.placeGeos.set('fire', V.firePit()); this.placeGeos.set('wall', V.fence());
    this.placeGeos.set('workbench', V.workbench()); this.placeGeos.set('torch', V.torchModel());
    this.placeGeos.set('furnace', V.furnaceModel()); this.placeGeos.set('wallWood', V.woodWallModel());
    this.preview.visible = false;
    for (const batch of [this.shadows, this.flames, this.specks, this.bloodMesh]) batch.frustumCulled = false;
    this.scene.add(this.preview, this.shadows, this.flames, this.specks, this.bloodMesh);

    const geoFireflies = new T.BufferGeometry();
    geoFireflies.setAttribute('position', new T.BufferAttribute(this.fireflyPos, 3));
    this.fireflies = new T.Points(geoFireflies, new T.PointsMaterial({
      size: 0.2, map: this.glowMap, color: 0xdfff69, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false,
    }));
    this.fireflies.frustumCulled = false;
    this.leaves.frustumCulled = false;
    this.scene.add(this.fireflies, this.leaves);

    // Tall eerie figure used only by optional scare events.
    const fg = new BlocksLike();
    this.shadowFigure = fg.makeShadow();
    this.shadowFigure.visible = false;
    this.scene.add(this.shadowFigure);

    this.handCamera.position.z = 4;
    this.hud.add(this.handGroup, new T.DirectionalLight(0xffebca, 2.5));
    this.hud.children[1].position.set(-3, 5, 2);
    this.hud.add(new T.HemisphereLight(0xfff7ff, 0xdab19e, 2.1));
    this.setQuality(quality);
    this.resize();
  }

  setQuality(quality: Settings['detail']) {
    this.quality = quality;
    this.ratio = Math.min(devicePixelRatio || 1, quality === 'low' ? 0.85 : quality === 'normal' ? 1.25 : 2);
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.shadowMap.type = quality === 'high' ? T.PCFSoftShadowMap : T.BasicShadowMap;
    this.renderer.shadowMap.needsUpdate = true;
    this.resize();
  }

  resize() {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    const maxPixels = this.quality === 'high' ? 3200000 : this.quality === 'normal' ? 1650000 : 760000;
    this.renderer.setPixelRatio(Math.min(this.ratio, Math.sqrt(maxPixels / (w * h))));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 79 : 68;
    this.camera.updateProjectionMatrix();
    this.handCamera.left = -w / h;
    this.handCamera.right = w / h;
    this.handCamera.updateProjectionMatrix();
  }

  private geometryFor(item: string) {
    let geo = this.itemCache.get(item);
    if (!geo) { geo = V.heldGeometry(item) || V.heldGeometry('stone')!; this.itemCache.set(item, geo); }
    return geo;
  }

  private lightScene(dt: number) {
    const g = this.game;
    const p = g.s.player;
    const twilight = g.night ? 1 : clamp((g.progress - 0.6) * 2.5, 0, 1);
    const night = g.night && g.remaining > 3 ? 1 : g.night ? g.remaining / 3 : 0;
    const dark = this.darkness += (night - this.darkness) * Math.min(1, dt * 1.7);
    this.skyUniforms.sun.value.set(0.32, 0.36 + Math.sin(g.progress * Math.PI) * 0.28 - twilight * 0.29, -1).normalize();
    this.skyUniforms.dark.value = dark;
    this.skyUniforms.sunset.value = twilight * (1 - dark);
    this.waterUniforms.time.value = this.clock;
    this.sun.color.setHex(0xffe6bb).lerp(this.color.setHex(0xff9151), twilight * (1 - dark)).lerp(this.color.setHex(0x96bdff), dark);
    this.sun.intensity = 2.65 - dark * 1.82;
    this.fill.intensity = 1.88 - dark * 0.98;
    this.fill.color.setHex(0xe7f4ff).lerp(this.color.setHex(0xffcca1), twilight * (1 - dark)).lerp(this.color.setHex(0x7999f1), dark);
    this.fill.groundColor.setHex(0xe5d2b9).lerp(this.color.setHex(0x58579a), dark);
    this.fog.color.setHex(0xcfe3f7).lerp(this.color.setHex(0xffb48a), twilight * (1 - dark)).lerp(this.color.setHex(0x263557), dark);
    this.fog.density = 0.0122 + dark * 0.016;
    this.waterUniforms.haze.value.copy(this.fog.color).convertLinearToSRGB();
    this.clouds.material.color.setHex(0xfff7e3).lerp(this.color.setHex(0xfdb387), twilight * (1 - dark)).lerp(this.color.setHex(0x39476e), dark);
    this.sky.position.copy(this.camera.position);
    this.clouds.position.set(p.x * 0.9, 0, p.z * 0.9);
    this.clouds.rotation.y = this.clock * 0.007;
    this.peaks.position.set(p.x * 0.62, 0, p.z * 0.62);

    const flicker = 0.94 + 0.08 * Math.sin(this.clock * 13) + 0.06 * Math.cos(this.clock * 21);
    const sources = g.s.buildings.filter(b => (b.kind === 'fire' || b.kind === 'torch' || b.kind === 'furnace') && distance(p, b) < 26)
      .sort((a, b) => distance(a, p) - distance(b, p));
    this.fireLight.intensity = this.fireLight2.intensity = 0;
    let count = 0;
    for (let i = 0; i < sources.length && count < 120; i++) {
      const b = sources[i], torch = b.kind === 'torch';
      const y = g.map.ground(b);
      if (i === 0) {
        this.fireLight.position.set(b.x, y + (torch ? 1.8 : 1.4), b.z);
        this.fireLight.intensity = flicker * (torch ? 8 + 6 * dark : 10 + 13 * dark);
      } else if (i === 1) {
        this.fireLight2.position.set(b.x, y + (torch ? 1.8 : 1.4), b.z);
        this.fireLight2.intensity = flicker * (torch ? 5 + 5 * dark : 8 + 11 * dark);
      }
      if (!this.glows[count]) { const s = new T.Sprite(this.glow); this.scene.add(s); this.glows.push(s); }
      const glow = this.glows[count];
      glow.visible = true;
      glow.scale.setScalar(torch ? 1.6 * flicker : 3.4 * flicker);
      glow.position.set(b.x, y + (torch ? 1.58 : 0.85), b.z);
      this.dummy.position.set(b.x, y + (torch ? 1.55 : 0.4), b.z);
      this.dummy.rotation.set(0, Math.sin(3 * this.clock), 0);
      this.dummy.scale.setScalar(torch ? 0.46 * flicker : flicker);
      this.dummy.updateMatrix();
      this.flames.setMatrixAt(count++, this.dummy.matrix);
      if (distance(p, b) < 18 && Math.random() < dt * (torch ? 2 : 8)) {
        this.particles.push({ x: b.x, y: y + (torch ? 1.6 : 0.95), z: b.z, dx: (Math.random() - 0.5) * 0.6,
          dy: torch ? 2 : 2.5 + Math.random(), dz: (Math.random() - 0.5) * 0.6, color: 0xffc528, life: 0.7, max: 0.7 });
      }
      if (!torch && distance(p, b) < 20 && Math.random() < dt * 3) {
        this.particles.push({ x: b.x, y: y + 1.3, z: b.z, dx: 0.35, dy: 0.95, dz: 0.1, color: 0x6e7784, life: 1.9, max: 1.9, smoke: true });
      }
    }
    for (let i = count; i < this.glows.length; i++) this.glows[i].visible = false;
    this.flames.count = count;
    this.flames.instanceMatrix.needsUpdate = true;

    // Fireflies come out after sunset around clearings and water edges.
    (this.fireflies.material as T.PointsMaterial).opacity = dark * 0.85;
    if (dark > 0.05) {
      for (let i = 0; i < 64; i++) {
        const a = i * 2.399 + this.clock * 0.12;
        const x = p.x + Math.sin(a) * (6 + (i % 9) * 2.3) + Math.sin(this.clock * 1.3 + i) * 1.2;
        const z = p.z + Math.cos(a * 1.1) * (6 + (i % 11) * 2.1);
        const y = Math.max(0.4, g.map.height(x, z)) + 1.1 + Math.sin(this.clock * 1.7 + i * 2) * 0.75;
        this.fireflyPos[i * 3] = x; this.fireflyPos[i * 3 + 1] = y; this.fireflyPos[i * 3 + 2] = z;
      }
      this.fireflies.geometry.attributes.position.needsUpdate = true;
    }
    // Leaves drifting on a light breeze in daytime.
    this.leaves.count = this.quality === 'low' || dark > 0.6 ? 0 : 36;
    for (let i = 0; i < this.leaves.count; i++) {
      const span = 9;
      const y = ((8 - ((this.clock * 0.7 + i * 1.73) % 8)) + 0.5);
      const x = p.x + (((i * 7.31 + this.clock * 0.5) % 2 * span) - span);
      const z = p.z + (((i * 11.17 + this.clock * 0.3) % (2 * span)) - span);
      this.dummy.position.set(x, Math.max(0.2, g.map.ground({ x, z })) + y, z);
      this.dummy.rotation.set(this.clock + i, this.clock * 1.4, i);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.leaves.setMatrixAt(i, this.dummy.matrix);
    }
    this.leaves.instanceMatrix.needsUpdate = true;
  }

  private shadow(x: number, y: number, z: number, size: number) {
    if (this.shadows.count >= 480) return;
    this.dummy.position.set(x, y + 0.014, z);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.setScalar(size);
    this.dummy.updateMatrix();
    this.shadows.setMatrixAt(this.shadows.count++, this.dummy.matrix);
  }

  private scenery() {
    const g = this.game, s = g.s;
    if (this.revision !== g.revision) { this.renderer.shadowMap.needsUpdate = true; this.revision = g.revision; }
    const full = this.renderer.shadowMap.enabled && this.renderer.shadowMap.needsUpdate;
    this.camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    const target = g.target();
    this.shadows.count = 0;
    this.pieces.forEach(b => { b.count = 0; });
    for (let i = 0; i < s.resources.length + s.buildings.length; i++) {
      const o = i < s.resources.length ? s.resources[i] : s.buildings[i - s.resources.length];
      if (o.hp <= 0) continue;
      const tree = o.kind === 'pine' || o.kind === 'birch';
      const key = (o.kind === 'pine' ? `pine${i % 3}` : o.kind) as Piece;
      const batch = this.pieces.get(key)!;
      if (!batch || batch.count >= 300) continue;
      const y = g.map.ground(o);
      this.bounds.center.set(o.x, y + (tree ? 4.5 : 0.75), o.z);
      this.bounds.radius = tree ? 5.6 : 1.7;
      if (!full && (!this.frustum.intersectsSphere(this.bounds) || Math.hypot(o.x - s.player.x, o.z - s.player.z) > 70)) continue;
      this.dummy.position.set(o.x, y, o.z);
      this.dummy.rotation.set(0, -o.yaw, o.hit ? Math.sin(o.hit * 35) * (tree ? 0.035 : 0.09) : 0);
      this.dummy.scale.setScalar(tree ? 0.92 + (i * 11 % 7) * 0.05 : o.kind === 'workbench' ? 1.08 : 1);
      this.dummy.updateMatrix();
      batch.setColorAt(batch.count, o === target ? this.color.setRGB(1.3, 1.18, 1.05) : this.color.setRGB(1, 1, 1));
      batch.setMatrixAt(batch.count++, this.dummy.matrix);
      this.shadow(o.x, y, o.z, tree ? 1.2 : o.kind === 'wall' ? 0.75 : 1.05);
    }
    this.pieces.forEach(b => {
      b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    });
    const pos = g.placement;
    this.preview.visible = !!pos;
    if (pos) {
      const kind = g.heldInfo!.place!;
      this.preview.geometry = this.placeGeos.get(kind)!;
      this.preview.position.set(pos.x, g.map.ground(pos) + 0.03, pos.z);
      this.preview.rotation.y = -pos.yaw;
      this.preview.material.color.setHex(pos.valid ? 0x8fff78 : 0xff3730);
    }
    // Blood left on the grass.
    this.bloodMesh.count = Math.min(80, g.blood.length);
    for (let i = 0; i < this.bloodMesh.count; i++) {
      const b = g.blood[i];
      this.dummy.position.set(b.x, g.map.ground(b) + 0.025, b.z);
      this.dummy.rotation.set(0, i, 0);
      this.dummy.scale.setScalar(b.r);
      this.dummy.updateMatrix();
      this.bloodMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.bloodMesh.instanceMatrix.needsUpdate = true;
  }

  private mobShape(kind: Kind): Shape {
    if (!this.shapes.has(kind)) {
      if (kind === 'wolf' || kind === 'dog') {
        const c = V.canine(kind === 'dog', false);
        this.shapes.set(kind, { body: c.body, eyes: c.eyes, leg: c.paw, legY: 0.61,
          legs: [[-0.21, 0.5], [0.21, 0.5], [-0.21, -0.36], [0.21, -0.36]], scale: kind === 'dog' ? 0.78 : 0.95 });
      } else if (kind === 'brute') {
        const c = V.canine(false, true);
        this.shapes.set(kind, { body: c.body, eyes: c.eyes, leg: c.paw, legY: 0.61,
          legs: [[-0.21, 0.5], [0.21, 0.5], [-0.21, -0.36], [0.21, -0.36]], scale: 1.25 });
      } else if (kind === 'goblin') this.shapes.set(kind, V.goblinModel() as unknown as Shape);
      else if (kind === 'shaman') this.shapes.set(kind, V.shamanModel() as unknown as Shape);
      else this.shapes.set(kind, V.deer() as Shape);
      if (kind === 'boar') this.shapes.set(kind, V.boar() as Shape);
      if (kind === 'ghoul') this.shapes.set(kind, V.ghoul() as Shape);
      if (kind === 'deer') this.shapes.set(kind, V.deer() as Shape);
    }
    return this.shapes.get(kind)!;
  }

  private buildMob(kind: Kind): MobView {
    const shape = this.mobShape(kind);
    const group = new T.Group();
    const mat = this.surface.clone();
    group.add(new T.Mesh(shape.body, mat));
    if (shape.eyes.attributes.position.count) group.add(new T.Mesh(shape.eyes, this.bright));
    const legs = shape.legs.map(([x, z]) => {
      const m = new T.Mesh(shape.leg, mat);
      m.position.set(x, shape.legY, z);
      group.add(m);
      return m;
    });
    group.scale.setScalar(shape.scale);
    this.scene.add(group);
    return { group, legs, mat, kind, lastHp: 999 };
  }

  private updateMob(o: Entity, view: MobView, dt: number) {
    const g = this.game;
    const y = g.map.ground(o);
    if (view.group.position.x === 0 && view.group.position.z === 0) view.group.position.set(o.x, y, o.z);
    this.shadow(o.x, y, o.z, view.kind === 'boar' ? 1.05 : view.kind === 'deer' ? 0.9 : 0.95);
    view.group.position.x = o.x;
    view.group.position.z = o.z;
    view.group.position.y += (y - view.group.position.y) * Math.min(1, dt * 12);
    const interval = o.kind === 'wolf' || o.kind === 'brute' ? Math.max(0.88, 1.65 - g.s.day * 0.045) : 1.3;
    const lunge = Math.sin(Math.PI * clamp((interval - o.cooldown) / 0.3, 0, 1));
    view.group.rotation.set(o.hit ? -0.55 : o.angry ? 0.12 : 0, -o.yaw, 0, 'YXZ');
    const speed = Math.min(1.6, o.stride);
    view.legs.forEach((leg, i) => {
      const dir = i % 2 === (i < 2 ? 0 : 1) ? 1 : -1;
      leg.rotation.x = Math.sin(o.stride) * 0.55 * dir * (speed > 0.05 ? 1 : 0) + lunge * 0.4;
    });
    view.mat.emissive.setHex(o.freeze && o.freeze > 0 ? 0x1e78b8 : o.hit > 0.05 ? 0x991214 : o.kind === 'ghoul' ? 0x121c14 : o.kind === 'dog' ? 0x141218 : 0x0c0714);
  }

  private mobs(dt: number) {
    const s = this.game.s;
    const seen = new Set<number>();
    for (const m of s.mobs) {
      if (m.id === undefined || m.kind === 'dragon') continue;
      seen.add(m.id);
      let view = this.mobViews.get(m.id);
      if (!view || view.kind !== m.kind) {
        if (view) { this.scene.remove(view.group); view.mat.dispose(); }
        view = this.buildMob(m.kind);
        const b = biomeOf(m.x, m.z);
        view.mat.color.setHex([0xffffff, 0xffc070, 0x70a060, 0x9fd0ff, 0xffe66a][b]);
        view.group.scale.multiplyScalar([1, 0.9, 1.15, 1.25, 1][b]);
        this.mobViews.set(m.id, view);
      }
      this.updateMob(m, view, dt);
    }
    for (const [id, view] of this.mobViews) {
      if (!seen.has(id)) {
        this.shadows.count = Math.max(0, this.shadows.count);
        this.scene.remove(view.group);
        view.mat.dispose();
        this.mobViews.delete(id);
      }
    }
    if (s.dog) {
      if (!this.dogView) this.dogView = this.buildMob('dog');
      this.updateMob(s.dog, this.dogView, dt);
      this.dogView.group.visible = true;
    } else if (this.dogView) this.dogView.group.visible = false;
    this.dragonDraw(dt);
    this.shotsDraw(dt);
  }

  private dragonDraw(dt: number) {
    const d = this.game.dragon;
    if (!d) {
      if (this.dragonObj) this.dragonObj.group.visible = false;
      return;
    }
    if (!this.dragonObj) {
      const parts = V.dragonParts();
      const group = new T.Group();
      const mat = this.surface.clone();
      group.add(new T.Mesh(parts.body, mat), new T.Mesh(parts.eyes, this.bright));
      const mkWing = (geo: T.BufferGeometry, x: number) => {
        const pivot = new T.Group();
        pivot.position.set(x, 1.48, -0.65);
        pivot.add(new T.Mesh(geo, mat));
        group.add(pivot);
        return pivot;
      };
      this.dragonObj = { group, wingsL: mkWing(parts.wingL, -0.95), wingsR: mkWing(parts.wingR, 0.95) };
      this.scene.add(group);
    }
    const obj = this.dragonObj;
    obj.group.visible = true;
    const ground = this.game.map.ground(d), y = ground + (d.alt ?? 8);
    obj.group.position.x += (d.x - obj.group.position.x) * Math.min(1, dt * 10);
    obj.group.position.z += (d.z - obj.group.position.z) * Math.min(1, dt * 10);
    obj.group.position.y += (y - obj.group.position.y) * Math.min(1, dt * 6);
    obj.group.rotation.set(d.alt !== undefined && d.alt < 4 ? -0.18 : 0.06, -d.yaw, Math.sin(this.clock * 1.5) * 0.07, 'YXZ');
    obj.group.scale.setScalar(1.45);
    const flap = Math.sin(d.stride || this.clock * 5) * 0.52;
    obj.wingsL.rotation.z = -flap; obj.wingsR.rotation.z = flap;
    this.shadow(d.x, ground, d.z, 3.1 * clamp(1.2 - (d.alt || 5) / 30, 0.35, 1.2));
  }

  private shotGeometry(kind: ShotKind) {
    let geo = this.shotGeos.get(kind);
    if (!geo) {
      const shapes: Record<string, number[][]> = {
        arrow: [[0, 0, 0, 0.06, 0.06, 0.9], [0, 0, -0.5, 0.14, 0.1, 0.16]],
        bolt: [[0, 0, 0, 0.08, 0.08, 0.85], [0, 0, -0.5, 0.16, 0.12, 0.2]],
        fire: [[0, 0, 0, 0.44, 0.44, 0.44]],
        ice: [[0, 0, 0, 0.3, 0.3, 0.6]],
        dragon: [[0, 0, 0, 0.85, 0.85, 0.85]],
        shaman: [[0, 0, 0, 0.44, 0.44, 0.44]],
      };
      const geoB = new T.BoxGeometry(1, 1, 1);
      void geoB; geoB.dispose();
      const parts = shapes[kind];
      const merged: T.BufferGeometry[] = parts.map(([x, y, z, sx, sy, sz]) => new T.BoxGeometry(sx, sy, sz).translate(x, y, z));
      // Merge box geometries without extra deps.
      let count = 0;
      for (const m of merged) count += m.attributes.position.count;
      const pos = new Float32Array(count * 3), norm = new Float32Array(count * 3), ind: number[] = [];
      let vOff = 0, off = 0;
      for (const m of merged) {
        pos.set(m.attributes.position.array as ArrayLike<number>, off * 3);
        norm.set(m.attributes.normal.array as ArrayLike<number>, off * 3);
        const idx = m.index!;
        for (let k = 0; k < idx.count; k++) ind.push(idx.getX(k) + vOff);
        off += m.attributes.position.count; vOff += m.attributes.position.count; m.dispose();
      }
      geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.BufferAttribute(norm, 3));
      geo.setIndex(ind);
      this.shotGeos.set(kind, geo);
    }
    return geo;
  }

  private shotsDraw(dt: number) {
    void dt;
    const seen = new Set<number>();
    for (const s of this.game.shots) {
      seen.add(s.id);
      let grp = this.shotMeshes.get(s.id);
      if (!grp || this.shotKinds.get(s.id) !== s.kind) {
        if (grp) { this.scene.remove(grp); grp.children.forEach(c => { if (c instanceof T.Mesh) (c.material as T.Material).dispose(); }); }
        grp = new T.Group();
        const color = s.kind === 'fire' ? 0xff7a14 : s.kind === 'ice' ? 0x4de8ff : s.kind === 'dragon' ? 0xff4d0d : s.kind === 'shaman' ? 0xc14dff : 0xd9a468;
        const mat = new T.MeshBasicMaterial({ color });
        grp.add(new T.Mesh(this.shotGeometry(s.kind), mat));
        this.scene.add(grp);
        this.shotMeshes.set(s.id, grp);
        this.shotKinds.set(s.id, s.kind);
      }
      grp.position.set(s.x, s.y, s.z);
      if (s.kind === 'arrow' || s.kind === 'bolt' || s.kind === 'ice') grp.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz);
      else grp.rotation.set(this.clock * 5, this.clock * 7, 0);
      if ((s.kind === 'fire' || s.kind === 'dragon' || s.kind === 'shaman') && Math.random() < 0.7) {
        this.particles.push({ x: s.x, y: s.y, z: s.z, dx: (Math.random() - 0.5) * 0.8, dy: (Math.random() - 0.5) * 0.8, dz: (Math.random() - 0.5) * 0.8,
          color: s.kind === 'shaman' ? 0xb95cff : 0xff9a20, life: 0.28, max: 0.28 });
      }
    }
    for (const [id, grp] of this.shotMeshes) {
      if (!seen.has(id)) {
        this.scene.remove(grp);
        grp.children.forEach(c => { if (c instanceof T.Mesh) (c.material as T.Material).dispose(); });
        this.shotMeshes.delete(id); this.shotKinds.delete(id);
      }
    }
  }

  private drops() {
    const s = this.game.s;
    const seen = new Set<number>();
    for (const d of s.drops) {
      seen.add(d.id);
      let g = this.dropViews.get(d.id);
      if (!g) {
        g = new T.Group();
        const mat = new T.MeshLambertMaterial({ map: this.texture, vertexColors: true, emissive: new T.Color(0x221608) });
        const mesh = new T.Mesh(this.geometryFor(d.item), mat);
        const box = new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position as T.BufferAttribute);
        const size = box.getSize(new T.Vector3());
        mesh.scale.setScalar(0.95 / Math.max(size.x, size.y, size.z, 0.3));
        g.add(mesh);
        this.scene.add(g);
        this.dropViews.set(d.id, g);
      }
      const ground = this.game.map.ground(d);
      g.position.set(d.x, ground + 0.42 + Math.sin(this.clock * 3 + d.id) * 0.09, d.z);
      g.rotation.y = this.clock * 1.7 + d.id;
      this.shadow(d.x, ground, d.z, 0.42);
    }
    for (const [id, group] of this.dropViews) {
      if (!seen.has(id)) { this.scene.remove(group); group.children.forEach(c => { if (c instanceof T.Mesh) c.material && (c.material as T.Material).dispose(); }); this.dropViews.delete(id); }
    }
  }

  private friends(dt: number) {
    const list = this.getRemotes();
    const seen = new Set<string>();
    for (const r of list) {
      seen.add(r.id);
      let view = this.remotes.get(r.id);
      if (!view) {
        const group = new T.Group();
        const mat = this.surface.clone();
        const torso = new T.Mesh(this.survivor.torso, mat); torso.position.y = 0.68;
        const legs = [0, 1].map(i => {
          const pivot = new T.Group();
          pivot.position.set(i ? 0.16 : -0.16, 0.68, 0);
          pivot.add(new T.Mesh(this.survivor.leg, mat));
          group.add(pivot);
          return pivot;
        });
        const arms = [0, 1].map(i => {
          const pivot = new T.Group();
          pivot.position.set(i ? 0.4 : -0.4, 1.22, 0);
          pivot.add(new T.Mesh(this.survivor.arm, mat));
          group.add(pivot);
          return pivot;
        });
        const itemHolder = new T.Group();
        itemHolder.position.set(0, -0.55, -0.12);
        arms[1].add(itemHolder);
        const label = makeNameTag(r.name);
        label.position.set(0, 2.42, 0);
        group.add(torso, label);
        group.position.set(r.x, this.game.map.ground(r), r.z);
        this.scene.add(group);
        view = { group, legs, arms, mat, itemKey: '', itemHolder, label, px: r.x, pz: r.z };
        this.remotes.set(r.id, view);
      }
      view.label.visible = distance(this.game.s.player, r) > 1.8;
      const ground = this.game.map.ground(r);
      view.group.position.x += (r.x - view.group.position.x) * Math.min(1, dt * 12);
      view.group.position.z += (r.z - view.group.position.z) * Math.min(1, dt * 12);
      view.group.position.y += (ground - view.group.position.y) * Math.min(1, dt * 12);
      view.group.rotation.y = -r.yaw;
      const moved = distance({ x: r.x, z: r.z }, { x: view.px, z: view.pz });
      view.px = r.x; view.pz = r.z;
      const walkPhase = this.clock * 9;
      view.legs.forEach((leg, i) => { leg.rotation.x = (moved > 0.004 ? Math.sin(walkPhase) * 0.6 : 0) * (i ? 1 : -1); });
      view.arms[0].rotation.x = (moved > 0.004 ? -Math.sin(walkPhase) * 0.5 : 0);
      view.arms[1].rotation.x = -0.7 - Math.sin(walkPhase) * (moved > 0.004 ? 0.25 : 0);
      const key = r.held || 'none';
      if (key !== view.itemKey) {
        view.itemKey = key;
        view.itemHolder.clear();
        if (r.held) {
          const m = new T.Mesh(this.geometryFor(r.held), this.surface);
          m.scale.setScalar(0.55);
          m.rotation.x = 0.4;
          view.itemHolder.add(m);
        }
      }
    }
    for (const [id, view] of this.remotes) {
      if (!seen.has(id)) { this.scene.remove(view.group); view.mat.dispose(); this.remotes.delete(id); }
    }
  }

  private phantom() {
    const s = this.game.shadow;
    this.shadowFigure.visible = !!(s && s.phase === 'appear');
    if (s && s.phase === 'appear') {
      this.shadowFigure.position.set(s.x, this.game.map.ground(s) + Math.sin(this.clock * 2) * 0.03, s.z);
      this.shadowFigure.lookAt(this.game.s.player.x, this.shadowFigure.position.y, this.game.s.player.z);
    }
  }

  private effects(dt: number) {
    for (const burst of this.game.bursts.splice(0)) {
      for (let i = 0; i < burst.count; i++) {
        const a = Math.random() * TAU;
        this.particles.push({ x: burst.x, z: burst.z, y: burst.y, dx: Math.cos(a) * 2.2, dz: Math.sin(a) * 2.2,
          dy: Math.random() * 3.2, life: 0.4 + Math.random() * 0.3, max: 0.7, color: burst.color });
      }
    }
    this.specks.count = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0 || this.specks.count >= 320) { this.particles.splice(i, 1); continue; }
      p.x += dt * p.dx; p.y += dt * p.dy; p.z += dt * p.dz;
      if (p.smoke) { p.dx += dt * 0.3; } else if (p.color !== 0xffc528) p.dy -= dt * 10;
      const ratio = p.life / p.max;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.life * 5, i, p.life * i);
      this.dummy.scale.setScalar(p.smoke ? (1 - ratio) * 0.3 + 0.08 : ratio * (p.color === 0xffc528 ? 0.12 : 0.22));
      this.dummy.updateMatrix();
      this.specks.setColorAt(this.specks.count, this.color.setHex(p.color));
      this.specks.setMatrixAt(this.specks.count++, this.dummy.matrix);
    }
    this.specks.instanceMatrix.needsUpdate = true;
    if (this.specks.instanceColor) this.specks.instanceColor.needsUpdate = true;
  }

  private hand() {
    const g = this.game;
    const held = g.held;
    const key = held ? `${held.id}` : 'hand';
    if (key !== this.handKey) {
      this.handKey = key;
      if (this.handItem) { this.handGroup.remove(this.handItem); }
      this.handGroup.clear();
      const armGeo = new T.BoxGeometry(0.2, 0.85, 0.2);
      const sleeve = new T.Mesh(armGeo, new T.MeshLambertMaterial({ color: 0x2b666a }));
      const fist = new T.Mesh(new T.BoxGeometry(0.24, 0.24, 0.24), new T.MeshLambertMaterial({ color: 0xe9b48b }));
      if (key === 'hand') {
        fist.position.set(0, 0, 0);
        const thumb = new T.Mesh(new T.BoxGeometry(0.1, 0.15, 0.12), fist.material);
        thumb.position.set(-0.13, 0.04, -0.06);
        fist.add(thumb);
        sleeve.position.set(0.03, -0.5, 0.14);
        sleeve.rotation.x = -0.35;
        this.handGroup.add(fist, sleeve);
      } else {
        this.handItem = new T.Mesh(this.geometryFor(held!.id), this.surface);
        const info = g.heldInfo!;
        if (info.group === 'tool' || info.group === 'weapon') {
          this.handGroup.add(this.handItem);
          fist.position.set(0.03, -0.36, 0.05);
          sleeve.position.set(0.09, -0.82, 0.22);
          sleeve.rotation.x = -0.42;
          sleeve.rotation.z = 0.16;
        } else {
          this.handItem.scale.setScalar(0.85);
          this.handItem.position.set(-0.02, 0.08, -0.02);
          fist.scale.set(0.85, 0.65, 0.9);
          fist.position.set(0, -0.18, 0.1);
          sleeve.position.set(0.05, -0.66, 0.25);
          sleeve.rotation.x = -0.45;
        }
        this.handGroup.add(fist, sleeve, this.handItem);
      }
    }
    const aspect = this.camera.aspect;
    const scale = clamp(aspect * 0.72, 0.58, 0.98);
    const swing = Math.sin(Math.PI * g.swing);
    const bob = Math.sin(g.stride) * g.speed * 0.009;
    const walk = Math.sin(g.stride * 0.5) * g.speed * 0.006;
    const isTool = g.heldInfo?.group === 'tool' || g.heldInfo?.group === 'weapon' || g.heldInfo?.group === 'magic';
    this.handGroup.scale.setScalar(key === 'hand' ? scale * 0.88 : scale * (isTool ? 0.96 : 0.9));
    const isStaff = g.heldInfo?.group === 'magic';
    const baseY = key === 'hand' ? -0.52 : isStaff ? -0.68 : isTool ? -0.6 : -0.52;
    this.handGroup.position.set(aspect * (key === 'hand' ? 0.52 : 0.62) + walk - swing * scale * 0.45,
      baseY - bob + Math.sin(this.clock * 2) * 0.01 + (key === 'hand' ? swing * 0.15 : 0), 0);
    if (key === 'hand') this.handGroup.position.z = swing * -0.25;
    this.handGroup.rotation.set((isStaff ? -0.65 : isTool ? -0.35 : key === 'hand' ? 0.1 : -0.25) - swing * (isTool ? 0.85 : 1.1), isTool ? -0.38 : -0.2, isTool ? -0.2 + swing * 0.4 : 0, 'YXZ');
  }

  render(dt: number) {
    this.clock += dt;
    this.adaptResolution(dt);
    const p = this.game.s.player;
    const bob = Math.sin(this.game.stride) * this.game.speed * 0.009;
    this.camY += (this.game.y - this.camY) * Math.min(1, dt * (this.game.velocity !== 0 ? 32 : 13));
    this.fall = this.game.s.hp <= 0 ? Math.min(1, this.fall + 0.025) : 0;
    const f = this.fall * this.fall;
    this.camera.position.set(p.x, this.camY + 1.61 + bob - 1.3 * f, p.z);
    this.camera.rotation.set(p.pitch + this.game.hurt * 0.03, -p.yaw, this.game.hurt * 0.04 + 1.25 * f, 'YXZ');
    this.hand();
    this.lightScene(dt);
    this.scenery();
    this.mobs(dt);
    this.drops();
    this.friends(dt);
    this.phantom();
    this.effects(dt);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.hud, this.handCamera);
  }

  private adaptResolution(dt: number) {
    if (this.quality === 'normal' && this.ratio > 0.6 && this.clock > 0.35) {
      this.frameTime += dt; this.frames++;
      if (this.frameTime > 1.35) {
        const fps = this.frames / this.frameTime;
        if (fps < 26) { this.ratio = Math.max(0.6, this.ratio * (fps < 13 ? 0.6 : 0.82)); this.resize(); }
        this.frameTime = this.frames = 0;
      }
    }
  }

  dispose() {
    const all = new Set<T.Material | T.BufferGeometry | T.InstancedMesh>();
    for (const scene of [this.hud, this.scene]) {
      scene.traverse(node => {
        if (node instanceof T.InstancedMesh) all.add(node);
        if (node instanceof T.Mesh || node instanceof T.Points) {
          if (![...this.itemCache.values()].includes(node.geometry)) all.add(node.geometry);
          all.add(node.material);
        }
      });
    }
    all.forEach(x => x.dispose());
    this.itemCache.forEach(g => g.dispose());
    this.dropGeo.clear();
    for (const view of this.remotes.values()) { view.label.material.map?.dispose(); view.label.material.dispose(); }
    for (const view of this.mobViews.values()) view.mat.dispose();
    this.texture.dispose(); this.glow.dispose(); this.glowMap.dispose(); this.sun.shadow.dispose(); this.renderer.dispose();
  }
}

// Small local helper for the tall scare shadow so Blocks stays private to voxels.ts.
class BlocksLike {
  makeShadow() {
    const g = new T.Group();
    const black = new T.MeshBasicMaterial({ color: 0x07060d });
    const torso = new T.Mesh(new T.BoxGeometry(0.62, 2.2, 0.38), black); torso.position.y = 2.1;
    const head = new T.Mesh(new T.BoxGeometry(0.62, 0.68, 0.58), black); head.position.y = 3.48;
    const eyeMat = new T.MeshBasicMaterial({ color: 0xffffff });
    const eye1 = new T.Mesh(new T.BoxGeometry(0.13, 0.09, 0.05), eyeMat); eye1.position.set(-0.15, 3.52, 0.3);
    const eye2 = eye1.clone(); eye2.position.x = 0.15;
    for (const s of [-1, 1]) {
      const arm = new T.Mesh(new T.BoxGeometry(0.16, 2.5, 0.16), black); arm.position.set(s * 0.48, 1.95, 0.05);
      g.add(arm);
      const leg = new T.Mesh(new T.BoxGeometry(0.2, 1.5, 0.2), black); leg.position.set(s * 0.2, 0.55, 0);
      g.add(leg);
    }
    g.add(torso, head, eye1, eye2);
    return g;
  }
}
