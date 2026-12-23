import type { Survival } from './Survival';
import type { ItemId } from './items';

export type Chapter = {
  title: string;
  lore: string;
  goal: string;
  target: number;
  rewardText: string;
  rewards: [ItemId, number][];
};

export const STORY: Chapter[] = [
  {
    title: 'Глава 1. Разбитый корабль',
    lore: 'Шторм выбросил тебя на неизвестный остров. Вещей нет, руки пусты, но пальмы, сосны и валуны здесь растут прямо у берега. Собери первое дерево и камень.',
    goal: 'Собрать 5 дерева и 3 камня (руками бей сосну и каменный валун)',
    target: 8,
    rewardText: 'Жареное мясо ×3, Бинты ×2',
    rewards: [['cooked', 3], ['bandage', 2]],
  },
  {
    title: 'Глава 2. Пламя против ночи',
    lore: 'Смеркается. В кустах блестят глаза волков, а гоблины уже разведывают тропы. Тебе нужен огонь, который греет и держит монстров на расстоянии.',
    goal: 'Скрафтить и поставить на землю Костёр (Верстак в рюкзаке, 4 дерева и 2 камня)',
    target: 1,
    rewardText: 'Стрелы ×12 для охотничьего лука или просто в запас',
    rewards: [['arrow', 12]],
  },
  {
    title: 'Глава 3. Лагерь мастера',
    lore: 'Пора перестать жить с голыми руками. Поставь настоящий Верстак в своём лагере — это откроет рецепты железа, брони и магии.',
    goal: 'Поставить Верстак в мире (сделай его во вкладке «Верстак» → «В руку» и ударом поставь)',
    target: 1,
    rewardText: 'Доски ×12',
    rewards: [['planks', 12]],
  },
  {
    title: 'Глава 4. Железный век',
    lore: 'Острые рыжие валуны (Железная порода) — это руда! Копай её киркой или руками, сделай уголь из дерева у костра и плавь слитки.',
    goal: 'Выплавить 3 железных слитка (вкладка «Костёр», нужно 2 руды + 1 уголь на каждый)',
    target: 3,
    rewardText: 'Железные слитки ×4 — хватит на меч или мощный инструмент',
    rewards: [['iron', 4]],
  },
  {
    title: 'Глава 5. Кровь гоблинов',
    lore: 'Гоблинские дозоры рыщут по лесу, а шаманы заполучили магические кристаллы, будящие горного владыку. Разгони их и собери кристаллы для магии!',
    goal: 'Победить 6 гоблинов или гоблинов-шаманов (фиолетовые точки и лагеря на «Карте»)',
    target: 6,
    rewardText: 'Магические кристаллы ×6 и Зелья маны ×2',
    rewards: [['crystal', 6], ['manaPotion', 2]],
  },
  {
    title: 'Глава 6. Вызов дракона',
    lore: 'Печать древней горы треснула. Дракон проснулся. Можешь вызвать его сам с помощью Рога дракона (Верстак → Магия), а если промедлишь — он сам прилетит с наступлением ночи!',
    goal: 'Дракон прилетит на остров (сам по сюжету ночью или позови его Рогом дракона)',
    target: 1,
    rewardText: 'Запасы перед битвой: Бинты ×4 и Зелья маны ×3',
    rewards: [['bandage', 4], ['manaPotion', 3]],
  },
  {
    title: 'Глава 7. Властелин неба',
    lore: 'Крылья затмили солнце — Дракон-разрушитель над островом! Стреляй из лука, жги огненным посохом на высоте, льди его ледяным посохом, а когда спускается — бей катаной или копьём!',
    goal: 'Победить Дракона-разрушителя!',
    target: 1,
    rewardText: 'Титул «Повелитель острова» и +3000 очков!',
    rewards: [],
  },
];

export function chapterInfo(index: number, game: Survival): { now: number; max: number; done: boolean } {
  const s = game.s;
  const i = Math.max(0, Math.min(6, index));
  const ch = STORY[i];
  let now = 0;
  switch (i) {
    case 0: now = Math.min(5, s.statsWood) + Math.min(3, s.statsStone); break;
    case 1: now = Math.min(1, s.statsBuiltFire); break;
    case 2: now = Math.min(1, s.statsBuiltWB); break;
    case 3: now = Math.min(3, s.statsSmelted); break;
    case 4: now = Math.min(6, s.statsGoblins); break;
    case 5: now = s.mobs.some(m => m.kind === 'dragon') || s.statsDragonSummoned > 0 ? 1 : 0; break;
    case 6: now = s.statsDragon >= 1 ? 1 : 0; break;
  }
  const done = now >= ch.target;
  return { now, max: ch.target, done };
}
