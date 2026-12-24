import { cityCell } from './extra';
import * as T from 'three';
import { CELL, EXTENT, TAU, Terrain, randomSource } from './world';

const FLAT = 0, GRASS = 1, BARK = 2, STONE = 3, LEAF = 4, SOIL = 5, WOOD = 6, SNOW = 7, BIRCH = 8, PLANK = 9;

// Eight small, tileable pixel patterns in one atlas keep the world on one material.
export function atlas() {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const rnd = randomSource(1287);
  for (let i = 1; i < 10; i++) {
    for (let k = 0; k < 140; k++) {
      const alpha = rnd() * [0, 0.15, 0.32, 0.14, 0.31, 0.24, 0.16, 0.08, 0.06, 0.22][i];
      const w = rnd() > 0.55 && i !== BARK ? 2 : 1;
      const h = i === BARK || i === WOOD ? 1 + Math.floor(rnd() * 7) : rnd() > 0.72 ? 2 : 1;
      ctx.fillStyle = `rgba(10,15,32,${alpha})`;
      ctx.fillRect(i * 16 + Math.floor(rnd() * (17 - w)), Math.floor(rnd() * 16), w, h);
    }
  }
  ctx.fillStyle = 'rgba(30,30,35,0.32)'; for (let y=2;y<15;y+=4) ctx.fillRect(8*16+3, y, 9, 1);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = T.NearestFilter;
  map.minFilter = T.NearestMipmapLinearFilter;
  return map;
}

// Merge the faces instead of submitting a separate draw call for every voxel.
class Blocks {
  private pos: number[] = [];
  private colors: number[] = [];
  private uv: number[] = [];
  private index: number[] = [];
  private color = new T.Color();

  face(corners: number[], color: number, tile: number, shade = 1) {
    const n = this.pos.length / 3;
    this.pos.push(...corners);
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    const { r, g, b } = this.color.setHex(color);
    this.colors.push(r * shade, g * shade, b * shade, r * shade, g * shade, b * shade, r, g, b, r, g, b);
    const a = (tile + 0.035) / 10, z = (tile + 0.965) / 10;
    this.uv.push(a, 0.035, z, 0.035, z, 0.965, a, 0.965);
  }

  top(x: number, y: number, z: number, w: number, d: number, c: number, tile = FLAT) {
    const l = x - w / 2, r = x + w / 2, b = z - d / 2, f = z + d / 2;
    this.face([l,y,f, r,y,f, r,y,b, l,y,b], c, tile);
  }

  // y is the base of the box; x and z are its center.
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: number, tile = FLAT, shade = 0.92) {
    const l = x - w / 2, r = x + w / 2, b = z - d / 2, f = z + d / 2, t = y + h;
    this.top(x, t, z, w, d, c, tile);
    this.face([l,y,b, r,y,b, r,y,f, l,y,f], c, tile);
    this.face([l,y,f, r,y,f, r,t,f, l,t,f], c, tile, shade);
    this.face([r,y,b, l,y,b, l,t,b, r,t,b], c, tile, shade);
    this.face([l,y,b, l,y,f, l,t,f, l,t,b], c, tile, shade);
    this.face([r,y,f, r,y,b, r,t,b, r,t,f], c, tile, shade);
  }

  finish() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

export function island(map: Terrain) {
  const g = new Blocks();
  const herbs = new Blocks();
  const rand = randomSource(map.seed + 709);
  const pick = (list: number[]) => list[Math.floor(list.length * rand())];
  const grasses = [0x94bc4c, 0x98c853, 0x99c151, 0x86b345, 0x8db84b];
  for (let i = -EXTENT; i <= EXTENT; i++) {
    for (let j = -EXTENT; j <= EXTENT; j++) {
      const x = i * CELL, z = j * CELL, y = map.height(x, z);
      if (y < 0) continue;
      const sand = y < 1;
      // Биомы: восток пустыня, запад лес, север снег, юг поля
      const biome = Math.hypot(x, z) < 14 ? 0 : Math.abs(x) > Math.abs(z) ? (x > 0 ? 1 : 2) : (z < 0 ? 3 : 4);
      const lands = [grasses, [0xe8c070, 0xddb35f], [0x4f7f36, 0x42702f], [0xf4f8fb, 0xdfeaf2], [0xd2bd45, 0xdfcb58]];
      const town = cityCell(x, z);
      const color = town ? (town === 2 ? 0x9a6b42 : 0xb0aca0) : sand ? pick([0xf5d59b, 0xf3ce8d, 0xead196]) : pick(lands[biome]);
      g.top(x, y, z, CELL, CELL, color, sand || biome === 1 ? STONE : biome === 3 ? SNOW : GRASS);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const floor = map.height(x + dx * CELL, z + dz * CELL);
        if (floor >= y) continue;
        const a = x + (dx - dz) * CELL / 2, b = x + (dx + dz) * CELL / 2;
        const u = z + (dz + dx) * CELL / 2, v = z + (dz - dx) * CELL / 2;
        const lip = sand ? y : y - 0.13;
        g.face([a,floor,u, b,floor,v, b,lip,v, a,lip,u], sand ? color : 0x92603d, sand ? STONE : SOIL, 0.57);
        if (!sand) g.face([a,lip,u, b,lip,v, b,y,v, a,y,u], color, GRASS, 0.64);
      }
      if (town || sand || biome === 1 || biome === 3 || (Math.hypot(x, z) > 22 && rand() < 0.62)) continue;
      const count = 1 + Math.floor(rand() * 3);
      for (let k = 0; k < count; k++) {
        const px = x + (rand() - 0.5) * 1.28, pz = z + (rand() - 0.5) * 1.28;
        const h = 0.11 + rand() * 0.25;
        const leaf = pick([0x639332, 0x8bb42e, 0xaac133, 0x538b37, 0xb6c947]);
        const type = rand();
        if (type < 0.075) {
          herbs.box(px, y, pz, 0.04, h, 0.04, 0x48843b);
          herbs.box(px, y + h - 0.04, pz, 0.17, 0.085, 0.16, pick([0xfff5db, 0xffb332, 0xff6041, 0xfffcef]));
          herbs.box(px, y + h + 0.04, pz, 0.085, 0.035, 0.085, 0xffae1d);
        } else if (type < 0.14) {
          herbs.box(px, y, pz, 0.19, 0.09, 0.14, 0x999288, STONE);
        } else {
          for (let a = -1; a <= 1; a++) {
            const x1 = px + a * 0.085, z1 = pz + a * 0.048, t = y + h * (a === 0 ? 1.08 : 0.7);
            herbs.face([x1,y,z1, x1+0.078,y,z1, x1+0.078,t,z1, x1,t,z1], leaf, FLAT, 0.38);
          }
          herbs.face([px,y,pz+0.08, px,y,pz-0.08, px,y+h,pz-0.08, px,y+h,pz+0.08], leaf, FLAT, 0.38);
        }
      }
    }
  }
  return { ground: g.finish(), herbs: herbs.finish() };
}

export function distantTrees() {
  const g = new Blocks();
  g.box(0, 0, 0, 0.72, 2.7, 0.72, 0x71462b, BARK);
  for (let i = 0; i < 4; i++) {
    const w = 3.9 - i * 0.86;
    g.box(0, 2.4 + i * 1.36, 0, w, 1.37, w, [0x25613c, 0x2c774b, 0x438842, 0x5e9d4a][i], LEAF);
  }
  return g.finish();
}

export function pine(variant: number) {
  const g = new Blocks();
  const rnd = randomSource(863 + variant * 471);
  g.box(0, -0.28, 0, 0.69, 5.9, 0.69, 0x865137, BARK);
  g.box(0, 0, 0, 0.88, 0.33, 0.88, 0x60412c, BARK);
  for (let i = 0; i < 7; i++) {
    const side = i % 2 ? 1 : -1;
    g.box(side * 0.3, 0.24 + rnd() * 1.85, (rnd() - 0.5) * 0.53, 0.16, 0.33 + rnd() * 0.86, 0.17, 0x653e2c, BARK);
  }
  const palette = [[0x216040, 0x2d7942, 0x408646, 0x619e43, 0x81b341],
    [0x124e43, 0x16634a, 0x237653, 0x3f9157, 0x65a54a],
    [0x255037, 0x366a43, 0x4f833e, 0x689139, 0x8ca83e]][variant];
  for (let i = 0; i < 4; i++) {
    const w = 3.65 - i * 0.73;
    const y = 2.5 + i * 1.13;
    const color = palette[i];
    g.box(0, y, 0, w, 0.75, w * 0.67, color, LEAF, 0.58);
    g.box(0, y + 0.03, 0, w * 0.63, 0.68, w, color, LEAF, 0.68);
    g.box(0, y + 0.65, 0, w * 0.72, 0.72, w * 0.72, palette[i + 1], LEAF, 0.62);
    for (let a = 0; a < 4; a++) {
      const k = (a * 0.25 + (rnd() - 0.5) * 0.13) * TAU;
      const side = 0.45 + rnd() * 0.45;
      g.box(Math.cos(k) * w * 0.49, y - rnd() * 0.28, Math.sin(k) * w * 0.49,
        side, 0.53 + rnd() * 0.21, side, rnd() > 0.55 ? color : palette[i + 1], LEAF, 0.47);
    }
  }
  g.box(0, 7.08, 0, 0.76, 0.92, 0.76, palette[4], LEAF);
  return g.finish();
}

export function boulder() {
  const g = new Blocks();
  g.box(0, -0.2, 0, 1.45, 0.86, 1.34, 0x77777c, STONE);
  g.box(-0.14, 0.53, -0.06, 1.02, 0.56, 0.96, 0x9b9c9d, STONE);
  g.box(0.39, 0.46, 0.19, 0.67, 0.41, 0.7, 0x82878a, STONE);
  g.box(-0.27, 0.08, 0.48, 0.98, 0.54, 0.63, 0x99938b, STONE);
  g.box(0.52, 0, 0.63, 0.55, 0.33, 0.46, 0x747471, STONE);
  g.box(-0.16, 0.81, 0.13, 0.69, 0.33, 0.46, 0xb1ada0, STONE);
  g.box(-0.33, 0.36, 0.77, 0.25, 0.11, 0.082, 0xdfd6c3);
  g.box(-0.48, 0.25, 0.8, 0.14, 0.11, 0.06, 0xb3aca0);
  return g.finish();
}

export function bush() {
  const g = new Blocks();
  g.box(0, 0.04, 0, 1.38, 0.61, 1.13, 0x38803c, LEAF, 0.46);
  g.box(-0.14, 0.64, 0, 0.88, 0.32, 0.81, 0x7aad30, LEAF);
  g.box(0.28, 0.21, 0.24, 0.66, 0.55, 0.88, 0x629c32, LEAF);
  g.box(-0.57, 0.05, 0.3, 0.49, 0.51, 0.84, 0x599435, LEAF);
  for (let i = 0; i < 9; i++) {
    const x = 0.67 * Math.sin(i * TAU / 9), z = 0.61 * Math.cos(i * TAU / 9);
    const y = 0.26 + (i % 3) * 0.18;
    g.box(x, y, z, 0.21, 0.23, 0.21, i % 2 ? 0xe8202c : 0xff4833);
    g.box(x + 0.06, y + 0.19, z, 0.075, 0.06, 0.085, 0xff9271);
  }
  g.box(0, 0.89, 0.14, 0.23, 0.24, 0.23, 0xff2437);
  g.box(-0.28, 0.86, -0.1, 0.19, 0.19, 0.19, 0xd71635);
  return g.finish();
}

export function firePit() {
  const g = new Blocks();
  for (let i = 0; i < 9; i++) {
    const a = i * TAU / 9;
    g.box(Math.cos(a) * 0.64, 0, Math.sin(a) * 0.64, 0.37, i % 2 ? 0.23 : 0.28, 0.37, i % 2 ? 0x716866 : 0x93918a, STONE);
  }
  for (const sign of [-1, 1]) {
    g.box(sign * 0.23, 0.04, 0, 0.23, 0.24, 1.09, 0x773415, BARK);
    g.box(0, 0.27, sign * 0.21, 1.11, 0.21, 0.21, 0x93542d, BARK);
  }
  return g.finish();
}

export function fireLight() {
  const g = new Blocks();
  g.box(0, 0, 0, 0.63, 0.31, 0.63, 0xff7417, FLAT, 0.64);
  g.box(0, 0.16, 0, 0.42, 0.4, 0.47, 0xffab0f);
  g.box(0.09, 0.49, -0.04, 0.22, 0.24, 0.23, 0xffcb28);
  g.box(0.04, 0.72, -0.06, 0.14, 0.14, 0.14, 0xff8920);
  for (let i = 0; i < 4; i++) {
    const x = Math.sin(i * Math.PI / 2), z = Math.cos(i * Math.PI / 2);
    g.box(x * 0.25, 0.02, z * 0.25, 0.26, 0.39, 0.26, 0xffdc23);
    g.box(x * 0.34, 0.01, z * 0.34, 0.15, 0.21, 0.15, 0xfffcb7);
    g.box(x * 0.25 - z * 0.24, 0.18, z * 0.25 + x * 0.24, 0.13, i % 2 ? 0.3 : 0.45, 0.13, 0xff8c0d);
    g.box(x * 0.27 + z * 0.07, 0.41, z * 0.27 - x * 0.07, 0.12, 0.11, 0.12, 0xffef53);
  }
  return g.finish();
}

export function fence() {
  const g = new Blocks();
  for (let i = -2; i <= 2; i++) {
    const h = i % 2 ? 1.55 : 1.75;
    g.box(i * 0.29, -0.22, 0, 0.28, h + 0.22, 0.29, i % 2 ? 0x85502f : 0xa86c37, BARK);
    g.box(i * 0.29, h, 0, 0.22, 0.14, 0.22, 0xe8ae6b, WOOD);
    g.box(i * 0.29, h + 0.14, 0, 0.115, 0.22, 0.115, 0xffcc89, WOOD);
  }
  for (const y of [0.26, 1.15]) g.box(0, y, 0, 1.48, 0.19, 0.4, 0x683a21, BARK);
  return g.finish();
}

export function canine(dog: boolean, brute: boolean) {
  const g = new Blocks(), paw = new Blocks(), eyes = new Blocks();
  const fur = dog ? 0x767982 : brute ? 0x3b243d : 0x24213a;
  const dark = dog ? 0x44485a : 0x161725;
  const light = dog ? 0xffefd3 : brute ? 0x884255 : 0x544764;
  g.box(0, 0.46, 0.08, 0.66, 0.62, 1.34, fur, STONE);
  g.box(0, 0.48, -0.36, 0.73, 0.69, 0.59, light, STONE);
  g.box(0, 0.55, -0.53, 0.77, 0.16, 0.44, dog ? 0xd44626 : dark);
  g.box(0, 0.72, -0.58, 0.79, 0.64, 0.71, fur, STONE);
  g.box(0, 0.73, -0.9, 0.74, 0.24, 0.23, light);
  g.box(0, 0.74, -1.03, 0.38, 0.28, 0.4, light);
  g.box(0, 0.9, -1.24, 0.23, 0.13, 0.11, 0x17151e);
  for (const side of [-1, 1]) {
    g.box(side * 0.28, 1.34, -0.45, 0.19, 0.32, 0.25, dark);
    g.box(side * 0.28, 1.35, -0.58, 0.11, 0.22, 0.07, light);
    g.box(side * 0.24, 1.02, -0.94, 0.21, 0.16, 0.07, dark);
    eyes.box(side * 0.21, 1.037, -0.982, 0.13, 0.093, 0.05, dog ? 0x9cddff : 0xff381d);
    if (!dog) {
      g.box(side * 0.17, 0.63, -1.15, 0.086, 0.18, 0.09, 0xffefda);
      for (let i = 0; i < 3; i++) {
        g.box(side * 0.31, 0.91, i * 0.26, 0.18, (brute ? 0.71 : 0.44) - i * 0.07, 0.18, brute ? 0xd94a38 : 0x6e4c95);
      }
    }
  }
  g.box(0, 0.78, 0.84, 0.24, 0.23, 0.41, dark);
  g.box(0, 0.88, 1.02, 0.23, 0.42, 0.26, light);
  paw.box(0, -0.57, 0, 0.22, 0.59, 0.23, fur);
  paw.box(0, -0.61, -0.046, 0.24, 0.17, 0.33, dog ? light : dark);
  return { body: g.finish(), eyes: eyes.finish(), paw: paw.finish() };
}

export function handAxe(level: number) {
  const g = new Blocks();
  const edge = [0, 0xe0e0d5, 0xffce7c, 0x9eefff, 0xfdc0ff][level];
  const iron = [0, 0x74808d, 0xbf7840, 0x439bab, 0x9956af][level];
  g.box(0, -0.28, 0, 0.115, 1.53, 0.122, 0x955329, WOOD);
  g.box(-0.038, 0.08, 0.059, 0.026, 0.76, 0.012, 0xe59b52, WOOD);
  g.box(0, -0.55, 0.08, 0.34, 0.62, 0.27, 0x28445a, WOOD);
  g.box(0, -0.16, 0.075, 0.36, 0.14, 0.29, 0x78361d, WOOD);
  g.box(0, -0.02, 0.075, 0.33, 0.085, 0.27, 0xe3a563);
  g.box(0, 0.06, 0.025, 0.33, 0.24, 0.25, 0x43291f, BARK);
  g.box(-0.085, 0.19, 0.11, 0.22, 0.14, 0.15, 0x915536, WOOD);
  for (let i = 0; i < 4; i++) g.box(-0.145, 0.045 + i * 0.067, -0.012, 0.11, 0.059, 0.17, 0x63351d);
  for (let i = 0; i < 3; i++) g.box(0, 0.742 + i * 0.055, 0, 0.15, 0.05, 0.15, i === 1 ? 0xff9a3f : 0xb53419);
  g.box(0, 0.91, 0, 0.39, 0.247, 0.217, 0x515967, STONE);
  g.box(0, 0.89, 0, 0.18, 0.29, 0.237, iron, STONE);
  g.box(0.16, 0.929, 0, 0.105, 0.209, 0.239, 0x8c9bac);
  g.box(-0.25, 0.855, 0, 0.29, 0.337, 0.186, iron, STONE);
  g.box(-0.35, 0.805, 0, 0.189, 0.419, 0.15, iron, STONE);
  g.box(-0.414, 0.743, 0, 0.12, 0.497, 0.121, edge, STONE);
  g.box(-0.484, 0.786, 0, 0.045, 0.41, 0.063, 0xfff9e5);
  g.box(-0.34, 0.764, 0, 0.081, 0.079, 0.148, edge);
  g.box(0, 1.023, 0.123, 0.063, 0.061, 0.022, edge);
  return g.finish();
}

export function highlands() {
  const g = new Blocks();
  const rnd = randomSource(2785);
  for (let ring = 0; ring < 2; ring++) {
    const r = ring ? 130 : 155;
    const count = 390;
    for (let i = 0; i < count; i++) {
      const a = TAU * i / count, x = Math.sin(a) * r, z = -Math.cos(a) * r;
      const peak = Math.max(0, 1 - Math.abs(Math.sin(a * 3 + 0.86))) ** 1.7;
      const h = Math.round(ring ? 3 + 6 * Math.abs(Math.cos(6 * a)) + rnd() * 2 : 11 + 24 * peak + Math.cos(a * 13) * 3 + rnd() * 3);
      const w = ring ? 3.2 : 4.4;
      const snow = h > 21 ? 1 + Math.floor((h - 21) * 0.45 + rnd() * 2.5) : 0;
      g.box(x, -5, z, w, h + 5 - snow, w, ring ? 0x4d8275 : 0x8694ae, STONE);
      if (snow) g.box(x, h - snow, z, w, snow, w, 0xfffbfa, SNOW);
      if (ring) {
        for (let k = 0; k < 2; k++) {
          const px = x + k * 1.5 - 1, pz = z + (k - 1) * 0.82;
          g.box(px, h, pz, 1.5, 1.3, 1.54, 0x29594c);
          g.box(px, h + 1.3, pz, 0.83, 0.5 + rnd() * 1.44, 0.83, 0x407665);
        }
      }
    }
  }
  return g.finish();
}

export function clouds() {
  const g = new Blocks();
  const rnd = randomSource(575);
  for (let i = 0; i < 32; i++) {
    const a = i * TAU / 32, r = 36 + rnd() * 42;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, h = 14 + rnd() * 19;
    for (let j = 0; j < 5; j++) {
      g.box(x + j * 3, h, z + rnd() * 4, 3 + rnd() * 7, 0.6 + rnd() * 3, 4.6, 0xfff6e2, FLAT, 0.91);
    }
  }
  return g.finish();
}
export function birch() {
  const g = new Blocks();
  g.box(0, -0.28, 0, 0.5, 5.3, 0.5, 0xf3f0e6, BIRCH);
  g.box(0, 0, 0, 0.68, 0.28, 0.68, 0x6b5b45, BARK);
  for (let i = 0; i < 18; i++) {
    const side = i % 4;
    const y = 0.4 + ((i * 0.79) % 4.4), w = 0.16 + (i % 3) * 0.07;
    if (side === 0) g.box((i % 2 ? 0.1 : -0.08), y, 0.252, w, 0.09, 0.02, 0x2b2a28);
    else if (side === 1) g.box((i % 2 ? 0.1 : -0.08), y, -0.252, w, 0.09, 0.02, 0x2b2a28);
    else if (side === 2) g.box(0.252, y, (i % 2 ? 0.1 : -0.08), 0.02, 0.09, w, 0x2b2a28);
    else g.box(-0.252, y, (i % 2 ? 0.1 : -0.08), 0.02, 0.09, w, 0x2b2a28);
  }
  for (let i = 0; i < 5; i++) {
    const s = i % 2 ? 1 : -1, y = 3.3 + i * 0.42, w = 3.5 - i * 0.5;
    g.box(0, y, 0, w, 0.65, w * 0.75, [0x70a938, 0x96c943, 0xb4d953][i % 3], LEAF, 0.56);
    g.box(0, y + 0.55, 0, w * 0.68, 0.58, w * 0.72, i % 2 ? 0xc4dd58 : 0x8ac43f, LEAF, 0.64);
    g.box(s * w * 0.35, y - 0.18, 0.4, 0.7, 0.7, 0.8, 0x68a034, LEAF, 0.5);
  }
  g.box(0, 6.4, 0, 0.8, 0.7, 0.8, 0xc6df57, LEAF);
  return g.finish();
}

export function workbench() {
  const g = new Blocks();
  for (const x of [-0.6, 0.6]) for (const z of [-0.38, 0.38]) {
    g.box(x, -0.2, z, 0.2, 1.02, 0.2, 0x7e4a26, BARK);
    g.box(x, 0.05, z, 0.22, 0.13, 0.22, 0x58351e, BARK);
  }
  g.box(0, 0.28, 0, 1.26, 0.14, 0.78, 0x8a522b, WOOD);
  g.box(0, 0.82, 0, 1.58, 0.2, 1.05, 0xb8743c, PLANK);
  g.box(0, 1.02, -0.46, 1.58, 0.18, 0.09, 0x915728, WOOD);
  g.box(0, 0.87, 0.52, 1.5, 0.05, 0.04, 0xe3a365);
  // Vice, hammer and saw on the table.
  g.box(-0.56, 1.02, 0.22, 0.24, 0.22, 0.3, 0x646e7b, STONE);
  g.box(-0.72, 1.08, 0.22, 0.1, 0.08, 0.4, 0x3e4652, STONE);
  g.box(0.25, 1.02, 0.12, 0.11, 0.08, 0.56, 0x8c512b, WOOD);
  g.box(0.25, 1.1, -0.1, 0.28, 0.13, 0.18, 0x7b8794, STONE);
  g.box(-0.08, 1.02, -0.18, 0.5, 0.03, 0.18, 0xb9c5cc, STONE);
  g.box(-0.22, 1.03, 0.35, 0.55, 0.04, 0.28, 0xd7c59a);
  return g.finish();
}

export function torchModel() {
  const g = new Blocks();
  g.box(0, -0.15, 0, 0.13, 1.65, 0.13, 0x8d5129, BARK);
  g.box(0.04, 0.4, 0.01, 0.08, 0.9, 0.15, 0xb56c35, WOOD);
  g.box(0, 1.25, 0, 0.22, 0.28, 0.22, 0x39231a, BARK);
  g.box(0, 1.52, 0, 0.2, 0.12, 0.2, 0xffb626);
  return g.finish();
}

export function deer() {
  const body = new Blocks(), eyes = new Blocks(), leg = new Blocks();
  body.box(0, 0.62, 0.05, 0.62, 0.64, 1.44, 0xa66c3c, STONE);
  body.box(0, 0.62, 0.55, 0.6, 0.52, 0.45, 0x8d572e, STONE);
  body.box(0, 0.7, -0.64, 0.34, 0.72, 0.38, 0xb87a45, STONE);
  body.box(0, 1.26, -0.78, 0.44, 0.44, 0.62, 0xb77a44, STONE);
  body.box(0, 1.29, -1.08, 0.26, 0.24, 0.28, 0x8c542e, STONE);
  body.box(0, 1.38, -1.23, 0.17, 0.12, 0.08, 0x27201d);
  body.box(0, 0.78, -0.55, 0.26, 0.38, 0.3, 0xefe2c4);
  body.box(0, 0.92, 0.84, 0.22, 0.2, 0.22, 0xf2ead6);
  for (const side of [-1, 1]) {
    body.box(side * 0.29, 1.5, -0.68, 0.24, 0.1, 0.18, 0x8f5b33);
    body.box(side * 0.18, 1.68, -0.62, 0.08, 0.56, 0.08, 0xd9c39b);
    body.box(side * 0.3, 2.02, -0.62, 0.28, 0.07, 0.07, 0xe3cfa6);
    body.box(side * 0.38, 2.08, -0.68, 0.06, 0.24, 0.06, 0xd9c39b);
    body.box(side * 0.23, 1.46, -0.95, 0.06, 0.09, 0.12, 0x171412);
  }
  leg.box(0, -0.58, 0, 0.15, 0.62, 0.16, 0x92592f);
  leg.box(0, -0.62, -0.01, 0.16, 0.13, 0.18, 0x3b2a20);
  return { body: body.finish(), eyes: eyes.finish(), leg: leg.finish(), legY: 0.62, legs: [[-0.2, -0.48], [0.2, -0.48], [-0.2, 0.5], [0.2, 0.5]] as [number, number][], scale: 0.95 };
}

export function boar() {
  const body = new Blocks(), eyes = new Blocks(), leg = new Blocks();
  body.box(0, 0.38, 0.04, 0.92, 0.74, 1.38, 0x5b3b2c, STONE, 0.48);
  body.box(0, 0.96, 0.02, 0.38, 0.22, 1.28, 0x3c251d, LEAF);
  body.box(0, 0.46, -0.68, 0.76, 0.66, 0.64, 0x4d3126, STONE);
  body.box(0, 0.48, -1.05, 0.42, 0.3, 0.22, 0x9c6754);
  body.box(0, 0.54, -1.16, 0.26, 0.16, 0.04, 0x3b2521);
  body.box(0, 0.34, 0.8, 0.12, 0.3, 0.12, 0x38241c);
  for (const side of [-1, 1]) {
    body.box(side * 0.28, 0.4, -1.1, 0.09, 0.32, 0.09, 0xf7eed7);
    body.box(side * 0.33, 1.06, -0.58, 0.18, 0.24, 0.16, 0x3a241c);
    body.box(side * 0.26, 0.88, -1.0, 0.1, 0.1, 0.06, 0x211512);
  }
  eyes.box(-0.27, 0.89, -1.03, 0.055, 0.055, 0.05, 0xff4c29);
  eyes.box(0.27, 0.89, -1.03, 0.055, 0.055, 0.05, 0xff4c29);
  leg.box(0, -0.42, 0, 0.22, 0.46, 0.23, 0x412a20);
  leg.box(0, -0.47, 0, 0.23, 0.12, 0.25, 0x1e1715);
  return { body: body.finish(), eyes: eyes.finish(), leg: leg.finish(), legY: 0.42, legs: [[-0.27, -0.45], [0.27, -0.45], [-0.27, 0.45], [0.27, 0.45]] as [number, number][], scale: 1 };
}

export function ghoul() {
  const body = new Blocks(), eyes = new Blocks(), leg = new Blocks();
  body.box(0, 0.68, 0, 0.66, 0.76, 0.38, 0x3f473a, LEAF);
  body.box(0, 0.68, -0.2, 0.5, 0.4, 0.04, 0x6d3836);
  body.box(0, 1.38, -0.04, 0.54, 0.56, 0.52, 0x88967d, STONE);
  body.box(0, 1.36, -0.31, 0.26, 0.14, 0.04, 0x4b1119);
  for (const side of [-1, 1]) {
    // Reaching rotten arms.
    body.box(side * 0.42, 1.22, -0.44, 0.22, 0.22, 0.88, 0x819179, STONE);
    body.box(side * 0.42, 1.22, -0.92, 0.25, 0.2, 0.16, 0x6d7d65);
    eyes.box(side * 0.15, 1.57, -0.305, 0.13, 0.09, 0.04, 0xe9ff8a);
  }
  leg.box(0, -0.7, 0, 0.24, 0.74, 0.28, 0x2d3440, STONE);
  leg.box(0, -0.73, -0.04, 0.25, 0.14, 0.35, 0x171d28);
  return { body: body.finish(), eyes: eyes.finish(), leg: leg.finish(), legY: 0.72, legs: [[-0.17, 0], [0.17, 0]] as [number, number][], twoLegs: true, scale: 1.02 };
}

export function hostileQuadruped() {
  const wolf = canine(false, false);
  const brute = canine(false, true);
  return { wolf, brute };
}

export function survivorParts() {
  const torso = new Blocks(), limb = new Blocks(), arm = new Blocks();
  torso.box(0, 0, 0, 0.62, 0.7, 0.36, 0x2d6769, WOOD);
  torso.box(0, 0.68, 0, 0.48, 0.48, 0.46, 0xe7b58c, STONE);
  torso.box(0, 1.04, 0.03, 0.52, 0.16, 0.5, 0x3b261b, BARK);
  torso.box(0, 0.96, -0.23, 0.5, 0.12, 0.06, 0x3b261b);
  torso.box(-0.11, 0.9, -0.24, 0.07, 0.07, 0.04, 0x1d1b20);
  torso.box(0.11, 0.9, -0.24, 0.07, 0.07, 0.04, 0x1d1b20);
  torso.box(0, 0.6, 0, 0.66, 0.12, 0.42, 0xd24c24);
  torso.box(0.24, 0.35, 0.21, 0.16, 0.35, 0.08, 0xd24c24);
  torso.box(0, 0.06, 0.32, 0.46, 0.56, 0.28, 0x8c532b, WOOD);
  torso.box(0, 0.5, 0.34, 0.42, 0.14, 0.3, 0xd6c49a);
  limb.box(0, -0.68, 0, 0.23, 0.7, 0.26, 0x293c56, STONE);
  limb.box(0, -0.74, -0.04, 0.25, 0.15, 0.34, 0x4d3322, BARK);
  arm.box(0, -0.58, 0, 0.2, 0.6, 0.22, 0xe3b088, STONE);
  arm.box(0, -0.2, 0, 0.23, 0.28, 0.25, 0x27585c, WOOD);
  return { torso: torso.finish(), leg: limb.finish(), arm: arm.finish() };
}

// First-person and third-person items you can actually see in your hand.
export function heldGeometry(id: string) {
  const extra = extraItemGeometry(id);
  if (extra) return extra;
  const g = new Blocks();
  switch (id) {
    case 'axe':
      g.box(0, -0.55, 0, 0.1, 1.22, 0.1, 0x8d512b, BARK);
      g.box(0, -0.48, 0, 0.112, 0.32, 0.112, 0x592f1b, BARK);
      g.box(0.11, 0.42, 0, 0.34, 0.24, 0.13, 0x838d99, STONE);
      g.box(0.04, 0.4, 0, 0.22, 0.3, 0.15, 0x6c7783, STONE);
      g.box(0.3, 0.41, 0, 0.07, 0.28, 0.1, 0xe3edf2, STONE);
      return g.finish();
    case 'greatAxe':
      g.box(0, -0.6, 0, 0.11, 1.42, 0.11, 0x6b3820, BARK);
      g.box(0, -0.55, 0, 0.125, 0.34, 0.125, 0x291d18);
      g.box(0, 0.56, 0, 0.32, 0.26, 0.18, 0xffc440, STONE);
      for (const side of [-1, 1]) {
        g.box(side * 0.19, 0.55, 0, 0.24, 0.36, 0.13, 0x8eaec9, STONE);
        g.box(side * 0.34, 0.53, 0, 0.1, 0.46, 0.1, 0xd4ecff, STONE);
        g.box(side * 0.4, 0.52, 0, 0.035, 0.48, 0.07, 0xffffff);
      }
      return g.finish();
    case 'pickaxe': {
      g.box(0, -0.85, 0, 0.12, 1.95, 0.12, 0x95572d, WOOD);
      g.box(0, 0.88, 0, 0.18, 0.2, 0.2, 0x5a351e);
      g.box(0, 0.98, 0, 0.32, 0.22, 0.2, 0x768492, STONE);
      g.box(0.34, 1.02, 0, 0.42, 0.17, 0.17, 0x9ba9b6, STONE);
      g.box(0.66, 1.08, 0, 0.25, 0.1, 0.12, 0xd4dee6, STONE);
      g.box(-0.34, 1.02, 0, 0.42, 0.17, 0.17, 0x9ba9b6, STONE);
      g.box(-0.66, 1.08, 0, 0.25, 0.1, 0.12, 0xd4dee6, STONE);
      return g.finish();
    }
    case 'spear': {
      g.box(0, -1.3, 0, 0.085, 2.9, 0.085, 0xa36637, WOOD);
      g.box(0, 1.25, 0, 0.13, 0.34, 0.13, 0xbec8cf, STONE);
      g.box(0, 1.57, 0, 0.08, 0.2, 0.08, 0xf3f7fa, STONE);
      g.box(0, 1.1, 0, 0.13, 0.16, 0.13, 0xcc3f26);
      return g.finish();
    }
    case 'wood': g.box(0, -0.15, 0, 0.52, 0.42, 0.52, 0x8c5129, BARK); g.box(0, 0.26, 0, 0.44, 0.02, 0.44, 0xe3b377); break;
    case 'stone': g.box(0, -0.2, 0, 0.56, 0.42, 0.5, 0x929aa2, STONE); g.box(-0.08, 0.2, 0.04, 0.34, 0.16, 0.32, 0xbdc5c9, STONE); break;
    case 'berries':
      g.box(0, -0.12, 0, 0.42, 0.22, 0.36, 0x4d9a3a, LEAF);
      for (let i = 0; i < 5; i++) g.box(Math.cos(i * 1.25) * 0.16, 0.05, Math.sin(i * 1.25) * 0.14, 0.16, 0.16, 0.16, 0xe82935);
      break;
    case 'meat': case 'cooked': {
      const c = id === 'meat' ? 0xe33e4b : 0xb5652f, hi = id === 'meat' ? 0xff8791 : 0xe6a056;
      g.box(0, -0.16, 0, 0.46, 0.34, 0.34, c, STONE);
      g.box(0.05, 0.06, 0.04, 0.32, 0.16, 0.24, hi, STONE);
      g.box(0.25, -0.03, 0, 0.34, 0.1, 0.1, 0xfff0d8);
      g.box(0.42, -0.07, 0, 0.09, 0.18, 0.14, 0xfff0d8);
      break;
    }
    case 'bone':
      g.box(0, -0.3, 0, 0.11, 0.75, 0.11, 0xf3ead2);
      for (const y of [-0.35, 0.36]) { g.box(0, y, 0, 0.25, 0.16, 0.16, 0xfff7e3); }
      break;
    case 'hide': g.box(0, -0.2, 0, 0.56, 0.12, 0.5, 0xb67845); g.box(0, -0.1, 0, 0.45, 0.1, 0.42, 0xd59a62); break;
    case 'blood': case 'potion':
      g.box(0, -0.3, 0, 0.32, 0.46, 0.32, id === 'blood' ? 0xc81c2f : 0xff2d3f, STONE);
      g.box(0, 0.14, 0, 0.15, 0.16, 0.15, 0xc59a63);
      break;
    case 'bandage': g.box(0, -0.2, 0, 0.4, 0.38, 0.4, 0xeee7d8); g.box(0, 0.18, 0, 0.15, 0.03, 0.15, 0x7d6a52); break;
    case 'campfire':
      g.box(0, -0.25, 0, 0.45, 0.12, 0.18, 0x8a4b25); g.box(0, -0.2, 0, 0.18, 0.12, 0.45, 0x8a4b25);
      g.box(0, -0.12, 0, 0.26, 0.35, 0.26, 0xff8b16); break;
    case 'spikes':
      for (let i = -1; i <= 1; i++) { g.box(i * 0.16, -0.35, 0, 0.1, 0.7, 0.1, 0xa66b38); g.box(i * 0.16, 0.35, 0, 0.05, 0.14, 0.05, 0xf4c581); } break;
    case 'workbench': g.box(0, 0, 0, 0.55, 0.12, 0.4, 0xb8743c, PLANK); g.box(0, -0.3, 0, 0.44, 0.3, 0.32, 0x8a522b); break;
    case 'torch': g.box(0, -0.55, 0, 0.11, 1.0, 0.11, 0x915329); g.box(0, 0.38, 0, 0.2, 0.28, 0.2, 0xffbe22); break;
    default: return null;
  }
  return g.finish();
}

export function ironRockModel() {
  const g = new Blocks();
  g.box(0, -0.2, 0, 1.7, 1.05, 1.55, 0x474b54, STONE);
  g.box(-0.16, 0.78, -0.08, 1.18, 0.65, 1.05, 0x606773, STONE);
  g.box(0.5, 0.4, 0.3, 0.65, 0.6, 0.8, 0x555b66, STONE);
  // Rusty orange iron ore chunks sticking out of the dark stone.
  const ore = [0xc66432, 0xd97c43, 0xa84d28, 0xe49656];
  const spots = [[-0.6,0.45,0.62],[0.45,0.55,0.7],[0.08,1.18,0.35],[-0.3,1.36,-0.1],[0.62,0.95,-0.4],[-0.72,0.85,-0.45],[0.3,0.25,-0.8],[-0.15,0.55,0.83]];
  spots.forEach(([x, y, z], i) => {
    g.box(x, y, z, 0.34, 0.28, 0.32, ore[i % 4], STONE);
    g.box(x + 0.05, y + 0.22, z, 0.18, 0.12, 0.2, 0xf2ad72);
  });
  return g.finish();
}

export function crystalModel() {
  const g = new Blocks();
  g.box(0, -0.2, 0, 1.25, 0.5, 1.15, 0x3c3856, STONE);
  g.box(0.18, 0.18, 0.1, 0.85, 0.3, 0.8, 0x54467b, STONE);
  const prisms: [number, number, number, number, number][] = [
    [0, -0.05, 2.5, 0x9650ff, 0],
    [-0.4, 0.2, 1.65, 0x6d35e8, 0.2],
    [0.45, 0.1, 1.95, 0x46d9ff, -0.15],
    [0.28, -0.32, 1.25, 0xb370ff, 0.3],
    [-0.32, -0.3, 1.1, 0x4be8ff, -0.25],
  ];
  for (const [x, z, h, col, off] of prisms) {
    g.box(x, 0.25, z, 0.46, h * 0.68, 0.46, col, STONE);
    g.box(x + off, 0.25 + h * 0.64, z, 0.3, h * 0.28, 0.3, col, STONE);
    g.box(x + off, 0.25 + h * 0.9, z, 0.15, h * 0.14, 0.15, 0xe9dcff, STONE);
  }
  return g.finish();
}

export function furnaceModel() {
  const g = new Blocks();
  g.box(0, -0.2, 0, 1.55, 0.28, 1.45, 0x55565e, STONE);
  g.box(0, 0.08, 0, 1.3, 1.15, 1.2, 0x7c7d86, STONE);
  g.box(0, 1.2, 0, 1.4, 0.22, 1.3, 0x656771, STONE);
  // Chimney
  g.box(0, 1.4, 0.24, 0.56, 0.85, 0.56, 0x8b8c95, STONE);
  g.box(0, 2.2, 0.24, 0.7, 0.14, 0.7, 0x5a5b63, STONE);
  // Glowing oven mouth on the front (-z)
  g.box(0, 0.22, -0.59, 0.72, 0.62, 0.1, 0x1c1412, STONE);
  g.box(0, 0.24, -0.63, 0.46, 0.3, 0.08, 0xff6712);
  g.box(0, 0.22, -0.68, 0.5, 0.11, 0.1, 0x83491f, BARK);
  for (let i = -1; i <= 1; i++) g.box(i * 0.3, 0.9, -0.62, 0.22, 0.22, 0.08, 0x9c9ba4, STONE);
  return g.finish();
}

export function woodWallModel() {
  const g = new Blocks();
  g.box(0, -0.15, 0, 1.46, 1.62, 1.46, 0xba7c46, PLANK, 0.62);
  for (let k = -1; k <= 1; k++) {
    // Timber trims on all 4 vertical faces
    g.box(k * 0.48, -0.12, 0.735, 0.08, 1.56, 0.025, 0x7d4b27, WOOD);
    g.box(k * 0.48, -0.12, -0.735, 0.08, 1.56, 0.025, 0x7d4b27, WOOD);
    g.box(0.735, -0.12, k * 0.48, 0.025, 1.56, 0.08, 0x7d4b27, WOOD);
    g.box(-0.735, -0.12, k * 0.48, 0.025, 1.56, 0.08, 0x7d4b27, WOOD);
  }
  g.box(0, 1.47, 0, 1.5, 0.08, 1.5, 0xd99d60, WOOD);
  return g.finish();
}

export function goblinModel() {
  const body = new Blocks(), eyes = new Blocks(), leg = new Blocks();
  const skin = 0x6ab04c, darkSkin = 0x4c8c36, cloth = 0x5d3924;
  body.box(0, 0.5, 0, 0.56, 0.58, 0.4, cloth, BARK);
  body.box(0, 0.5, -0.21, 0.4, 0.4, 0.05, 0x8a5a36, PLANK);
  body.box(0, 1.06, 0, 0.62, 0.56, 0.56, skin, STONE);
  body.box(0, 1.19, -0.32, 0.24, 0.16, 0.12, darkSkin); // Nose!
  body.box(0, 1.05, -0.3, 0.3, 0.07, 0.04, 0x2e5a20); // Grin
  for (const side of [-1, 1]) {
    // Long pointy goblin ears sticking sideways
    body.box(side * 0.43, 1.24, 0.04, 0.34, 0.17, 0.2, skin);
    body.box(side * 0.62, 1.32, 0.04, 0.14, 0.11, 0.14, darkSkin);
    // Pointy tooth in grin
    body.box(side * 0.11, 1.04, -0.31, 0.06, 0.09, 0.04, 0xfff6df);
    // Arms, right one holds a big club!
    body.box(side * 0.38, 0.62, -0.18, 0.2, 0.5, 0.22, skin);
    body.box(side * 0.38, 0.98, -0.06, 0.24, 0.18, 0.44, darkSkin);
    eyes.box(side * 0.15, 1.32, -0.285, 0.13, 0.1, 0.04, 0xffe62b);
  }
  // Club in right hand (pointing forward-up)
  body.box(-0.42, 0.42, -0.48, 0.12, 0.85, 0.12, 0x8d542c, BARK);
  body.box(-0.42, 1.16, -0.48, 0.27, 0.35, 0.27, 0x6e3e20, BARK);
  leg.box(0, -0.52, 0, 0.2, 0.54, 0.22, darkSkin);
  leg.box(0, -0.56, -0.04, 0.22, 0.13, 0.29, 0x3a281b);
  return { body: body.finish(), eyes: eyes.finish(), leg: leg.finish(), legY: 0.54, legs: [[-0.15, 0], [0.15, 0]] as [number, number][], scale: 1.05 };
}

export function shamanModel() {
  const body = new Blocks(), eyes = new Blocks(), leg = new Blocks();
  body.box(0, 0.45, 0, 0.68, 0.68, 0.5, 0x6938a8, LEAF); // Purple robe
  body.box(0, 0.46, -0.26, 0.16, 0.6, 0.04, 0xe7bc45);
  body.box(0, 1.1, 0, 0.6, 0.54, 0.56, 0x68ad48, STONE);
  body.box(0, 1.16, -0.3, 0.52, 0.46, 0.08, 0xefe0c2); // Bone mask!
  body.box(0, 1.24, -0.36, 0.2, 0.12, 0.06, 0x3c2d24);
  for (const side of [-1, 1]) {
    body.box(side * 0.45, 1.3, 0.03, 0.32, 0.15, 0.17, 0x4d8c35);
    body.box(side * 0.2, 1.62, 0.05, 0.12, 0.4, 0.12, side < 0 ? 0xe03c5b : 0x42c6e8); // Tribal feathers
    body.box(side * 0.38, 0.78, -0.2, 0.18, 0.5, 0.2, 0x68ad48);
    eyes.box(side * 0.14, 1.39, -0.345, 0.12, 0.09, 0.04, 0xff3be2);
  }
  // Magic staff with floating purple crystal
  body.box(0.44, 0.35, -0.45, 0.09, 1.45, 0.09, 0x5d371f, BARK);
  body.box(0.44, 1.78, -0.45, 0.3, 0.08, 0.3, 0x8b622e);
  eyes.box(0.44, 1.86, -0.45, 0.22, 0.3, 0.22, 0xd659ff);
  leg.box(0, -0.5, 0, 0.2, 0.5, 0.2, 0x3f2470);
  return { body: body.finish(), eyes: eyes.finish(), leg: leg.finish(), legY: 0.5, legs: [[-0.16, 0], [0.16, 0]] as [number, number][], scale: 1.1 };
}

// Big cinematic voxel dragon: body faces -Z, wings attach at shoulder pivots.
export function dragonParts() {
  const body = new Blocks(), eyes = new Blocks(), wingR = new Blocks(), wingL = new Blocks();
  const scale = 0x8c1d24, dark = 0x4c1019, belly = 0xe2a648, horn = 0xe9dcc3, wing = 0xc43b2c;
  body.box(0, 0.25, 0.4, 2.0, 1.35, 3.4, scale, STONE);
  body.box(0, 0.1, -0.2, 1.7, 0.6, 2.6, belly, STONE); // Warm armored belly
  // Neck and head rising toward -Z
  body.box(0, 1.1, -1.35, 1.25, 1.2, 1.4, scale, STONE);
  body.box(0, 1.65, -2.25, 1.15, 0.95, 1.6, scale, STONE);
  body.box(0, 1.8, -3.1, 1.05, 0.65, 0.9, dark, STONE); // Snout upper jaw
  body.box(0, 1.5, -2.95, 0.95, 0.22, 1.0, belly, STONE); // Lower jaw
  for (const s of [-1, 1]) {
    body.box(s * 0.4, 2.5, -1.9, 0.26, 0.9, 0.32, horn); // Horns
    body.box(s * 0.38, 2.1, -3.45, 0.12, 0.3, 0.14, 0xfff6e5); // Teeth
    body.box(s * 0.68, 1.45, 0.1, 0.3, 0.8, 0.4, dark);
  }
  // Eyes glowing amber
  eyes.box(-0.56, 2.15, -2.65, 0.08, 0.24, 0.34, 0xffc51c);
  eyes.box(0.56, 2.15, -2.65, 0.08, 0.24, 0.34, 0xffc51c);
  eyes.box(-0.56, 2.15, -2.7, 0.09, 0.1, 0.14, 0xff3300);
  eyes.box(0.56, 2.15, -2.7, 0.09, 0.1, 0.14, 0xff3300);
    // Subtle tapered dorsal ridge in bone color
  for (let i = 0; i < 7; i++) {
    const bx = 0, by = 1.32 - Math.abs(i - 2) * 0.12, bz = -0.6 + i * 0.72;
    body.box(bx, by, bz, 0.2, 0.34, 0.2, horn);
  }
  // Long tapering tail behind (+Z)
  body.box(0, 0.35, 2.7, 1.25, 0.95, 1.7, scale, STONE);
  body.box(0, 0.32, 4.05, 0.82, 0.65, 1.3, scale, STONE);
  body.box(0, 0.3, 5.1, 0.45, 0.4, 1.0, dark, STONE);
  body.box(0, 0.42, 5.75, 0.18, 0.78, 0.55, horn);
  // Tucked clawed legs baked into body silhouette
  for (const sx of [-1, 1]) for (const zz of [-0.9, 1.35]) {
    body.box(sx * 1.05, -0.65, zz, 0.5, 1.05, 0.58, dark, STONE);
    body.box(sx * 1.05, -0.72, zz - 0.25, 0.55, 0.22, 0.75, scale, STONE);
  }
  // Large continuous bat-like wings: solid overlapping membranes (no gaps!) + strong leading bone.
  for (const [wb, side] of [[wingR, 1], [wingL, -1]] as [Blocks, number][]) {
    // Inner wide membrane (x 0..2.25), middle (x 1.8..3.4), tip (x 3.0..4.1) - all overlap generously
    wb.box(side * 1.12, -0.12, 0.55, 2.3, 0.16, 2.8, wing);
    wb.box(side * 2.62, -0.24, 0.35, 1.75, 0.15, 2.35, 0xd84834);
    wb.box(side * 3.52, -0.36, 0.2, 1.15, 0.14, 1.4, 0xe3543a);
    // Dark crimson bones along leading edge and two finger ribs on the surface
    wb.box(side * 2.0, -0.02, -0.78, 3.9, 0.24, 0.3, dark);
    wb.box(side * 3.95, -0.28, -0.4, 0.2, 0.18, 1.4, dark);
    wb.box(side * 1.3, -0.01, 0.75, 0.13, 0.1, 2.25, dark);
    wb.box(side * 2.45, -0.14, 0.6, 0.13, 0.1, 1.85, dark);
  }
  return { body: body.finish(), eyes: eyes.finish(), wingR: wingR.finish(), wingL: wingL.finish() };
}

function extraItemGeometry(id: string): T.BufferGeometry | null {
  const g = new Blocks();
  switch (id) {
    case 'ironAxe':
      g.box(0, -0.6, 0, 0.11, 1.3, 0.11, 0x7c4726, BARK);
      g.box(0.13, 0.45, 0, 0.42, 0.3, 0.14, 0xd2dce6, STONE);
      g.box(0.34, 0.44, 0, 0.08, 0.36, 0.12, 0xffffff);
      return g.finish();
    case 'sword':
      g.box(0, -0.7, 0, 0.09, 0.45, 0.09, 0x5b321c);
      g.box(0, -0.3, 0, 0.42, 0.1, 0.12, 0xe5b73f);
      g.box(0, -0.2, 0, 0.18, 1.15, 0.07, 0xc8d6e2, STONE);
      g.box(0, 0.95, 0, 0.1, 0.24, 0.05, 0xf4faff);
      return g.finish();
    case 'katana':
      g.box(0, -0.72, 0, 0.1, 0.5, 0.1, 0x20222e);
      g.box(0, -0.22, 0, 0.36, 0.08, 0.1, 0xe5c04a);
      g.box(0.03, -0.14, 0, 0.1, 1.38, 0.05, 0xd9f2ff);
      g.box(0.09, -0.14, 0, 0.025, 1.38, 0.06, 0x8cf4ff);
      g.box(0.07, 1.2, 0, 0.08, 0.15, 0.04, 0xffffff);
      return g.finish();
    case 'ironPick':
      g.box(0, -0.85, 0, 0.11, 1.85, 0.11, 0x7f4928, WOOD);
      g.box(0, 0.95, 0, 0.4, 0.2, 0.2, 0xb9c9d6, STONE);
      g.box(0.48, 1.02, 0, 0.7, 0.14, 0.15, 0xe4eef5, STONE);
      g.box(-0.48, 1.02, 0, 0.7, 0.14, 0.15, 0xe4eef5, STONE);
      return g.finish();
    case 'bow':
      g.box(0, -0.65, 0, 0.1, 0.45, 0.1, 0x8f552b);
      g.box(-0.06, -0.2, 0, 0.09, 0.55, 0.09, 0xad6936);
      g.box(-0.06, 0.3, 0, 0.09, 0.5, 0.09, 0xad6936);
      g.box(0, 0.68, 0, 0.09, 0.32, 0.09, 0x8f552b);
      g.box(0.1, -0.55, 0, 0.025, 1.55, 0.025, 0xf6ecd2); // String
      return g.finish();
    case 'crossbow':
      g.box(0, -0.55, 0, 0.16, 0.95, 0.16, 0x7a4724);
      g.box(0, 0.25, 0, 1.0, 0.13, 0.16, 0x53412e);
      g.box(0, 0.3, 0, 1.15, 0.03, 0.04, 0xe5dcc5);
      g.box(0, 0.33, -0.1, 0.05, 0.04, 0.9, 0xcfd8e0);
      return g.finish();
    case 'fireStaff': case 'iceStaff': {
      const glow = id === 'fireStaff' ? 0xff7a19 : 0x4fe8ff;
      const tip = id === 'fireStaff' ? 0xffe04a : 0xe0ffff;
      g.box(0, -0.85, 0, 0.11, 1.95, 0.11, id === 'fireStaff' ? 0x6f3220 : 0x35526b, BARK);
      g.box(0, 0.95, 0, 0.3, 0.14, 0.3, 0xd4a238);
      g.box(0, 1.05, 0, 0.34, 0.42, 0.34, glow, STONE);
      g.box(0, 1.44, 0, 0.2, 0.18, 0.2, tip);
      g.box(0.24, 1.0, 0, 0.1, 0.32, 0.1, 0xd4a238);
      g.box(-0.24, 1.0, 0, 0.1, 0.32, 0.1, 0xd4a238);
      return g.finish();
    }
    case 'planks':
      g.box(0, -0.3, 0, 0.95, 0.14, 0.42, 0xc98a4c, PLANK);
      g.box(0, -0.16, 0, 0.95, 0.14, 0.42, 0xdba062, PLANK);
      return g.finish();
    case 'fiber':
      g.box(-0.15, -0.35, 0, 0.06, 0.8, 0.06, 0x7ec850);
      g.box(0, -0.35, 0.05, 0.06, 0.85, 0.06, 0x99de67);
      g.box(0.15, -0.35, 0, 0.06, 0.72, 0.06, 0x6eb843);
      return g.finish();
    case 'rope':
      g.box(0, -0.3, 0, 0.56, 0.18, 0.56, 0xc9a76b);
      g.box(0, -0.12, 0, 0.6, 0.18, 0.6, 0xdfbc7f);
      return g.finish();
    case 'coal':
      g.box(0, -0.25, 0, 0.5, 0.45, 0.5, 0x2b2d33, STONE);
      g.box(-0.05, 0.15, 0, 0.3, 0.16, 0.3, 0x4a4d57, STONE);
      return g.finish();
    case 'ironOre':
      g.box(0, -0.25, 0, 0.55, 0.45, 0.55, 0x59555c, STONE);
      g.box(0.1, 0.14, 0.1, 0.25, 0.2, 0.25, 0xd4753e, STONE);
      g.box(-0.15, 0, 0.26, 0.2, 0.2, 0.08, 0xe08d53, STONE);
      return g.finish();
    case 'iron':
      g.box(0, -0.22, 0, 0.62, 0.2, 0.34, 0xbecad6, STONE);
      g.box(0, -0.02, 0, 0.46, 0.12, 0.26, 0xeff6ff, STONE);
      return g.finish();
    case 'crystal':
      g.box(0, -0.25, 0, 0.3, 0.65, 0.3, 0x9e57ff, STONE);
      g.box(0, 0.38, 0, 0.16, 0.2, 0.16, 0xe8d5ff);
      return g.finish();
    case 'arrow':
      g.box(0, -0.55, 0, 0.04, 1.2, 0.04, 0xc99254);
      g.box(0, 0.62, 0, 0.11, 0.2, 0.11, 0xd8e3eb);
      return g.finish();
    case 'manaPotion':
      g.box(0, -0.3, 0, 0.34, 0.48, 0.34, 0x1e7dff, STONE);
      g.box(0, 0.14, 0, 0.16, 0.16, 0.16, 0xd8b57a);
      return g.finish();
    case 'ironArmor':
      g.box(0, -0.3, 0, 0.52, 0.48, 0.32, 0xaebdcc, STONE);
      g.box(0, 0.16, 0, 0.3, 0.12, 0.28, 0xe4f1ff, STONE);
      return g.finish();
    case 'horn':
      g.box(0, -0.35, 0, 0.16, 0.7, 0.16, 0xc7a267);
      g.box(0.08, 0.22, 0, 0.24, 0.35, 0.24, 0xecd9ae);
      return g.finish();
    default:
      return null;
  }
}
