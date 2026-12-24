import { biomeOf, grantScroll, scrollCount } from './extra';
import type { Cue } from './audio';
import { addItem, canPay, countItem, ITEMS, makeSlot, newSlots, payCost, RECIPES, HOTBAR_START, type ItemId, type Recipe, type Slot } from './items';
import { chapterInfo, STORY } from './story';
import { CELL, SHORE, SPAWN, TAU, Terrain, clamp, distance, entity, isHostileKind, isMobKind, isResourceKind, names, type Entity, type Kind, type Point } from './world';

export type Drop = { id: number; item: ItemId; count: number; dur?: number; x: number; z: number; age: number };
export type Burst = Point & { y: number; color: number; count: number };
export type Movement = { forward: number; right: number; sprint: boolean; using: boolean };
export type BloodSpot = Point & { r: number };
export type Phantom = Point & { timer: number; phase: 'appear' | 'gone' };
export type ShotKind = 'arrow' | 'bolt' | 'fire' | 'ice' | 'dragon' | 'shaman';
export type Shot = {
  id: number; kind: ShotKind;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  damage: number; fromPlayer: boolean;
  owner?: string; life: number;
};

export type NetHooks = {
  isGuest: boolean;
  guestHitResource: (index: number, dmg: number, woodGained: number, stoneGained: number) => void;
  guestHitMob: (id: number, dmg: number) => void;
  guestPlace: (kind: Kind, x: number, z: number, yaw: number) => void;
  guestShoot?: (kind: ShotKind, x: number, y: number, z: number, vx: number, vy: number, vz: number, damage: number) => void;
  guestSmelt?: (count: number) => void;
  guestDragonHorn?: () => void;
  hostTargets: () => { peerId?: string; x: number; z: number }[];
  hurtPeer: (peerId: string, damage: number) => void;
  givePeerItem: (peerId: string, item: ItemId, count: number, dur?: number) => void;
  giveDroppedItem?: (item: ItemId, count: number, dur?: number, at?: Point) => void;
  givePeerNotice?: (peerId: string, text: string) => void;
  rewardPeers?: (items: [ItemId, number][]) => void;
  hostSpawnPoints: () => Point[];
};

const SAVE = 'wildfall:run5';
const BEST = 'wildfall:best';

export function bestScore() {
  try { return Number(localStorage.getItem(BEST)) || 0; }
  catch { return 0; }
}

export type WorldState = {
  version: 5;
  seed: number;
  player: { x: number; z: number; yaw: number; pitch: number };
  hp: number;
  food: number;
  mana: number;
  score: number;
  day: number;
  time: number;
  nextWolf: number;
  wave: number;
  kills: number;
  nextId: number;
  quest: number;
  statsWood: number;
  statsStone: number;
  statsBuiltFire: number;
  statsBuiltWB: number;
  statsSmelted: number;
  statsGoblins: number;
  statsDragonSummoned: number;
  statsDragon: number;
  slots: (Slot | null)[];
  armorItem: Slot | null;
  resources: Entity[];
  buildings: Entity[];
  mobs: Entity[];
  drops: Drop[];
  dog: Entity | null;
};

export function freshWorld(terrain: Terrain): WorldState {
  return {
    version: 5, seed: terrain.seed, player: { ...SPAWN, yaw: 0, pitch: -0.05 },
    hp: 100, food: 100, mana: 100, score: 0, day: 1, time: 0, nextWolf: 0, wave: 0, kills: 0,
    nextId: 500, quest: 0, statsWood: 0, statsStone: 0, statsBuiltFire: 0, statsBuiltWB: 0,
    statsSmelted: 0, statsGoblins: 0, statsDragonSummoned: 0, statsDragon: 0,
    slots: newSlots(), armorItem: null,
    resources: terrain.resources(), buildings: [], mobs: terrain.initialMobs(), drops: [], dog: null,
  };
}

export function loadWorld(): WorldState | null {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE) || 'null');
    if (d?.version === 5 && d.hp > 0 && Array.isArray(d.slots) && d.slots.length === 36 &&
        Array.isArray(d.resources) && Array.isArray(d.mobs) && Array.isArray(d.buildings) && Array.isArray(d.drops)) return d;
  } catch { /* Ignore unavailable storage. */ }
  return null;
}

const RESOURCE_HP: Record<string, number> = { pine: 8, birch: 8, rock: 8, bush: 1, ironRock: 12, crystal: 12 };

export class Survival {
  readonly map: Terrain;
  readonly s: WorldState;
  readonly blood: BloodSpot[] = [];
  readonly shots: Shot[] = [];
  y: number;
  velocity = 0;
  stride = 0;
  speed = 0;
  selected = -1;
  swing = 0;
  frozen = false;
  hurt = 0;
  heat = false;
  respawnTimer = 0;
  coop = false;
  allowScares = false;
  shadow: Phantom | null = null;
  private scareCooldown = 38;
  notice = '';
  noticeTime = 0;
  banner = '';
  bannerTime = 0;
  endReason = '';
  sounds: Cue[] = [];
  bursts: Burst[] = [];
  revision = 0;
  saved = true;
  net: NetHooks | null = null;
  private cooldown = 0;
  private step = 0;
  private ignoreHold = false;
  private storyTimer = 0;
  private random = Math.random;

  constructor(state?: WorldState | null, seed = Math.floor(Math.random() * 9999999)) {
    this.map = new Terrain(state?.seed ?? seed);
    this.s = state || freshWorld(this.map);
    this.y = this.floor();
    this.scareCooldown = 35 + this.random() * 35;
  }

  get alive() { return this.s.hp > 0 && this.respawnTimer <= 0; }
  get held(): Slot | null { return this.selected >= 0 ? this.s.slots[HOTBAR_START + this.selected] : null; }
  get heldInfo() { return this.held ? ITEMS[this.held.id] : null; }
  get dayLength() { return Math.max(38, 60 - (this.s.day - 1) * 3); }
  get nightLength() { return Math.min(50, 28 + this.s.day * 2); }
  get night() { return this.s.time >= this.dayLength; }
  get remaining() { return Math.ceil(this.dayLength + (this.night ? this.nightLength : 0) - this.s.time); }
  get progress() { return this.night ? (this.s.time - this.dayLength) / this.nightLength : this.s.time / this.dayLength; }
  get nearWorkbench() { return this.s.buildings.some(b => b.kind === 'workbench' && distance(b, this.s.player) < 5.2); }
  get armorDefense() { return this.s.armorItem && this.s.armorItem.dur! > 0 ? (ITEMS[this.s.armorItem.id].armorDef || 0.3) : 0; }
  get defenseText() { return `${Math.round(this.armorDefense * 100)}%`; }
  get dragon(): Entity | undefined { return this.s.mobs.find(m => m.kind === 'dragon'); }
  get bossNearby() { const d = this.dragon; return d && distance(d, this.s.player) < 65 ? d : undefined; }

  get objective() {
    const s = this.s, q = Math.min(s.quest, STORY.length - 1);
    if (s.quest >= STORY.length) return 'Сюжет пройден! Развивай магию и остров сколько хочешь';
    if (s.quest === 6 && this.dragon) return 'Босс: победи Дракона! Лук и посохи бьют его в полёте';
    return `${STORY[q].goal}`;
  }

  message(text: string, time = 2.2) { this.notice = text; this.noticeTime = time; }
  announce(text: string) { this.banner = text; this.bannerTime = 3.1; }

  save() {
    try {
      if (this.s.score > bestScore()) localStorage.setItem(BEST, `${this.s.score}`);
      if (this.coop) { this.saved = true; return true; }
      if (this.s.hp > 0) {
        const copy: WorldState = { ...this.s, mobs: this.s.mobs.filter(m => m.kind !== 'dragon' && !['wolf', 'brute', 'ghoul'].includes(m.kind)) };
        localStorage.setItem(SAVE, JSON.stringify(copy));
      } else localStorage.removeItem(SAVE);
      this.saved = true;
    } catch { this.saved = false; }
    return this.saved;
  }

  look(dx: number, dy: number) {
    if (!this.alive) return;
    const p = this.s.player;
    p.yaw = (p.yaw + dx) % TAU;
    p.pitch = clamp(p.pitch - dy, -1.32, 1.28);
  }

  jump() { if (this.velocity !== 0 || !this.alive) return; this.velocity = 6.6; this.sounds.push('jump'); }

  selectHotbar(index: number) {
    if (index < 0 || index >= 9) return;
    this.selected = this.selected === index ? -1 : index;
    this.sounds.push('click');
    this.noticeTime = 0;
  }

  equipInSlot(hotbarIndex: number) { if (hotbarIndex >= 0 && hotbarIndex < 9) this.selected = hotbarIndex; }

  giveItem(item: ItemId, count = 1, dur?: number) {
    const left = addItem(this.s.slots, item, count, dur);
    if (left > 0) {
      if (!this.net?.isGuest) this.spawnDrop(this.s.player.x, this.s.player.z, item, left, dur);
      else this.message('Рюкзак полон! Освободи ячейку в рюкзаке');
    } else this.sounds.push('pickup');
  }

  spawnDrop(x: number, z: number, item: ItemId, count: number, dur?: number) {
    if (count <= 0) return;
    if (this.s.drops.length > 120) this.s.drops.shift();
    const drop: Drop = { id: this.s.nextId++, item, count, x, z, age: 0 };
    if (dur !== undefined || ITEMS[item].dur) drop.dur = dur ?? ITEMS[item].dur;
    this.s.drops.push(drop);
  }

  canPlaceAt(kind: Kind, x: number, z: number, origin?: Point) {
    const p = origin || this.s.player;
    const footprint = kind === 'wallWood' ? 1.35 : kind === 'wall' ? 1.15 : 1.4;
    return this.map.height(x, z) >= 0.5 && distance(p, { x, z }) > 1.85 &&
      !this.s.resources.some(r => r.hp > 0 && distance(r, { x, z }) < (r.kind === 'ironRock' || r.kind === 'crystal' ? 1.55 : 1.35)) &&
      !this.s.buildings.some(b => distance(b, { x, z }) < footprint) &&
      this.s.buildings.length < 300;
  }

  get placement() {
    const info = this.heldInfo;
    if (!info?.place) return null;
    const p = this.s.player;
    const reach = clamp(2.9 + p.pitch * 1.4, 2.35, 3.8);
    const x = Math.round((p.x + Math.sin(p.yaw) * reach) / CELL) * CELL;
    const z = Math.round((p.z - Math.cos(p.yaw) * reach) / CELL) * CELL;
    const yaw = Math.round(p.yaw / (Math.PI / 2)) * (Math.PI / 2);
    return { x, z, yaw, valid: this.canPlaceAt(info.place, x, z) };
  }

  canCraft(r: Recipe) {
    if (r.special === 'dog') return !this.s.dog && canPay(this.s.slots, r.cost);
    if (r.special === 'rest') return this.canRest;
    const nearOk = r.need === 'none' || (r.need === 'workbench' && this.nearWorkbench) || (r.need === 'fire' && this.heat);
    return nearOk && canPay(this.s.slots, r.cost);
  }

  craft(recipeId: string) {
    const r = RECIPES.find(item => item.id === recipeId);
    if (!r || !this.canCraft(r)) { this.sounds.push('error'); return false; }
    if (r.special === 'rest') { this.rest(); return true; }
    if (r.special === 'dog') {
      payCost(this.s.slots, r.cost);
      const p = this.s.player;
      this.s.dog = entity('dog', p.x + Math.cos(p.yaw) * 1.6, p.z + Math.sin(p.yaw) * 1.6, 100);
      this.message('Пёс доверился тебе и защищает тебя!', 3);
      this.sounds.push('craft'); this.save(); return true;
    }
    payCost(this.s.slots, r.cost);
    if (r.id === 'smeltIron') {
      if (this.net?.isGuest) this.net.guestSmelt?.(r.count);
      else this.s.statsSmelted += r.count;
    }
    const group = ITEMS[r.out].group;
    if (group === 'armor') {
      this.s.armorItem = makeSlot(r.out);
      this.message(`${ITEMS[r.out].name} надета: защита ${Math.round((ITEMS[r.out].armorDef || 0.3) * 100)}%!`);
    } else if (['tool', 'weapon', 'place', 'magic', 'summon'].includes(group)) {
      const left = addItem(this.s.slots, r.out, r.count, undefined, true);
      if (left < r.count) {
        const slotIndex = this.s.slots.findIndex((s, i) => i >= HOTBAR_START && s?.id === r.out);
        if (slotIndex >= HOTBAR_START) this.selected = slotIndex - HOTBAR_START;
      }
      this.message(`${ITEMS[r.out].name} создан! Предмет уже в руке.`);
    } else {
      addItem(this.s.slots, r.out, r.count);
      this.message(`Создано: ${ITEMS[r.out].name} ×${r.count}`);
    }
    this.cooldown = 0;
    this.s.score += r.need === 'none' ? 10 : 28;
    this.sounds.push(r.id === 'smeltIron' ? 'fireball' : 'craft');
    this.save();
    return true;
  }

  get canRest() { return this.alive && this.heat && !this.night && this.remaining > 4 && this.s.food > 10; }

  rest() {
    if (!this.canRest) return;
    this.s.food -= 8;
    this.s.hp = Math.min(100, this.s.hp + 26);
    this.s.time = this.dayLength - 2;
    this.selected = -1;
    this.message('Ночь опускается на лес. Берегись монстров...');
    this.sounds.push('pickup');
  }

  useSlot(slotIndex: number) {
    const s = this.s.slots[slotIndex];
    if (!s || !this.alive) return false;
    const info = ITEMS[s.id];
    if (info.group === 'food') {
      if (s.id !== 'meat' && this.s.food >= 99 && this.s.hp >= 99) { this.message('Ты уже сыт'); return false; }
      this.s.food = Math.min(100, this.s.food + (info.food || 0));
      this.s.hp = Math.min(100, this.s.hp + (info.heal || 0));
      this.takeOne(slotIndex); this.sounds.push('eat'); this.message(`${info.name}: силы прибавились`); return true;
    }
    if (info.group === 'heal') {
      if (this.s.hp >= 100) { this.message('Здоровье полное'); return false; }
      this.s.hp = Math.min(100, this.s.hp + (info.heal || 0));
      if (info.food) this.s.food = Math.min(100, this.s.food + info.food);
      this.takeOne(slotIndex); this.sounds.push('heal'); this.message(`${info.name}: здоровье восстановлено`); return true;
    }
    if (info.group === 'mana') {
      if (this.s.mana >= 99) { this.message('Мана полная!'); return false; }
      this.s.mana = Math.min(100, this.s.mana + (info.mana || 40));
      this.s.food = Math.min(100, this.s.food + (info.food || 0));
      this.takeOne(slotIndex); this.sounds.push('magic'); this.message('Мана восстановлена! Можно колдовать.'); return true;
    }
    if (info.group === 'armor') {
      const old = this.s.armorItem;
      this.s.armorItem = s; this.s.slots[slotIndex] = old;
      this.sounds.push('build'); this.message('Броня надета'); return true;
    }
    const target = this.selected >= 0 && !this.s.slots[HOTBAR_START + this.selected]
      ? HOTBAR_START + this.selected
      : this.s.slots.findIndex((v, i) => i >= HOTBAR_START && !v);
    const dest = target >= 0 ? target : HOTBAR_START;
    this.s.slots[dest] = s; this.s.slots[slotIndex] = null;
    this.selected = dest - HOTBAR_START;
    this.sounds.push('click'); this.message(`${info.name} взято в руку`); return true;
  }

  dropFromSlot(slotIndex: number, all = false) {
    const s = this.s.slots[slotIndex];
    if (!s) return;
    const count = all ? s.count : 1, dur = s.dur;
    this.s.slots[slotIndex] = s.count > count ? { ...s, count: s.count - count } : null;
    if (!this.net?.isGuest) {
      const p = this.s.player;
      this.spawnDrop(p.x + Math.sin(p.yaw) * 1.4, p.z - Math.cos(p.yaw) * 1.4, s.id, count, dur);
    } else this.net?.giveDroppedItem?.(s.id, count, dur, this.s.player);
  }

  private takeOne(slotIndex: number) {
    const s = this.s.slots[slotIndex];
    if (!s) return;
    if (s.count <= 1) this.s.slots[slotIndex] = null;
    else s.count--;
  }

  private wearHeld(amount = 1) {
    if (this.selected < 0) return;
    const i = HOTBAR_START + this.selected, s = this.s.slots[i];
    if (!s || s.dur === undefined) return;
    s.dur -= amount;
    if (s.dur <= 0) {
      this.message(`${ITEMS[s.id].name} сломался! Скрафть новый.`);
      this.s.slots[i] = null; this.sounds.push('stone');
    }
  }

  // Camera direction (identical to Three.js rotation 'YXZ' with yaw = -player.yaw).
  viewDir() {
    const p = this.s.player, cp = Math.cos(p.pitch);
    return { x: Math.sin(p.yaw) * cp, y: Math.sin(p.pitch), z: -Math.cos(p.yaw) * cp };
  }
  eyePos() { return { x: this.s.player.x, y: this.y + 1.58, z: this.s.player.z }; }

  use() {
    if (!this.alive || this.cooldown > 0) return;
    const held = this.held, info = this.heldInfo;
    if (held && info) {
      if (held.id === 'horn') {
        this.cooldown = 0.8; this.swing = 1;
        if (this.net?.isGuest) {
          this.takeOne(HOTBAR_START + this.selected);
          this.net.guestDragonHorn?.();
        } else if (this.summonDragon()) {
          this.takeOne(HOTBAR_START + this.selected);
        } else this.message('Дракон уже летает над островом!');
        return;
      }
      if (info.ranged === 'bow' || info.ranged === 'crossbow') {
        this.cooldown = info.ranged === 'crossbow' ? 0.95 : 0.6;
        if (countItem(this.s.slots, 'arrow') < 1) {
          this.message('Нет стрел! Скрафть их во вкладке «Верстак»: 2 дерева и 1 камень = 8 стрел', 2.5);
          this.sounds.push('error'); this.swing = 0.4; return;
        }
        payCost(this.s.slots, { arrow: 1 });
        this.swing = 1; this.wearHeld();
        this.sounds.push('bow');
        this.launchPlayerShot(info.ranged === 'crossbow' ? 'bolt' : 'arrow', info.ranged === 'crossbow' ? 35 : 29, info.ranged === 'crossbow' ? 62 : 36);
        return;
      }
      if (info.ranged === 'fire' || info.ranged === 'ice') {
        this.cooldown = info.ranged === 'fire' ? 0.62 : 0.52;
        const costMana = info.manaCost || 12;
        if (this.s.mana < costMana) {
          this.message(`Мало маны! Нужно ${costMana}. Выпей зелье маны или подожди немного`, 2.3);
          this.sounds.push('error'); return;
        }
        this.s.mana -= costMana;
        this.swing = 1; this.wearHeld();
        const kind: ShotKind = info.ranged === 'fire' ? 'fire' : 'ice';
        this.sounds.push(kind === 'fire' ? 'fireball' : 'ice');
        this.launchPlayerShot(kind, 24, kind === 'fire' ? 52 : 32);
        return;
      }
      if (info.group === 'food' || info.group === 'heal' || info.group === 'mana') {
        this.cooldown = 0.5; this.swing = 0.65;
        this.useSlot(HOTBAR_START + this.selected);
        return;
      }
      if (info.place) {
        this.cooldown = 0.32;
        this.tryPlace(info.place, this.selected);
        return;
      }
    }
    this.cooldown = held?.id === 'katana' ? 0.26 : held?.id === 'sword' ? 0.36 : held?.id === 'greatAxe' ? 0.42 : info?.group === 'weapon' ? 0.48 : 0.44;
    this.swing = 1;
    if (held?.id === 'katana') this.bursts.push({ x: this.s.player.x + Math.sin(this.s.player.yaw) * 1.6, z: this.s.player.z - Math.cos(this.s.player.yaw) * 1.6, y: this.y + 1.25, color: 0x67e8ff, count: 7 });
    this.doMelee();
  }

  private launchPlayerShot(kind: ShotKind, speed: number, damage: number) {
    const e = this.eyePos(), d = this.viewDir();
    const x = e.x + d.x * 0.6, y = e.y + d.y * 0.6 - 0.08, z = e.z + d.z * 0.6;
    if (this.net?.isGuest) this.net.guestShoot?.(kind, x, y, z, d.x * speed, d.y * speed, d.z * speed, damage);
    else this.spawnShot(kind, x, y, z, d.x * speed, d.y * speed, d.z * speed, damage, true);
    this.bursts.push({ x: x + d.x * 0.4, z: z + d.z * 0.4, y, color: kind === 'fire' ? 0xff9d26 : kind === 'ice' ? 0x77e8ff : 0xffffff, count: kind === 'fire' ? 10 : kind === 'ice' ? 6 : 2 });
  }

  spawnShot(kind: ShotKind, x: number, y: number, z: number, vx: number, vy: number, vz: number, damage: number, fromPlayer: boolean, owner?: string) {
    if (this.shots.length > 90) this.shots.shift();
    this.shots.push({ id: this.s.nextId++, kind, x, y, z, vx, vy, vz, damage, fromPlayer, owner, life: 4.2 });
  }

  tryPlace(_kind: Kind, hotbarIndex: number) {
    const spot = this.placement;
    if (!spot || !spot.valid) {
      this.message('Поставить здесь нельзя: отойди от деревьев, стен или других построек', 1.8);
      this.sounds.push('error'); return;
    }
    const slotIndex = HOTBAR_START + hotbarIndex;
    const item = this.s.slots[slotIndex];
    if (!item) return;
    const itemId = item.id;
    this.s.slots[slotIndex] = item.count > 1 ? { ...item, count: item.count - 1 } : null;
    if (this.net?.isGuest) {
      this.net.guestPlace(ITEMS[itemId].place!, spot.x, spot.z, spot.yaw);
      this.swing = 1; return;
    }
    this.placeObject(ITEMS[itemId].place!, spot.x, spot.z, spot.yaw);
    this.s.score += 15;
    this.sounds.push('build');
    this.message(itemId === 'workbench' ? 'Верстак поставлен! Рядом с ним открыта Мастерская' : itemId === 'campfire' ? 'Костёр горит: согревает и лечит' : `${ITEMS[itemId].name} построен`);
    this.bursts.push({ x: spot.x, z: spot.z, y: this.map.ground(spot) + 0.6, color: 0xe6a94f, count: 12 });
  }

  placeObject(kind: Kind, x: number, z: number, yaw: number): Entity {
    const b = entity(kind, x, z, kind === 'wallWood' ? 120 : 100, yaw, this.s.nextId++);
    if (kind === 'fire') this.s.statsBuiltFire++;
    if (kind === 'workbench') this.s.statsBuiltWB++;
    this.s.buildings.push(b);
    this.revision++;
    return b;
  }

  // ---- PRECISE RAYCAST HITBOXES: hit only what your crosshair actually intersects. ----
  target(): Entity | null {
    if (this.heldInfo?.place || this.heldInfo?.ranged || ['food', 'heal', 'mana', 'summon'].includes(this.heldInfo?.group || '')) return null;
    const e = this.eyePos(), d = this.viewDir();
    const reach = this.heldInfo?.reach || 2.45;
    let bestT = reach + 1, found: Entity | null = null;
    // Solid walls block your swing — you cannot punch through walls.
    for (const b of this.s.buildings) {
      if (b.kind === 'wallWood') { const t = this.rayBox(e, d, b.x, this.map.ground(b), b.z, 1.45, 1.45, 1.45); if (t !== null && t < bestT) bestT = t; }
      else if (b.kind === 'wall') { const t = this.rayCylinder(e, d, b.x, b.z, this.map.ground(b), this.map.ground(b) + 1.6, 0.55); if (t !== null && t < bestT) bestT = t; }
    }
    for (const m of this.s.mobs) {
      if (m.hp <= 0 || m.kind === 'dog') continue;
      const shape = this.mobBody(m);
      const t = this.raySphere(e, d, shape.x, shape.y, shape.z, shape.r * 0.75);
      if (t !== null && t <= reach && t < bestT) { bestT = t; found = m; }
    }
    for (const r of this.s.resources) {
      if (r.hp <= 0) continue;
      let t: number | null = null;
      const gy = this.map.ground(r);
      if (r.kind === 'pine' || r.kind === 'birch') t = this.rayCylinder(e, d, r.x, r.z, gy - 0.1, gy + 3.4, r.kind === 'pine' ? 0.48 : 0.36);
      else if (r.kind === 'rock') t = this.raySphere(e, d, r.x, gy + 0.5, r.z, 0.88);
      else if (r.kind === 'bush') t = this.raySphere(e, d, r.x, gy + 0.45, r.z, 0.8);
      else if (r.kind === 'ironRock') t = this.raySphere(e, d, r.x, gy + 0.75, r.z, 1.15);
      else if (r.kind === 'crystal') t = this.raySphere(e, d, r.x, gy + 1.05, r.z, 0.85);
      if (t !== null && t <= reach && t < bestT) { bestT = t; found = r; }
    }
    return found;
  }

  private mobBody(m: Entity) {
    const gy = this.map.ground(m);
    if (m.kind === 'dragon') return { x: m.x, y: gy + (m.alt || 2) + 1.2, z: m.z, r: 2.5 };
    if (m.kind === 'goblin' || m.kind === 'shaman') return { x: m.x, y: gy + 0.92, z: m.z, r: 0.62 };
    if (m.kind === 'ghoul') return { x: m.x, y: gy + 1.05, z: m.z, r: 0.62 };
    if (m.kind === 'boar') return { x: m.x, y: gy + 0.65, z: m.z, r: 0.82 };
    if (m.kind === 'brute') return { x: m.x, y: gy + 1.0, z: m.z, r: 1.0 };
    return { x: m.x, y: gy + 0.85, z: m.z, r: 0.72 };
  }

  private raySphere(e: Point & { y: number }, d: { x: number; y: number; z: number }, sx: number, sy: number, sz: number, r: number): number | null {
    const ox = e.x - sx, oy = e.y - sy, oz = e.z - sz;
    const b = ox * d.x + oy * d.y + oz * d.z;
    const c = ox * ox + oy * oy + oz * oz - r * r;
    if (c <= 0) return Math.sqrt(Math.max(0, ox * ox + oy * oy + oz * oz)) < 0.9 ? 0 : null;
    const disc = b * b - c;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    return t >= 0 ? t : null;
  }

  private rayCylinder(e: Point & { y: number }, d: { x: number; y: number; z: number }, cx: number, cz: number, y0: number, y1: number, rad: number): number | null {
    const ox = e.x - cx, oz = e.z - cz;
    const a = d.x * d.x + d.z * d.z;
    let tBest = Infinity;
    if (a > 0.00001) {
      const b = ox * d.x + oz * d.z;
      const c = ox * ox + oz * oz - rad * rad;
      const disc = b * b - a * c;
      if (disc < 0) return null;
      tBest = (-b - Math.sqrt(disc)) / a;
    } else {
      if (ox * ox + oz * oz > rad * rad) return null;
      tBest = 0;
    }
    if (tBest < 0) tBest = 0;
    const hitY = e.y + d.y * tBest;
    if (hitY < y0 || hitY > y1) return null;
    return tBest;
  }

  private rayBox(e: Point & { y: number }, d: { x: number; y: number; z: number }, bx: number, by: number, bz: number, w: number, h: number, dep: number): number | null {
    // Slab test for an axis-aligned box.
    let tmin = -Infinity, tmax = Infinity;
    const pairs: [number, number, number, number][] = [[e.x, d.x, bx - w / 2, bx + w / 2], [e.y, d.y, by, by + h], [e.z, d.z, bz - dep / 2, bz + dep / 2]];
    for (const [o, dir, lo, hi] of pairs) {
      if (Math.abs(dir) < 1e-7) { if (o < lo || o > hi) return null; continue; }
      let t1 = (lo - o) / dir, t2 = (hi - o) / dir;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
    return tmax >= 0 ? Math.max(0, tmin) : null;
  }

  private doMelee() {
    const o = this.target();
    if (!o) { this.sounds.push('swing'); return; }
    if (isMobKind(o.kind)) {
      const damage = this.heldInfo?.damage || 9;
      if (this.net?.isGuest) {
        o.hit = 0.2;
        this.bursts.push({ x: o.x, z: o.z, y: this.map.ground(o) + (o.alt || 0) + 1, color: o.kind === 'dragon' ? 0xff9c2a : 0xc9152e, count: 9 });
        this.sounds.push('hit');
        if (o.id !== undefined) this.net.guestHitMob(o.id, damage);
        this.wearHeld();
      } else this.damageMob(o, damage);
      return;
    }
    if (!isResourceKind(o.kind)) return;
    const idx = this.s.resources.indexOf(o);
    const dmg = this.resourceDamage(o.kind);
    o.hit = 0.2;
    this.bursts.push({ x: o.x, z: o.z, y: this.map.ground(o) + (o.kind === 'bush' ? 0.5 : 1.4), color: o.kind === 'rock' || o.kind === 'ironRock' ? 0xa7a59e : o.kind === 'crystal' ? 0xbb7dff : o.kind === 'bush' ? 0xd82434 : 0xd89955, count: 10 });
    this.sounds.push(o.kind === 'rock' || o.kind === 'ironRock' ? 'stone' : o.kind === 'bush' ? 'pickup' : o.kind === 'crystal' ? 'ice' : 'wood');
    if (this.net?.isGuest) {
      const gains = this.awardResource(o, 1);
      this.net.guestHitResource(idx, dmg, gains.wood, gains.stone);
      this.wearHeld();
    } else this.hitResourceIndex(idx, dmg, true);
  }

  resourceDamage(kind: Kind) {
    if (kind === 'bush') return 2;
    if (kind === 'rock' || kind === 'ironRock') return this.heldInfo?.stoneHit || 1;
    if (kind === 'crystal') return Math.max(1, Math.round((this.heldInfo?.stoneHit || 2) * 0.7));
    return this.heldInfo?.woodHit || 1;
  }

  private awardResource(r: Entity, _scale: number): { wood: number; stone: number } {
    let wood = 0, stone = 0;
    const held = this.heldInfo;
    if (r.kind === 'bush') { this.giveItem('berries', 3); this.giveItem('fiber', 2); }
    else if (r.kind === 'pine' || r.kind === 'birch') { wood = (held?.woodHit || 1) >= 7 ? 2 : 1; this.giveItem('wood', wood); }
    else if (r.kind === 'rock') {
      stone = (held?.stoneHit || 1) >= 4 ? 2 : 1;
      this.giveItem('stone', stone);
      if (this.random() < 0.25) this.giveItem('coal', 1);
    } else if (r.kind === 'ironRock') {
      this.giveItem('ironOre', (held?.stoneHit || 1) >= 4 ? 2 : 1);
    } else if (r.kind === 'crystal') {
      this.giveItem('crystal', (held?.stoneHit || 1) >= 4 ? 2 : 1);
    }
    return { wood, stone };
  }

  hitResourceIndex(index: number, dmg: number, rewardLocal: boolean, woodGiven = 0, stoneGiven = 0) {
    const r = this.s.resources[index];
    if (!r || r.hp <= 0) return;
    r.hp -= dmg;
    r.hit = 0.2;
    if (rewardLocal) {
      const got = this.awardResource(r, 1);
      this.s.statsWood += got.wood;
      this.s.statsStone += got.stone;
      this.message(r.kind === 'bush' ? 'Ягоды и волокно в рюкзаке' : `${ITEMS[r.kind === 'rock' ? 'stone' : r.kind === 'ironRock' ? 'ironOre' : r.kind === 'crystal' ? 'crystal' : 'wood'].name} +... (в рюкзаке)`, 1.0);
    } else {
      this.s.statsWood += woodGiven; this.s.statsStone += stoneGiven;
    }
    if (r.hp <= 0) {
      r.hp = 0; this.revision++;
      this.s.score += r.kind === 'crystal' || r.kind === 'ironRock' ? 30 : r.kind === 'bush' ? 8 : 20;
      if (rewardLocal) {
        if (r.kind === 'rock') this.giveItem('stone', 3);
        else if (r.kind === 'ironRock') { this.giveItem('ironOre', 4); this.message('Руда добрана! Плавь её с углём у костра'); }
        else if (r.kind === 'crystal') { this.giveItem('crystal', 3); this.sounds.push('magic'); }
        else if (r.kind !== 'bush') { this.giveItem('wood', 3); this.s.statsWood += 3; }
      }
    }
  }

  get level() { return 1 + Math.floor(Math.sqrt(this.s.score / 100)); }

  damageMob(o: Entity, dmg: number) {
    if (o.hp <= 0) return;
    dmg *= 1 + 0.05 * (this.level - 1) + 0.03 * scrollCount();
    if (o.kind !== 'dragon') dmg /= [1, 1.3, 1.4, 1.7, 1.2][biomeOf(o.x, o.z)];
    o.hp -= dmg;
    o.hit = 0.2;
    if (o.kind === 'boar' || o.kind === 'goblin' || o.kind === 'shaman') o.angry = 18;
    this.bursts.push({ x: o.x, z: o.z, y: this.map.ground(o) + (o.alt || 0) + 0.9, color: o.kind === 'goblin' || o.kind === 'shaman' ? 0x5cbf36 : 0xd41830, count: 11 });
    this.addBlood(o.x, o.z);
    this.sounds.push('hit');
    if (o.hp > 0) return;
    const points = o.kind === 'dragon' ? 3000 : o.kind === 'shaman' ? 120 : o.kind === 'goblin' ? 90 : o.kind === 'deer' ? 25 : o.kind === 'boar' ? 45 : o.kind === 'wolf' ? 80 : o.kind === 'ghoul' ? 95 : 190;
    this.s.score += points;
    this.s.kills++;
    if (points >= 90 && Math.random() < 0.4) grantScroll();
    this.sounds.push('kill');
    this.bursts.push({ x: o.x, z: o.z, y: this.map.ground(o) + (o.alt || 0) + 0.8, color: 0xff8b24, count: o.kind === 'dragon' ? 45 : 18 });
    this.addBlood(o.x, o.z, o.kind === 'dragon' ? 2.2 : 1.2);
    const d = (item: ItemId, count: number, dur?: number) => this.spawnDrop(o.x + (this.random() - 0.5) * 2.2, o.z + (this.random() - 0.5) * 2.2, item, count, dur);
    if (o.kind === 'deer') { d('meat', 2 + (this.random() > 0.5 ? 1 : 0)); d('hide', 1 + (this.random() > 0.4 ? 1 : 0)); d('bone', 2); d('blood', 1); }
    else if (o.kind === 'boar') { d('meat', 3); d('hide', 2); d('bone', 2); d('blood', 2); }
    else if (o.kind === 'wolf') { d('meat', 1); d('hide', 2); d('bone', 2); d('blood', 2); }
    else if (o.kind === 'ghoul') { d('bone', 3); d('blood', 3); d('crystal', this.random() > 0.65 ? 1 : 0); }
    else if (o.kind === 'goblin') {
      d('bone', 2); d('hide', 1); d('ironOre', 2); d('crystal', this.random() > 0.35 ? 1 : 0); d('meat', this.random() > 0.5 ? 1 : 0);
    } else if (o.kind === 'shaman') {
      d('crystal', 3); d('manaPotion', 1); d('bone', 2); d('blood', 2);
    } else if (o.kind === 'dragon') {
      d('iron', 10); d('crystal', 14); d('bone', 8); d('hide', 6); d('manaPotion', 4); d('katana', 1, ITEMS.katana.dur);
      this.announce('ДРАКОН ПОВЕРЖЕН! ОСТРОВ СВОБОДЕН!');
      this.sounds.push('dawn');
    }
    if (o.kind === 'goblin' || o.kind === 'shaman') this.s.statsGoblins++;
    if (o.kind === 'dragon') this.s.statsDragon++;
    this.s.mobs = this.s.mobs.filter(m => m !== o);
  }

  addBlood(x: number, z: number, r = 0.8) {
    if (this.blood.length > 80) this.blood.shift();
    this.blood.push({ x, z, r: r + this.random() * 0.35 });
  }

  summonDragon(): boolean {
    if (this.s.mobs.some(m => m.kind === 'dragon')) return false;
    const p = this.s.player;
    let x = p.x + 22, z = p.z - 22;
    for (let a = 0; a < TAU; a += 0.4) {
      const tx = p.x + Math.cos(a) * 24, tz = p.z + Math.sin(a) * 24;
      if (Math.hypot(tx, tz) < SHORE - 5) { x = tx; z = tz; break; }
    }
    const m = entity('dragon', x, z, 750 + (this.s.day - 1) * 30, Math.atan2(p.x - x, -(p.z - z)), this.s.nextId++);
    m.alt = 16;
    m.wander = 0; m.cooldown = 3; m.angry = 9999;
    m.maxHp = m.hp;
    this.s.mobs.push(m);
    this.s.statsDragonSummoned++;
    this.announce('ДРАКОН ПРИЛЕТЕЛ НА ОСТРОВ!');
    this.sounds.push('roar');
    this.sounds.push('horn');
    return true;
  }

  private floor() {
    const p = this.s.player;
    let y = this.map.ground(p);
    for (const o of this.s.resources) {
      if ((o.kind === 'rock' || o.kind === 'ironRock') && o.hp > 0 && (p.x - o.x) ** 2 + (p.z - o.z) ** 2 < 0.65) y = Math.max(y, this.map.ground(o) + 1.12);
    }
    return y;
  }

  private walk(dx: number, dz: number) {
    const p = this.s.player;
    // Smaller player hitbox so narrow passages between trees and rocks feel natural.
    const blocked = (x: number, z: number) => {
      if (x * x + z * z > SHORE * SHORE) return true;
      for (const o of this.s.resources) {
        if (o.hp <= 0 || o.kind === 'bush' || Math.abs(o.x - x) > 1.1 || Math.abs(o.z - z) > 1.1) continue;
        if ((o.kind === 'rock' || o.kind === 'ironRock') && this.y > this.map.ground(o) + 0.95) continue;
        const r = o.kind === 'rock' || o.kind === 'ironRock' ? 0.55 : o.kind === 'crystal' ? 0.5 : 0.32;
        if ((o.x - x) ** 2 + (o.z - z) ** 2 < r * r) return true;
      }
      return this.s.buildings.some(b => {
        if (b.kind === 'wallWood') return Math.abs(b.x - x) < 0.95 && Math.abs(b.z - z) < 0.95;
        if (b.kind === 'wall') return distance(b, { x, z }) < 0.7;
        if (b.kind === 'workbench' || b.kind === 'furnace') return distance(b, { x, z }) < 0.9;
        return false;
      });
    };
    if (dx && !blocked(p.x + dx, p.z)) p.x += dx;
    if (dz && !blocked(p.x, p.z + dz)) p.z += dz;
  }

  private wallBetween(a: Point, b: Point) {
    return this.s.buildings.some(w => {
      if (w.kind !== 'wall' && w.kind !== 'wallWood') return false;
      const dx = b.x - a.x, dz = b.z - a.z;
      const l2 = dx * dx + dz * dz || 1;
      const t = clamp(((w.x - a.x) * dx + (w.z - a.z) * dz) / l2, 0.08, 0.92);
      const px = a.x + t * dx, pz = a.z + t * dz;
      return Math.hypot(w.x - px, w.z - pz) < 0.85;
    });
  }

  private moveMob(o: Entity, dx: number, dz: number) {
    let x = o.x + dx, z = o.z + dz;
    if (x * x + z * z > (SHORE - 0.6) ** 2 || this.map.height(x, z) < -0.5) return;
    for (const obstacle of this.s.resources) {
      if (obstacle.hp <= 0 || obstacle.kind === 'bush') continue;
      const r = obstacle.kind === 'rock' || obstacle.kind === 'ironRock' ? 1.15 : 0.75;
      const ax = x - obstacle.x, az = z - obstacle.z;
      if (ax * ax + az * az >= r * r) continue;
      const along = (ax * dz - az * dx >= 0 ? 1 : -1) * Math.hypot(dx, dz) / r;
      const scale = r / (Math.hypot(ax, az) || 1);
      x = obstacle.x + (ax - az * along) * scale;
      z = obstacle.z + (az + ax * along) * scale;
    }
    for (const b of this.s.buildings) {
      if (b.kind === 'wall' || b.kind === 'wallWood' || b.kind === 'workbench' || b.kind === 'furnace') {
        const d = distance(b, { x, z });
        if (d < 1.2 && d > 0.01) { x = b.x + (x - b.x) / d * 1.2; z = b.z + (z - b.z) / d * 1.2; }
      }
    }
    o.x = x; o.z = z;
  }

  private spawnNightMob() {
    const s = this.s;
    const targets = [{ x: s.player.x, z: s.player.z }, ...(this.net?.hostTargets() || [])];
    const center = targets[Math.floor(Math.random() * targets.length)];
    const angle = Math.random() * TAU;
    let x = center.x + Math.sin(angle) * (13 + Math.random() * 5), z = center.z - Math.cos(angle) * (13 + Math.random() * 5);
    if (x * x + z * z > (SHORE - 2) ** 2) { x = center.x - Math.sin(angle) * 13; z = center.z + Math.cos(angle) * 13; }
    const f = Math.min(1, (SHORE - 1.5) / (Math.hypot(x, z) || 1));
    const groupBonus = 1 + (targets.length - 1) * 0.13;
    let kind: Kind = 'wolf';
    if (s.wave > 0 && s.wave % 4 === 3) kind = 'shaman'; // Goblin night-raider shamans join from night 1!
    else if (s.day >= 2 && s.wave % 3 === 1) kind = 'ghoul';
    else if (s.day >= 3 && s.wave % 5 === 2) kind = 'brute';
    const base = kind === 'shaman' ? 40 : kind === 'ghoul' ? 62 : kind === 'brute' ? 135 : 44;
    const hp = Math.round((base + (s.day - 1) * 8) * groupBonus);
    const m = entity(kind, x * f, z * f, hp, angle + Math.PI, s.nextId++);
    m.angry = 999; m.targetX = x * f; m.targetZ = z * f;
    s.mobs.push(m);
    s.wave++;
    s.nextWolf = s.time + Math.max(2.4, 8.4 - s.day * 0.65);
  }

  private mobsAI(dt: number, players: { peerId?: string; x: number; z: number }[]) {
    const s = this.s;
    if (s.dog) {
      const dog = s.dog;
      let enemy: Entity | undefined, closest = 11;
      for (const m of s.mobs) {
        if (!isHostileKind(m.kind) || m.kind === 'dragon' || m.hp <= 0) continue;
        const d = distance(m, s.player);
        if (d < closest) { closest = d; enemy = m; }
      }
      const to = enemy || { x: s.player.x - Math.cos(s.player.yaw) * 2, z: s.player.z - Math.sin(s.player.yaw) * 2 };
      const d = distance(to, dog) || 0.01;
      dog.cooldown -= dt;
      if (d > 0.2) dog.yaw = Math.atan2(to.x - dog.x, -(to.z - dog.z));
      if (d > (enemy ? 1.2 : 0.4)) {
        dog.x += (to.x - dog.x) / d * dt * 7; dog.z += (to.z - dog.z) / d * dt * 7; dog.stride += dt * 18;
      } else if (enemy && dog.cooldown <= 0) { dog.cooldown = 1.2; this.damageMob(enemy, 16); }
      else if (!enemy) dog.yaw = s.player.yaw;
    }

    for (const o of [...s.mobs]) {
      if (o.hp <= 0) continue;
      o.cooldown -= dt;
      o.hit = Math.max(0, o.hit - dt);
      if (o.freeze && o.freeze > 0) {
        o.freeze = Math.max(0, o.freeze - dt);
        o.stride += dt * 0.4;
        continue; // Frozen in ice: cannot move or attack while chilled!
      }
      if (o.angry) o.angry = Math.max(0, o.angry - dt);
      if (o.kind === 'dragon') { this.dragonAI(o, dt, players); continue; }

      let nearest = players[0] || s.player, distP = distance(o, nearest);
      for (const p of players) { const d = distance(o, p); if (d < distP) { distP = d; nearest = p; } }
      const provokedBoar = o.kind === 'boar' && ((o.angry || 0) > 0 || distP < (this.night ? 2.2 : 1.6));

      if (o.kind === 'deer' || (o.kind === 'boar' && !provokedBoar)) {
        o.wander = (o.wander || 0) - dt;
        if (o.kind === 'deer' && distP < 8) {
          const dx = (o.x - nearest.x) / (distP || 1), dz = (o.z - nearest.z) / (distP || 1);
          o.yaw = Math.atan2(dx, -dz);
          this.moveMob(o, dx * dt * 4.9, dz * dt * 4.9); o.stride += dt * 15;
        } else {
          this.wanderStep(o, dt, o.kind === 'boar' ? 3.5 : 7, o.kind === 'boar' ? 1.2 : 0.9);
        }
        continue;
      }

      if (o.kind === 'shaman') {
        // Goblin shaman keeps distance and hurls dark magic bolts.
        o.yaw = Math.atan2(nearest.x - o.x, -(nearest.z - o.z));
        if (distP < 6.5) {
          const dx = (o.x - nearest.x) / (distP || 1), dz = (o.z - nearest.z) / (distP || 1);
          this.moveMob(o, dx * dt * 2.6, dz * dt * 2.6); o.stride += dt * 7;
        } else if (distP > 13 && o.angry! > 0 || distP > 18) {
          this.moveMob(o, (nearest.x - o.x) / (distP || 1) * dt * 2.3, (nearest.z - o.z) / (distP || 1) * dt * 2.3);
        } else {
          o.wander = (o.wander || 0) - dt;
          if (o.wander! < 0) { o.wander = 3; }
        }
        const canSee = distP < 16 && !this.wallBetween(o, nearest);
        if (canSee && o.cooldown <= 0) {
          const gx = o.x, gz = o.z, gy = this.map.ground(o) + 1.45;
          const speed = 12;
          const dx = nearest.x - gx, dz = nearest.z - gz, dd = Math.hypot(dx, dz) || 1;
          const ty = this.map.ground(nearest) + 1.0;
          const flightT = dd / speed;
          const vy = (ty - gy) / flightT + 0.5 * 2 * flightT;
          this.spawnShot('shaman', gx + dx / dd * 0.8, gy, gz + dz / dd * 0.8, dx / dd * speed, vy, dz / dd * speed, 11 + this.s.day * 0.6, false);
          o.cooldown = 3.1; this.sounds.push('magic');
        }
        continue;
      }

      // Goblins guard their camp and rush intruders; wolves and ghouls hunt at night.
      if (o.kind === 'goblin' && distP > 10.5 && !(o.angry && o.angry > 0)) {
        this.wanderStep(o, dt, 6, 1.6); continue;
      }

      const reach = o.kind === 'boar' ? 1.42 : o.kind === 'goblin' ? 1.32 : o.kind === 'ghoul' ? 1.45 : o.kind === 'brute' ? 1.75 : 1.34;
      const wall = s.buildings.find(b => (b.kind === 'wall' || b.kind === 'wallWood') && distance(b, o) < 1.55);
      if (wall && (distance(wall, nearest) < distP + 1.5 || provokedBoar)) {
        if (o.cooldown <= 0) {
          wall.hp -= o.kind === 'brute' ? 35 : 20;
          if (o.kind !== 'goblin') this.damageMob(o, o.kind === 'boar' ? 5 : 10);
          this.sounds.push('wood');
          o.cooldown = 1.35;
          if (wall.hp <= 0) { s.buildings = s.buildings.filter(b => b !== wall); this.revision++; }
        }
        continue;
      }
      if (distP > reach) {
        const speedBase = o.kind === 'goblin' ? 3.3 : o.kind === 'ghoul' ? 2.1 + s.day * 0.05 : o.kind === 'boar' ? 4.7 : Math.min(5.1, (o.kind === 'brute' ? 2.5 : 2.1) + s.day * 0.15);
        const speed = speedBase;
        let dx = (nearest.x - o.x) / (distP || 1), dz = (nearest.z - o.z) / (distP || 1);
        for (const other of s.mobs) {
          if (other === o || !isMobKind(other.kind) || other.kind === 'dragon') continue;
          const sep = distance(other, o);
          if (sep < 1.2 && sep > 0.01) { dx += (o.x - other.x) / sep * (1.2 - sep) * 0.8; dz += (o.z - other.z) / sep * (1.2 - sep) * 0.8; }
        }
        const ox = o.x, oz = o.z;
        this.moveMob(o, dx * speed * dt, dz * speed * dt);
        o.yaw = Math.atan2(dx, -dz);
        o.stride += Math.hypot(o.x - ox, o.z - oz) * 4;
      } else if (o.cooldown <= 0 && !this.wallBetween(o, nearest)) {
        const raw = (o.kind === 'boar' ? 11 : o.kind === 'goblin' ? 10 : o.kind === 'ghoul' ? 11 : o.kind === 'brute' ? 18 : 9) + s.day * 1.0;
        o.cooldown = Math.max(1.05, 1.8 - s.day * 0.03);
        if (!nearest.peerId) this.hurtPlayer(raw, names[o.kind] + ' победил тебя');
        else this.net?.hurtPeer(nearest.peerId, raw);
      }
      for (const b of s.buildings) {
        if (b.kind === 'fire' && distance(o, b) < 3.2) {
          o.hp -= dt * (o.kind === 'boar' ? 6 : 9);
          if (o.hp <= 0) this.damageMob(o, 1);
        }
      }
    }
    if (s.mobs.some(m => m.hp <= 0)) s.mobs = s.mobs.filter(m => m.hp > 0);
  }

  private wanderStep(o: Entity, dt: number, roamR: number, speed: number) {
    o.wander = (o.wander || 0) - dt;
    const hx = o.targetX ?? o.x, hz = o.targetZ ?? o.z;
    if (o.wander! <= 0 || o.targetX === undefined || o.targetZ === undefined) {
      const a = Math.random() * TAU, r = Math.random() * roamR;
      o.targetX = clamp(hx + Math.cos(a) * r, -SHORE + 3, SHORE - 3);
      o.targetZ = clamp(hz + Math.sin(a) * r, -SHORE + 3, SHORE - 3);
      if (o.kind === 'goblin' || o.kind === 'shaman') {
        // Goblins stay loosely near their camp anchor.
        if (distance({ x: o.targetX, z: o.targetZ }, { x: hx, z: hz }) > roamR * 1.5) { o.targetX = hx; o.targetZ = hz; }
      }
      o.wander = 3 + Math.random() * 5;
    }
    const d = distance(o, { x: o.targetX!, z: o.targetZ! });
    if (d > 0.7) {
      const dx = (o.targetX! - o.x) / d, dz = (o.targetZ! - o.z) / d;
      this.moveMob(o, dx * dt * speed, dz * dt * speed);
      o.yaw = Math.atan2(dx, -dz); o.stride += dt * speed * 3;
    }
  }

  private dragonAI(o: Entity, dt: number, players: { peerId?: string; x: number; z: number }[]) {
    const s = this.s;
    let target = players[0] || s.player, bestD = distance(o, target);
    for (const p of players) { const d = distance(o, p); if (d < bestD) { bestD = d; target = p; } }
    o.wander = ((o.wander || 0) + dt) % 17;
    const swooping = o.wander > 11.2;
    const radius = swooping ? 5 : 13;
    const ang = this.clockDragon() * (swooping ? 0.38 : 0.42) + (o.id || 0);
    const tx = target.x + Math.cos(ang) * radius, tz = target.z + Math.sin(ang) * radius;
    const speed = swooping ? 5.2 : 9.5;
    const dx = tx - o.x, dz = tz - o.z, dd = Math.hypot(dx, dz) || 1;
    o.x += (dx / dd) * Math.min(dd, speed * dt);
    o.z += (dz / dd) * Math.min(dd, speed * dt);
    if (Math.hypot(o.x, o.z) > SHORE - 3) { o.x *= 0.92; o.z *= 0.92; }
    const groundAlt = swooping ? 2.4 : 9.0;
    o.alt = (o.alt ?? 14) + (groundAlt - (o.alt ?? 14)) * Math.min(1, dt * (swooping ? 1.4 : 1.1));
    // Face toward target player on low passes, otherwise along flight path.
    const face = swooping || dd < 2.5 ? Math.atan2(target.x - o.x, -(target.z - o.z)) : Math.atan2(dx, -dz);
    o.yaw = face;
    o.stride += dt * (swooping ? 9 : 6.5); // Wing flapping speed!
    if (o.cooldown <= 0) {
      const mouthY = this.map.ground(o) + (o.alt || 4) + 1.4;
      const ddx = target.x - o.x, ddz = target.z - o.z, d2 = Math.hypot(ddx, ddz) || 1;
      const ty = this.map.ground(target) + 0.8;
      const fl = d2 / 18;
      const vy = (ty - mouthY) / fl;
      this.spawnShot('dragon', o.x + ddx / d2 * 1.8, mouthY, o.z + ddz / d2 * 1.8, ddx / d2 * 18, vy, ddz / d2 * 18, 17, false);
      o.cooldown = swooping ? 2.6 : 3.6;
      this.sounds.push('fireball');
    }
    // Dragon bite/claw only if close and low.
    if (swooping && bestD < 3.4 && (o.alt || 5) < 4 && !this.wallBetween(o, target)) {
      if ((o.angry || 0) <= 0) {
        if (!target.peerId) this.hurtPlayer(20, 'Дракон смял тебя лапами');
        else this.net?.hurtPeer(target.peerId, 20);
        o.angry = 1.8;
      }
    }
  }

  private dragonClock = 0;
  private clockDragon() { return this.dragonClock; }

  private hurtPlayer(damage: number, reason: string) {
    const armorDur = this.s.armorItem;
    const amount = Math.max(0, damage * (1 - this.armorDefense));
    if (armorDur) {
      armorDur.dur = Math.max(0, (armorDur.dur || 0) - 2);
      if (armorDur.dur === 0) { this.s.armorItem = null; this.message('Твоя броня развалилась от ударов!'); }
    }
    this.s.hp = Math.max(0, this.s.hp - amount);
    if (this.s.hp <= 0) {
      this.endReason = reason;
      this.respawnTimer = 4;
      this.sounds.push('death');
    } else if (this.hurt < 0.4) { this.hurt = 1; this.sounds.push('hurt'); }
  }

  damageFromNetwork(amount: number, reason: string) { this.hurtPlayer(amount, reason); }

  private advanceTime(dt: number) {
    const s = this.s, wasNight = this.night;
    s.time += dt;
    if (!wasNight && this.night) { this.announce(`Ночь ${s.day}. Музыка тьмы звучит в лесу`); this.sounds.push('howl'); }
    // Story chapter 6: if the player did not summon the dragon with the horn, the dragon comes itself on the night of this chapter!
    if (this.night && s.quest === 5 && s.time - this.dayLength > 5 && !s.mobs.some(m => m.kind === 'dragon')) {
      this.summonDragon();
    }
    const hostileCount = s.mobs.reduce((n, m) => n + (isHostileKind(m.kind) && m.kind !== 'goblin' && m.kind !== 'shaman' && m.kind !== 'dragon' ? 1 : 0), 0);
    const cap = 8 + (this.net?.hostTargets().length || 0) * 3;
    if (this.night && s.time >= s.nextWolf && hostileCount < cap) this.spawnNightMob();
    if (s.time < this.dayLength + this.nightLength) return;
    const points = 200 * s.day;
    s.score += points;
    s.time = 0; s.wave = 0; s.nextWolf = 0; s.day++;
    s.mobs = s.mobs.filter(m => !['wolf', 'brute', 'ghoul'].includes(m.kind));
    const wildlife = s.mobs.filter(m => m.kind === 'deer' || m.kind === 'boar').length;
    for (let i = 0; i < Math.max(0, Math.min(6, 20 - wildlife)); i++) {
      const a = Math.random() * TAU, r = 18 + Math.random() * 12, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (this.map.height(x, z) < 1.2 || distance({ x, z }, s.player) < 10) continue;
      const boar = i % 3 === 1;
      s.mobs.push(entity(boar ? 'boar' : 'deer', x, z, boar ? 55 : 30, Math.random() * TAU, s.nextId++));
    }
    for (const r of s.resources) {
      if (distance(r, s.player) < 2.2 || s.buildings.some(b => distance(b, r) < 1.5)) continue;
      r.hp = RESOURCE_HP[r.kind] || r.maxHp; r.maxHp = RESOURCE_HP[r.kind] || r.maxHp;
    }
    // Goblins reinforce their camps a little each day.
    const goblinsNow = s.mobs.filter(m => m.kind === 'goblin' || m.kind === 'shaman').length;
    if (goblinsNow < 14) for (const camp of this.map.camps.slice(0, 3)) {
      const m = entity('goblin', camp.x + (Math.random() - 0.5) * 4, camp.z + (Math.random() - 0.5) * 4, 44, 0, s.nextId++);
      m.targetX = camp.x; m.targetZ = camp.z; s.mobs.push(m);
    }
    this.blood.length = 0;
    this.revision++; this.sounds.push('dawn'); this.announce(`Уровень ${s.day}  /  +${points} очков`);
    this.save();
  }

  private advanceStory() {
    const s = this.s;
    while (s.quest < STORY.length) {
      const info = chapterInfo(s.quest, this);
      if (!info.done) break;
      const ch = STORY[s.quest];
      if (s.quest === 6) { s.score += 3000; this.sounds.push('quest'); }
      else {
        for (const [id, count] of ch.rewards) this.giveItem(id, count);
        this.net?.rewardPeers?.(ch.rewards);
        this.s.score += 150;
      }
      s.quest++;
      this.sounds.push('quest');
      this.announce(s.quest >= STORY.length ? 'СЮЖЕТ ПРОЙДЕН! ТЫ — ПОВЕЛИТЕЛЬ ОСТРОВА!' : `${ch.title.split('.')[0]} пройдена!`);
      this.message(s.quest >= STORY.length ? 'Легенда острова! Свободное выживание продолжается.' : `Награда: ${ch.rewardText}`, 5);
    }
  }

  private updateShots(dt: number, players: { peerId?: string; x: number; z: number }[]) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt;
      if (s.life <= 0) { this.shots.splice(i, 1); continue; }
      const grav = s.kind === 'arrow' || s.kind === 'bolt' ? 10 : 0;
      const steps = Math.max(1, Math.ceil(Math.hypot(s.vx, s.vy, s.vz) * dt / 0.45));
      let hit = false;
      for (let k = 0; k < steps && !hit; k++) {
        const h = dt / steps;
        s.vy -= grav * h;
        s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h;
        if (!s.fromPlayer) {
          // Enemy magic / dragon fire against players (smaller body radius so you can dodge!).
          for (const p of players) {
            const py = (p.peerId ? this.map.ground(p) : this.y) + 1.05;
            if (Math.hypot(s.x - p.x, s.y - py, s.z - p.z) < 0.85) {
              hit = true;
              if (!p.peerId) this.hurtPlayer(s.damage, s.kind === 'dragon' ? 'Тебя испепелило пламя дракона' : 'Магия гоблина-шамана');
              else this.net?.hurtPeer(p.peerId, s.damage);
              this.bursts.push({ x: s.x, z: s.z, y: s.y, color: s.kind === 'dragon' ? 0xff7b1a : 0xb34cff, count: 12 });
              break;
            }
          }
        } else {
          // Player arrows, fireballs and frost bolts against mobs.
          for (const m of [...this.s.mobs]) {
            if (m.hp <= 0) continue;
            const b = this.mobBody(m);
            const r = b.r + (s.kind === 'arrow' || s.kind === 'bolt' ? 0.18 : 0.45);
            if (Math.hypot(s.x - b.x, s.y - b.y, s.z - b.z) < r) {
              hit = true;
              if (s.kind === 'fire') {
                for (const target of [...this.s.mobs]) {
                  const tb = this.mobBody(target);
                  if (Math.hypot(s.x - tb.x, s.y - tb.y, s.z - tb.z) < 3.6) this.damageMob(target, s.damage);
                }
                this.bursts.push({ x: s.x, z: s.z, y: s.y, color: 0xff8517, count: 26 });
              } else if (s.kind === 'ice') {
                for (const target of [...this.s.mobs]) {
                  const tb = this.mobBody(target);
                  if (Math.hypot(s.x - tb.x, s.y - tb.y, s.z - tb.z) < 2.6 && target.kind !== 'dragon') target.freeze = 4.5;
                }
                this.damageMob(m, s.damage);
                this.bursts.push({ x: s.x, z: s.z, y: s.y, color: 0x82f3ff, count: 18 });
              } else this.damageMob(m, s.damage);
              break;
            }
          }
        }
        if (hit) break;
        // Shots stop on trees (trunks), solid wooden walls and ground.
        const gY = Math.max(0, this.map.ground({ x: s.x, z: s.z }));
        if (s.y <= gY) {
          hit = true;
          if (!s.fromPlayer && s.kind === 'dragon') {
            for (const p of players) {
              const py = (p.peerId ? this.map.ground(p) : this.y) + 1.05;
              if (Math.hypot(s.x - p.x, gY + 0.6 - py, s.z - p.z) < 3.4) {
                if (!p.peerId) this.hurtPlayer(s.damage * 0.8, 'Ожог драконьего огня');
                else this.net?.hurtPeer(p.peerId, s.damage * 0.8);
              }
            }
            this.bursts.push({ x: s.x, z: s.z, y: gY + 0.5, color: 0xff6512, count: 26 });
          }
          if (s.kind === 'fire' && s.fromPlayer) {
            for (const target of [...this.s.mobs]) {
              const tb = this.mobBody(target);
              if (Math.hypot(s.x - tb.x, s.y - tb.y, s.z - tb.z) < 3.2) this.damageMob(target, s.damage);
            }
            this.bursts.push({ x: s.x, z: s.z, y: gY + 0.4, color: 0xff8517, count: 24 });
          }
          break;
        }
        for (const w of this.s.buildings) {
          if ((w.kind === 'wallWood' || w.kind === 'wall') && Math.abs(s.x - w.x) < 0.8 && Math.abs(s.z - w.z) < 0.8 && s.y < this.map.ground(w) + 1.7) { hit = true; break; }
        }
      }
      if (hit) this.shots.splice(i, 1);
    }
  }

  private scares(dt: number) {
    if (!this.allowScares) return;
    this.scareCooldown -= dt;
    if (this.shadow) {
      this.shadow.timer -= dt;
      if (this.shadow.timer <= 0) {
        if (this.shadow.phase === 'appear') {
          this.sounds.push('scream');
          this.bursts.push({ x: this.shadow.x, z: this.shadow.z, y: this.map.ground(this.shadow) + 1.4, color: 0x141222, count: 26 });
          this.shadow.phase = 'gone'; this.shadow.timer = 0.5;
          this.onScare?.();
        } else this.shadow = null;
      }
      return;
    }
    if (!this.night || this.heat || this.dragon) return; // Dragon fight itself is enough of an adrenaline rush!
    if (this.scareCooldown > 0) return;
    const p = this.s.player;
    const angle = p.yaw + (Math.random() - 0.5) * 0.5, dist = 9 + Math.random() * 2.5;
    const x = p.x + Math.sin(angle) * dist, z = p.z - Math.cos(angle) * dist;
    if (Math.hypot(x, z) > SHORE - 2) { this.scareCooldown = 10; return; }
    this.shadow = { x, z, timer: 1.75, phase: 'appear' };
    this.sounds.push('whisper');
    this.scareCooldown = 75 + Math.random() * 55;
  }

  onScare?: () => void;

  update(dt: number, input: Movement) {
    if (this.frozen && !this.coop) return;
    const s = this.s;
    this.dragonClock += dt;
    this.swing = Math.max(0, this.swing - dt * (this.held?.id === 'katana' ? 5 : 3.1));
    this.hurt = Math.max(0, this.hurt - dt * 1.8);
    this.noticeTime -= dt; this.bannerTime -= dt; this.cooldown -= dt * 0.55;
    if (s.hp <= 0 && this.respawnTimer <= 0) this.respawnTimer = 4;
    if (this.respawnTimer > 0) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this.respawnTimer = 0; s.hp = 72; s.food = 65; s.mana = 100; this.hurt = 0;
        s.player.x = SPAWN.x; s.player.z = SPAWN.z; this.y = this.map.ground(s.player);
        this.message('Ты очнулся у точки возрождения');
      }
      return;
    }
    if (s.hp <= 0) return;

    if (!input.using) this.ignoreHold = false;
    if (input.using && !this.ignoreHold) {
      this.use();
      // Holding attack button swings weapons & tools automatically, while food/placeables/horn activate once per press.
      if (this.held && (this.heldInfo?.place || ['food', 'heal', 'mana', 'summon'].includes(this.heldInfo?.group || ''))) this.ignoreHold = true;
    }

    for (const r of s.resources) if (r.hit > 0) r.hit = Math.max(0, r.hit - dt);

    const length = Math.hypot(input.forward, input.right);
    const swimming = this.map.ground(s.player) < 0;
    this.speed = (swimming ? 2.7 : input.sprint ? 6.7 : 4.45) * Math.min(length, 1);
    if (length > 0.05) {
      const sin = Math.sin(s.player.yaw), cos = Math.cos(s.player.yaw);
      const f = dt * this.speed / length;
      this.walk((sin * input.forward + cos * input.right) * f, (-cos * input.forward + sin * input.right) * f);
      if (this.velocity === 0) {
        this.stride += dt * this.speed * 2.45; this.step -= dt * this.speed;
        if (this.step <= 0) { this.step = 1.86; this.sounds.push(swimming ? 'splash' : 'step'); }
      }
    }
    this.velocity -= 18 * dt; this.y += this.velocity * dt;
    const fl = this.floor();
    if (this.y <= fl) { this.y = fl; this.velocity = 0; }

    s.food = Math.max(0, s.food - dt * (0.4 + (this.speed > 5 ? 0.3 : 0)));
    if (!s.food) this.hurtPlayer(dt * 3.2, 'Ты погиб от голода');
    s.mana = Math.min(100, s.mana + dt * 3.2); // Mana slowly restores itself over time.
    this.heat = s.buildings.some(b => (b.kind === 'fire' || b.kind === 'furnace') && distance(s.player, b) < 4.8);
    if (this.heat && s.food > 0) s.hp = Math.min(100, s.hp + dt * 2.8);
    this.scares(dt);

    if (this.net?.isGuest) {
      for (const m of s.mobs) {
        if (m.tx !== undefined && m.tz !== undefined) {
          const dx = m.tx - m.x, dz = m.tz - m.z; m.x += dx * Math.min(1, dt * 12); m.z += dz * Math.min(1, dt * 12); m.stride += Math.hypot(dx, dz) * dt * 6;
        }
        if (m.ta !== undefined) m.alt = (m.alt ?? m.ta) + (m.ta - (m.alt ?? m.ta)) * Math.min(1, dt * 8);
        m.hit = Math.max(0, m.hit - dt);
        if (m.freeze) m.freeze = Math.max(0, m.freeze - dt);
      }
      for (let i = this.shots.length - 1; i >= 0; i--) {
        const sh = this.shots[i];
        sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.z += sh.vz * dt; sh.life -= dt;
        if (sh.life <= 0) this.shots.splice(i, 1);
      }
      for (let i = s.drops.length - 1; i >= 0; i--) s.drops[i].age += dt;
      return;
    }

    this.advanceTime(dt);
    const players = [{ x: s.player.x, z: s.player.z }, ...(this.net?.hostTargets() || [])];
    this.mobsAI(dt, players);
    this.updateShots(dt, players);

    for (const d of s.drops) d.age += dt;
    for (const t of this.net?.hostTargets() || []) {
      if (!t.peerId) continue;
      for (let i = s.drops.length - 1; i >= 0; i--) {
        const d = s.drops[i];
        if (d.age > 0.45 && distance(d, t) < 2.3) { s.drops.splice(i, 1); this.net?.givePeerItem(t.peerId, d.item, d.count, d.dur); }
      }
    }
    for (let i = s.drops.length - 1; i >= 0; i--) {
      const d = s.drops[i];
      if (d.age > 0.45 && distance(d, s.player) < 2.3) {
        const left = addItem(s.slots, d.item, d.count, d.dur);
        if (left < d.count) { this.sounds.push('pickup'); this.message(`${ITEMS[d.item].name} +${d.count - left}`, 1.4); this.s.score += 2; }
        if (!left) s.drops.splice(i, 1); else d.count = left;
      }
    }
    this.storyTimer += dt;
    if (this.storyTimer >= 0.25) { this.storyTimer = 0; this.advanceStory(); }
  }

  packShared() {
    return {
      day: this.s.day, time: this.s.time, score: this.s.score, nextId: this.s.nextId, quest: this.s.quest,
      st: [this.s.statsWood, this.s.statsStone, this.s.statsBuiltFire, this.s.statsBuiltWB, this.s.statsSmelted, this.s.statsGoblins, this.s.statsDragonSummoned, this.s.statsDragon],
      rhp: this.s.resources.map(r => String(clamp(Math.round(r.hp), 0, 9))).join(''),
      b: this.s.buildings.map(b => [b.id!, b.kind, Math.round(b.x * 100) / 100, Math.round(b.z * 100) / 100, Math.round(b.hp), b.yaw]),
      m: this.s.mobs.map(m => [m.id, m.kind, Math.round(m.x * 50) / 50, Math.round(m.z * 50) / 50, Math.round(m.hp), Math.round(m.yaw * 50) / 50, Math.round((m.alt || 0) * 20) / 20]),
      d: this.s.drops.map(d => [d.id, d.item, Math.round(d.x * 50) / 50, Math.round(d.z * 50) / 50, d.count]),
      sht: this.shots.map(sh => [sh.id, sh.kind, Math.round(sh.x * 20) / 20, Math.round(sh.y * 20) / 20, Math.round(sh.z * 20) / 20, sh.vx, sh.vy, sh.vz]),
    };
  }

  applyShared(snap: ReturnType<Survival['packShared']>) {
    const s = this.s;
    s.time = snap.time; s.day = snap.day; s.score = snap.score; s.quest = snap.quest;
    s.nextId = Math.max(s.nextId, snap.nextId);
    if (Array.isArray(snap.st)) {
      [s.statsWood, s.statsStone, s.statsBuiltFire, s.statsBuiltWB, s.statsSmelted, s.statsGoblins, s.statsDragonSummoned, s.statsDragon] = snap.st;
    }
    for (let i = 0; i < s.resources.length; i++) s.resources[i].hp = Number(snap.rhp[i] ?? s.resources[i].maxHp);
    s.buildings = snap.b.map(row => {
      const e = entity(row[1] as Kind, row[2] as number, row[3] as number, 100, row[5] as number, row[0] as number);
      e.maxHp = 100; e.hp = row[4] as number; return e;
    });
    const old = new Map(s.mobs.map(m => [m.id, m]));
    const next: Entity[] = [];
    for (const row of snap.m) {
      const id = row[0] as number, kind = row[1] as Kind, x = row[2] as number, z = row[3] as number, hp = row[4] as number;
      const prev = old.get(id);
      if (prev) {
        if (prev.hp - hp > 0) { prev.hit = 0.22; if (prev.hp - hp >= 8) this.addBlood(prev.x, prev.z, 0.6); }
        prev.tx = x; prev.tz = z; prev.hp = hp; prev.maxHp = Math.max(prev.maxHp, hp); prev.yaw = row[5] as number;
        prev.ta = (row[6] as number) || 0;
        next.push(prev);
      } else {
        const e = entity(kind, x, z, hp, row[5] as number, id);
        e.tx = x; e.tz = z; e.alt = (row[6] as number) || 0; e.ta = e.alt;
        next.push(e);
      }
    }
    s.mobs = next;
    s.drops = snap.d.map(row => ({ id: row[0] as number, item: row[1] as ItemId, x: row[2] as number, z: row[3] as number, count: row[4] as number, age: 5 }));
    this.shots.length = 0;
    for (const r of snap.sht || []) {
      this.shots.push({ id: r[0] as number, kind: r[1] as ShotKind, x: r[2] as number, y: r[3] as number, z: r[4] as number, vx: r[5] as number, vy: r[6] as number, vz: r[7] as number, damage: 0, fromPlayer: false, life: 1 });
    }
    this.revision++;
  }

  static fromShared(seed: number, pack: ReturnType<Survival['packShared']>) {
    const map = new Terrain(seed);
    const g = new Survival(freshWorld(map), seed);
    g.applyShared(pack);
    return g;
  }
}

export { countItem };
export type { ItemId, Slot };
