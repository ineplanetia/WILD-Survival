import type { Kind } from './world';

export type ItemId =
  | 'wood' | 'stone' | 'berries' | 'meat' | 'cooked' | 'bone' | 'hide' | 'blood'
  | 'planks' | 'fiber' | 'rope' | 'coal' | 'ironOre' | 'iron' | 'crystal'
  | 'axe' | 'pickaxe' | 'spear' | 'greatAxe' | 'ironAxe' | 'ironPick'
  | 'sword' | 'katana' | 'bow' | 'arrow' | 'crossbow'
  | 'armor' | 'ironArmor' | 'bandage' | 'potion' | 'manaPotion'
  | 'campfire' | 'spikes' | 'workbench' | 'torch' | 'furnace' | 'wallWood'
  | 'fireStaff' | 'iceStaff' | 'horn';

export type ItemGroup =
  | 'material' | 'food' | 'tool' | 'weapon' | 'place' | 'armor'
  | 'heal' | 'mana' | 'magic' | 'summon';

export type ItemInfo = {
  name: string;
  group: ItemGroup;
  stack: number;
  food?: number;
  heal?: number;
  mana?: number;
  manaCost?: number;
  armorDef?: number;
  place?: Kind;
  woodHit?: number;
  stoneHit?: number;
  damage?: number;
  reach?: number;
  dur?: number;
  ranged?: 'bow' | 'crossbow' | 'fire' | 'ice';
  desc: string;
};

export const ITEMS: Record<ItemId, ItemInfo> = {
  wood: { name: 'Дерево', group: 'material', stack: 60, desc: 'Брёвна сосен и берёз. Для досок, топоров и лагеря.' },
  stone: { name: 'Камень', group: 'material', stack: 60, desc: 'Камень для кирки, костра и острия стрел. Иногда попадается уголь.' },
  fiber: { name: 'Волокно', group: 'material', stack: 60, desc: 'Собирается с ягодных кустов. Из него плетут верёвки и бинты.' },
  berries: { name: 'Ягоды', group: 'food', stack: 40, food: 22, heal: 4, desc: 'Съесть: +22 сытости. Также идут в зелья маны и лечения.' },
  planks: { name: 'Доски', group: 'material', stack: 60, desc: 'Обструганные доски для деревянных стен, лука и верстаков.' },
  rope: { name: 'Верёвка', group: 'material', stack: 40, desc: 'Прочный жгут из волокна. Нужен для лука, арбалета и копий.' },
  coal: { name: 'Уголь', group: 'material', stack: 50, desc: 'Топливо для плавки железа. Добывается из камней или обжигается из дерева.' },
  ironOre: { name: 'Руда', group: 'material', stack: 50, desc: 'Железная руда из рыжих валунов. Переплавляется в железо у огня.' },
  iron: { name: 'Железо', group: 'material', stack: 50, desc: 'Чистый железный слиток для лучшего оружия, брони и мечей.' },
  crystal: { name: 'Кристалл', group: 'material', stack: 50, desc: 'Магический кристалл из фиолетовых жил и гоблинов-шаманов. Источник магии!' },
  meat: { name: 'Сырое мясо', group: 'food', stack: 20, food: 12, desc: 'Трофей зверей. Пожарь на костре, чтобы получить сытную еду.' },
  cooked: { name: 'Жареное мясо', group: 'food', stack: 20, food: 46, heal: 16, desc: 'Лучшая еда охотника: +46 сытости и +16 здоровья.' },
  bone: { name: 'Кость', group: 'material', stack: 50, desc: 'Кости мобов: на наконечники, броню и Рог дракона.' },
  hide: { name: 'Шкура', group: 'material', stack: 40, desc: 'Плотные шкуры зверей для брони и рукояти катаны.' },
  blood: { name: 'Кровь', group: 'material', stack: 40, desc: 'Кровь монстров и зверей. Варится у костра в мощный лечебный тоник.' },
  axe: { name: 'Каменный топор', group: 'tool', stack: 1, woodHit: 4, stoneHit: 2, damage: 18, reach: 3.2, dur: 80, desc: 'Быстро рубит сосны и берёзы.' },
  ironAxe: { name: 'Железный топор', group: 'tool', stack: 1, woodHit: 8, stoneHit: 4, damage: 25, reach: 3.3, dur: 160, desc: 'Тяжёлый стальной топор: валит дерево за один-два удара.' },
  greatAxe: { name: 'Боевой топор', group: 'tool', stack: 1, woodHit: 12, stoneHit: 6, damage: 42, reach: 3.5, dur: 200, desc: 'Мастерский боевой топор. Мощный и по деревьям, и по монстрам.' },
  pickaxe: { name: 'Каменная кирка', group: 'tool', stack: 1, woodHit: 2, stoneHit: 5, damage: 14, reach: 3.2, dur: 80, desc: 'Дробит камень, руду и кристаллы.' },
  ironPick: { name: 'Железная кирка', group: 'tool', stack: 1, woodHit: 3, stoneHit: 10, damage: 24, reach: 3.2, dur: 160, desc: 'Самая быстрая кирка: мгновенно раскалывает породу и кристаллы.' },
  spear: { name: 'Копьё', group: 'weapon', stack: 1, woodHit: 2, stoneHit: 1, damage: 32, reach: 4.4, dur: 85, desc: 'Длинное оружие: бьёт мобов с безопасной дистанции.' },
  sword: { name: 'Железный меч', group: 'weapon', stack: 1, woodHit: 1, stoneHit: 1, damage: 38, reach: 3.3, dur: 150, desc: 'Широкий стальной клинок для ближнего боя.' },
  katana: { name: 'Катана', group: 'weapon', stack: 1, woodHit: 1, stoneHit: 1, damage: 48, reach: 3.6, dur: 175, desc: 'Аниме-клинок! Очень быстрые сверкающие удары с голубым следом.' },
  bow: { name: 'Лук', group: 'weapon', stack: 1, dur: 120, ranged: 'bow', desc: 'Стреляет стрелами по дуге далеко вперёд. Нужны стрелы в рюкзаке!' },
  arrow: { name: 'Стрелы', group: 'material', stack: 80, desc: 'Боеприпасы для лука и арбалета.' },
  crossbow: { name: 'Арбалет', group: 'weapon', stack: 1, dur: 130, ranged: 'crossbow', desc: 'Мощный выстрел без сильного провала вниз. Использует стрелы.' },
  armor: { name: 'Шкуряная броня', group: 'armor', stack: 1, armorDef: 0.3, dur: 120, desc: 'Надеть: защищает от 30% урона.' },
  ironArmor: { name: 'Железная броня', group: 'armor', stack: 1, armorDef: 0.45, dur: 240, desc: 'Надёжный панцирь: защищает от 45% урона!' },
  bandage: { name: 'Бинт', group: 'heal', stack: 20, heal: 34, desc: 'Перевязка из мягкого волокна: +34 здоровья.' },
  potion: { name: 'Тоник крови', group: 'heal', stack: 10, heal: 58, food: 12, desc: 'Густой эликсир: +58 здоровья и +12 сытости.' },
  manaPotion: { name: 'Зелье маны', group: 'mana', stack: 20, mana: 50, food: 8, desc: 'Голубой напиток магов: мгновенно +50 маны!' },
  campfire: { name: 'Костёр', group: 'place', stack: 10, place: 'fire', desc: 'Ставится на землю. Лечит, готовит мясо, плавит руду и отгоняет Тень.' },
  spikes: { name: 'Частокол', group: 'place', stack: 20, place: 'wall', desc: 'Острые колья: ранят мобов и мешают проходу.' },
  workbench: { name: 'Верстак', group: 'place', stack: 5, place: 'workbench', desc: 'Поставь в лагере — рядом с ним работают рецепты Мастерской (железо, магия, броня).' },
  torch: { name: 'Факел', group: 'place', stack: 30, place: 'torch', desc: 'Вечный огонёк на стену или тропинку.' },
  furnace: { name: 'Печь', group: 'place', stack: 5, place: 'furnace', desc: 'Каменная горнильная печь. Возле неё можно выплавлять железо, делать уголь и жарить мясо.' },
  wallWood: { name: 'Деревянная стена', group: 'place', stack: 40, place: 'wallWood', desc: 'Прочный брус 1.5×1.5 м для строительства своего дома! Настоящий блок, останавливает мобов и магию.' },
  fireStaff: { name: 'Огненный посох', group: 'magic', stack: 1, dur: 95, ranged: 'fire', manaCost: 14, desc: 'Аниме-магия! Выпускает огненные шары со взрывом и поджогом (стоимость: 14 маны).' },
  iceStaff: { name: 'Ледяной посох', group: 'magic', stack: 1, dur: 95, ranged: 'ice', manaCost: 12, desc: 'Морозные осколки: наносят урон и замораживают мобов на несколько секунд (стоимость: 12 маны).' },
  horn: { name: 'Рог дракона', group: 'summon', stack: 2, dur: 2, desc: 'Древний рог властелинов неба. Используй в открытом поле, чтобы позвать Дракона!' },
};

export type Slot = { id: ItemId; count: number; dur?: number };
export type Cost = Partial<Record<ItemId, number>>;
export const HOTBAR_START = 27;
export const INV_SIZE = 36;

export function newSlots(): (Slot | null)[] { return Array.from({ length: INV_SIZE }, () => null); }
export function maxDur(id: ItemId) { return ITEMS[id].dur || 0; }

export function makeSlot(id: ItemId, count = 1, dur?: number): Slot {
  const m = maxDur(id);
  return dur !== undefined || m ? { id, count, dur: dur ?? m } : { id, count };
}

export function countItem(slots: (Slot | null)[], id: ItemId): number {
  let n = 0;
  for (const s of slots) if (s?.id === id) n += s.count;
  return n;
}

export function addItem(slots: (Slot | null)[], id: ItemId, count = 1, dur?: number, preferHotbar = false): number {
  const max = ITEMS[id].stack;
  let left = Math.max(0, Math.floor(count));
  const order = preferHotbar
    ? [...range(HOTBAR_START, 36), ...range(0, HOTBAR_START)]
    : [...range(0, HOTBAR_START), ...range(HOTBAR_START, 36)];
  const withDur = dur !== undefined || !!maxDur(id);
  if (max > 1 && !withDur) {
    for (const i of order) {
      const s = slots[i];
      if (s && s.id === id && s.count < max) {
        const move = Math.min(max - s.count, left);
        s.count += move; left -= move;
        if (!left) return 0;
      }
    }
  }
  for (const i of order) {
    if (!slots[i]) {
      const take = Math.min(max, left);
      slots[i] = makeSlot(id, take, withDur ? (dur ?? maxDur(id)) : undefined);
      left -= take;
      if (!left) return 0;
    }
  }
  return left;
}

export function payCost(slots: (Slot | null)[], cost: Cost): boolean {
  if (!canPay(slots, cost)) return false;
  for (const key of Object.keys(cost) as ItemId[]) {
    let left = cost[key] || 0;
    for (let i = 0; i < slots.length && left; i++) {
      const s = slots[i];
      if (s?.id === key) {
        const use = Math.min(s.count, left);
        s.count -= use; left -= use;
        if (s.count <= 0) slots[i] = null;
      }
    }
  }
  return true;
}

export function canPay(slots: (Slot | null)[], cost: Cost): boolean {
  return (Object.keys(cost) as ItemId[]).every(k => countItem(slots, k) >= (cost[k] || 0));
}

export function swapSlots(slots: (Slot | null)[], a: number, b: number) {
  if (a === b || a < 0 || b < 0 || a >= INV_SIZE || b >= INV_SIZE) return;
  const first = slots[a], second = slots[b];
  if (first && second && first.id === second.id && ITEMS[first.id].stack > 1 && first.dur === undefined && second.dur === undefined) {
    const move = Math.min(ITEMS[first.id].stack - second.count, first.count);
    second.count += move; first.count -= move;
    if (!first.count) slots[a] = null;
    return;
  }
  slots[a] = second; slots[b] = first;
}

function range(a: number, b: number) { return Array.from({ length: b - a }, (_, i) => a + i); }

export type RecipeCat = 'material' | 'tools' | 'weapons' | 'build' | 'magic';
export type Recipe = {
  id: string;
  out: ItemId;
  count: number;
  cost: Cost;
  need: 'none' | 'workbench' | 'fire';
  tab: 'workbench' | 'fire';
  cat: RecipeCat;
  label?: string;
  special?: 'dog' | 'rest';
};

export const RECIPES: Recipe[] = [
  // --- Полевой верстак (работает прямо из рюкзака, без поставленного верстака) ---
  { id: 'planks', out: 'planks', count: 4, cost: { wood: 1 }, need: 'none', tab: 'workbench', cat: 'material' },
  { id: 'rope', out: 'rope', count: 2, cost: { fiber: 4 }, need: 'none', tab: 'workbench', cat: 'material' },
  { id: 'bandage', out: 'bandage', count: 2, cost: { fiber: 3, berries: 2 }, need: 'none', tab: 'workbench', cat: 'material', label: 'Бинты из волокна' },
  { id: 'axe', out: 'axe', count: 1, cost: { wood: 3, stone: 2 }, need: 'none', tab: 'workbench', cat: 'tools' },
  { id: 'pickaxe', out: 'pickaxe', count: 1, cost: { wood: 3, stone: 4 }, need: 'none', tab: 'workbench', cat: 'tools' },
  { id: 'spear', out: 'spear', count: 1, cost: { wood: 4, stone: 2 }, need: 'none', tab: 'workbench', cat: 'weapons' },
  { id: 'bow', out: 'bow', count: 1, cost: { planks: 2, rope: 3 }, need: 'none', tab: 'workbench', cat: 'weapons', label: 'Охотничий лук' },
  { id: 'arrow', out: 'arrow', count: 8, cost: { wood: 2, stone: 1 }, need: 'none', tab: 'workbench', cat: 'weapons', label: 'Стрелы ×8' },
  { id: 'campfire', out: 'campfire', count: 1, cost: { wood: 4, stone: 2 }, need: 'none', tab: 'workbench', cat: 'build' },
  { id: 'spikes', out: 'spikes', count: 1, cost: { wood: 3 }, need: 'none', tab: 'workbench', cat: 'build' },
  { id: 'wallWood', out: 'wallWood', count: 2, cost: { planks: 3 }, need: 'none', tab: 'workbench', cat: 'build', label: 'Стены для дома ×2' },
  { id: 'torch', out: 'torch', count: 3, cost: { wood: 2 }, need: 'none', tab: 'workbench', cat: 'build', label: 'Факелы ×3' },
  { id: 'workbench', out: 'workbench', count: 1, cost: { wood: 6, stone: 3 }, need: 'none', tab: 'workbench', cat: 'build' },
  { id: 'furnace', out: 'furnace', count: 1, cost: { stone: 10, coal: 2 }, need: 'none', tab: 'workbench', cat: 'build' },

  // --- Мастерская у настоящего поставленного Верстака ---
  { id: 'ironAxe', out: 'ironAxe', count: 1, cost: { wood: 4, iron: 3 }, need: 'workbench', tab: 'workbench', cat: 'tools' },
  { id: 'ironPick', out: 'ironPick', count: 1, cost: { wood: 4, iron: 3 }, need: 'workbench', tab: 'workbench', cat: 'tools' },
  { id: 'greatAxe', out: 'greatAxe', count: 1, cost: { iron: 7, bone: 5 }, need: 'workbench', tab: 'workbench', cat: 'tools' },
  { id: 'sword', out: 'sword', count: 1, cost: { iron: 3, wood: 2 }, need: 'workbench', tab: 'workbench', cat: 'weapons' },
  { id: 'katana', out: 'katana', count: 1, cost: { iron: 5, wood: 2, hide: 1 }, need: 'workbench', tab: 'workbench', cat: 'weapons' },
  { id: 'crossbow', out: 'crossbow', count: 1, cost: { iron: 4, planks: 4, rope: 2 }, need: 'workbench', tab: 'workbench', cat: 'weapons' },
  { id: 'armor', out: 'armor', count: 1, cost: { hide: 4, bone: 2 }, need: 'workbench', tab: 'workbench', cat: 'weapons', label: 'Шкуряная броня' },
  { id: 'ironArmor', out: 'ironArmor', count: 1, cost: { iron: 6, hide: 3 }, need: 'workbench', tab: 'workbench', cat: 'weapons' },
  { id: 'fireStaff', out: 'fireStaff', count: 1, cost: { wood: 4, crystal: 4, coal: 2 }, need: 'workbench', tab: 'workbench', cat: 'magic' },
  { id: 'iceStaff', out: 'iceStaff', count: 1, cost: { wood: 4, crystal: 5 }, need: 'workbench', tab: 'workbench', cat: 'magic' },
  { id: 'horn', out: 'horn', count: 1, cost: { bone: 5, crystal: 4 }, need: 'workbench', tab: 'workbench', cat: 'magic' },

  // --- Костёр и Печь ---
  { id: 'cook', out: 'cooked', count: 1, cost: { meat: 1 }, need: 'fire', tab: 'fire', cat: 'material', label: 'Пожарить мясо' },
  { id: 'charcoal', out: 'coal', count: 2, cost: { wood: 2 }, need: 'fire', tab: 'fire', cat: 'material', label: 'Обжечь уголь из дерева' },
  { id: 'smeltIron', out: 'iron', count: 1, cost: { ironOre: 2, coal: 1 }, need: 'fire', tab: 'fire', cat: 'material', label: 'Выплавить железный слиток' },
  { id: 'potion', out: 'potion', count: 1, cost: { blood: 2, berries: 3 }, need: 'fire', tab: 'fire', cat: 'magic', label: 'Сварить тоник крови' },
  { id: 'manaPotion', out: 'manaPotion', count: 1, cost: { crystal: 1, berries: 3 }, need: 'fire', tab: 'fire', cat: 'magic', label: 'Сварить зелье маны' },
  { id: 'dog', out: 'meat', count: 1, cost: { meat: 3 }, need: 'none', tab: 'fire', cat: 'material', special: 'dog', label: 'Приручить лесного пса' },
  { id: 'rest', out: 'cooked', count: 1, cost: {}, need: 'fire', tab: 'fire', cat: 'material', special: 'rest', label: 'Отдыхать до ночи' },
];
