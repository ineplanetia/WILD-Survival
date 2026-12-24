import { cityCell } from './extra';
export const CELL = 1.5;
export const EXTENT = 72;
export const SHORE = 38;
export const SPAWN = { x: 0, z: 8.4 };
export const TAU = Math.PI * 2;
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export type Point = { x: number; z: number };
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

export function randomSource(seed: number) {
  let n = seed | 0;
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) | 0;
    return (n >>> 0) / 4294967296;
  };
}

export type Kind =
  | 'pine' | 'birch' | 'rock' | 'bush' | 'ironRock' | 'crystal'
  | 'fire' | 'wall' | 'workbench' | 'torch' | 'furnace' | 'wallWood'
  | 'wolf' | 'brute' | 'ghoul' | 'deer' | 'boar' | 'dog'
  | 'goblin' | 'shaman' | 'dragon';

export const names: Record<Kind, string> = {
  pine: 'Сосна', birch: 'Берёза', rock: 'Валун', bush: 'Ягодный куст',
  ironRock: 'Железная порода', crystal: 'Кристаллическая жила',
  fire: 'Костёр', wall: 'Частокол', workbench: 'Верстак', torch: 'Факел', furnace: 'Печь', wallWood: 'Деревянная стена',
  wolf: 'Волк', brute: 'Вожак стаи', ghoul: 'Мертвец', deer: 'Олень', boar: 'Кабан', dog: 'Верный пёс',
  goblin: 'Гоблин-воин', shaman: 'Гоблин-шаман', dragon: 'Дракон-разрушитель',
};

export const isResourceKind = (k: Kind) => k === 'pine' || k === 'birch' || k === 'rock' || k === 'bush' || k === 'ironRock' || k === 'crystal';
export const isMobKind = (k: Kind) => k === 'wolf' || k === 'brute' || k === 'ghoul' || k === 'deer' || k === 'boar' || k === 'goblin' || k === 'shaman' || k === 'dragon';
export const isHostileKind = (k: Kind) => k === 'wolf' || k === 'brute' || k === 'ghoul' || k === 'goblin' || k === 'shaman' || k === 'dragon';

export type Entity = Point & {
  id?: number;
  kind: Kind;
  hp: number;
  maxHp: number;
  yaw: number;
  hit: number;
  cooldown: number;
  stride: number;
  wander?: number;
  angry?: number;
  freeze?: number;
  alt?: number; // Flight height of the dragon above ground
  targetX?: number;
  targetZ?: number;
  tx?: number;
  tz?: number;
  ta?: number;
};

export function entity(kind: Kind, x: number, z: number, hp: number, yaw = 0, id?: number): Entity {
  return { kind, x, z, hp, maxHp: hp, yaw, hit: 0, cooldown: 0, stride: 0, ...(id !== undefined ? { id } : {}) };
}

const SIZE = EXTENT * 2 + 1;

export class Terrain {
  private tiles = new Float32Array(SIZE * SIZE);
  readonly camps: Point[];
  constructor(readonly seed: number) {
    const rand = randomSource(seed);
    const offset = rand() * TAU;
    for (let i = -EXTENT; i <= EXTENT; i++) {
      for (let j = -EXTENT; j <= EXTENT; j++) {
        const x = i * CELL;
        const z = j * CELL;
        const edge = 94 + 1.9 * Math.sin(x * 0.28 + offset) + 1.8 * Math.sin(z * 0.44) - Math.hypot(x, z);
        const lake = Math.hypot((x + 4) * 0.53, z + 10 + 1.6 * Math.sin(x * 0.31)) - 5.7;
        const hills = 2.8 + 1.35 * Math.sin(x * 0.14 + offset) * Math.sin(z * 0.21) + 0.8 * Math.sin((x + z) * 0.16);
        const clearing = clamp((distance({ x, z }, SPAWN) - 5.5) / 6, 0, 1);
        const height = Math.min(edge * 0.29, lake * 0.29, 2 + (hills - 2 + rand() * 0.26) * clearing);
        this.tiles[(i + EXTENT) * SIZE + j + EXTENT] = cityCell(x, z) ? (cityCell(x, z) === 2 ? 5 : 2) : Math.max(-1, Math.round(height * 2) / 2);
      }
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let n = 0; n < this.tiles.length; n++) {
        const k = pass ? this.tiles.length - n - 1 : n;
        const sign = pass ? 1 : -1;
        this.tiles[k] = Math.min(this.tiles[k], (this.tiles[k + sign] ?? 0) + 0.5, (this.tiles[k + sign * SIZE] ?? 0) + 0.5);
      }
    }
    this.camps = [];
    const cr = randomSource(seed + 55);
    for (let c = 0, tries = 0; c < 6 && tries < 3000; tries++) {
      const ang = cr() * TAU, rad = 17 + cr() * 14;
      const x = Math.round((Math.cos(ang) * rad) / CELL) * CELL, z = Math.round((Math.sin(ang) * rad) / CELL) * CELL;
      if (Math.hypot(x, z) > SHORE - 6 || this.height(x, z) < 1) continue;
      if (this.camps.some(o => distance(o, { x, z }) < 11)) continue;
      this.camps.push({ x, z }); c++;
    }
  }

  height(x: number, z: number) {
    const i = Math.round(x / CELL);
    const j = Math.round(z / CELL);
    if (Math.abs(i) > EXTENT || Math.abs(j) > EXTENT) return -1;
    return this.tiles[(i + EXTENT) * SIZE + j + EXTENT];
  }

  ground(p: Point) { return Math.max(-0.35, this.height(p.x, p.z)); }

  resources() {
    const items: Entity[] = [];
    const rand = randomSource(this.seed + 22);
    const put = (kind: Kind, x: number, z: number, hp = kind === 'bush' ? 1 : kind === 'ironRock' || kind === 'crystal' ? 12 : kind === 'rock' ? 8 : 8) => {
      items.push(entity(kind, x, z, hp, Math.floor(rand() * 4) * Math.PI / 2));
    };
    put('pine', -1.4, 5.0);
    put('rock', 1.6, 5.0);
    put('bush', -3.0, 7.6);
    put('birch', 4.5, 2.8);
    put('pine', -5.9, 1.6);
    put('bush', 3.15, 6.75);
    put('bush', -3, 0);
    put('rock', -4.5, 3.05);
    put('ironRock', 7.2, 2.4);
    put('rock', 4.5, 10.5);
    put('ironRock', -7.5, 5.5);
    // Easy-to-find magic crystals near starting glade so magic can be discovered early.
    const earlyCrystals = [[-9, -4], [10, -5], [-10, 13], [11, 12], [2, -8]];
    for (const [cx, cz] of earlyCrystals) if (this.height(cx, cz) >= 0.5) put('crystal', cx, cz);

    for (let n = 0; n < 16000 && items.length < 2200; n++) {
      const x = (Math.round(rand() * 114) - 57) * CELL;
      const z = (Math.round(rand() * 114) - 57) * CELL;
      if (cityCell(x, z) || this.height(x, z) < 1 || distance({ x, z }, SPAWN) < 6.8 || (Math.abs(x) < 4.5 && z >= -4 && z <= 6)) continue;
      if (items.some(p => Math.abs(p.x - x) < 2.85 && Math.abs(p.z - z) < 2.85)) continue;
      const nearCamp = this.camps.some(c => distance(c, { x, z }) < 5);
      if (nearCamp) continue;
      const roll = rand();
      const kind: Kind = roll < 0.33 ? 'pine' : roll < 0.5 ? 'birch' : roll < 0.7 ? 'rock' : roll < 0.81 ? 'bush' : roll < 0.92 ? 'ironRock' : 'crystal';
      put(kind, x, z);
    }
    return items;
  }

  initialMobs() {
    const mobs: Entity[] = [];
    const rand = randomSource(this.seed + 919);
    let id = 1;
    for (let n = 0; n < 900 && mobs.filter(m => m.kind === 'deer' || m.kind === 'boar').length < 70; n++) {
      const x = (rand() - 0.5) * 170, z = (rand() - 0.5) * 170;
      if (this.height(x, z) < 1.2 || distance({ x, z }, SPAWN) < 14) continue;
      if (mobs.some(m => distance(m, { x, z }) < 4.2)) continue;
      const boar = mobs.length % 3 === 2;
      mobs.push(entity(boar ? 'boar' : 'deer', x, z, boar ? 55 : 30, rand() * TAU, id++));
      mobs[mobs.length - 1].wander = rand() * 4;
    }
    // Goblins live in small clans around their camps, and a few patrol the woods so you bump into them.
    for (const camp of this.camps) {
      for (let i = 0; i < 2; i++) {
        const a = i * TAU / 2 + rand();
        const x = camp.x + Math.cos(a) * 2.6, z = camp.z + Math.sin(a) * 2.6;
        const m = entity('goblin', x, z, 44, a, id++);
        m.targetX = camp.x; m.targetZ = camp.z; m.wander = rand() * 4;
        mobs.push(m);
      }
      const sh = entity('shaman', camp.x + 1.4, camp.z + 1.2, 40, rand() * TAU, id++);
      sh.targetX = camp.x; sh.targetZ = camp.z; sh.wander = 3;
      mobs.push(sh);
    }
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5 + 0.35;
      const x = Math.cos(a) * 15, z = 8 + Math.sin(a) * 15;
      if (this.height(x, z) >= 1) {
        const m = entity('goblin', x, z, 40, a, id++);
        m.targetX = x; m.targetZ = z; m.wander = rand() * 5;
        mobs.push(m);
      }
    }
    return mobs;
  }
}
