import { useEffect, useRef, useState } from 'react';
import { ITEMS, RECIPES, countItem, maxDur, swapSlots, type ItemId, type Recipe, type RecipeCat } from '../game/items';
import { chapterInfo, STORY } from '../game/story';
import type { Survival } from '../game/Survival';
import { EXTENT, CELL, isHostileKind } from '../game/world';
import { Button, Dialog } from './Menus';
import { Icon } from './Icons';
import type { RemoteVisual } from '../game/WorldView';

type Tab = 'inv' | 'workbench' | 'fire' | 'story' | 'map';
type Filter = 'all' | 'field' | RecipeCat;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'field', label: 'С руками' },
  { id: 'material', label: 'Материалы' },
  { id: 'tools', label: 'Инструменты' },
  { id: 'weapons', label: 'Оружие и броня' },
  { id: 'build', label: 'Стройка' },
  { id: 'magic', label: 'Магия' },
];

export function Bag({ game, friends, close }: { game: Survival; friends: RemoteVisual[]; close: () => void }) {
  const [tab, setTab] = useState<Tab>('inv');
  const [filter, setFilter] = useState<Filter>('all');
  const [sel, setSel] = useState(-1);
  const [, force] = useState(0);
  const refresh = () => force(n => n + 1);

  const dropOn = (from: number, to: number) => {
    swapSlots(game.s.slots, from, to);
    setSel(to);
    refresh();
  };

  const toHand = (i: number) => {
    const s = game.s.slots[i];
    if (!s) return;
    if (ITEMS[s.id].group === 'armor') { game.useSlot(i); refresh(); return; }
    const free = game.s.slots.findIndex((v, idx) => idx >= 27 && !v);
    const target = free >= 27 ? free : 27;
    swapSlots(game.s.slots, i, target);
    game.equipInSlot(target - 27);
    close();
  };

  const unequipArmor = () => {
    const a = game.s.armorItem;
    if (!a) return;
    const free = game.s.slots.findIndex(v => !v);
    if (free < 0) { game.message('Рюкзак полон: освободи ячейку'); refresh(); return; }
    game.s.slots[free] = a;
    game.s.armorItem = null;
    refresh();
  };

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code.startsWith('Digit')) {
        const n = Number(e.code.slice(5));
        if (n >= 1 && n <= 9 && sel >= 0 && sel < 27 && game.s.slots[sel]) dropOn(sel, 27 + n - 1);
      }
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });

  const selected = sel >= 0 ? game.s.slots[sel] || null : null;
  const matIds: ItemId[] = ['wood', 'stone', 'iron', 'crystal', 'berries', 'meat', 'bone', 'hide'];
  const slotBtn = (i: number, label: string, keyLabel?: string) => {
    const s = game.s.slots[i];
    return <button key={i} type="button" draggable={!!s}
      className={`inv-cell ${sel === i ? 'selected' : ''} ${i >= 27 && game.selected === i - 27 ? 'equipped' : ''} ${!s ? 'empty' : ''}`}
      aria-label={label} onClick={() => setSel(i)}
      onDoubleClick={() => { if (s) toHand(i); }}
      onDragStart={e => { e.dataTransfer.setData('slot', String(i)); e.dataTransfer.effectAllowed = 'move'; }}
      onDragOver={e => e.preventDefault()}
      onDrop={e => { e.preventDefault(); dropOn(Number(e.dataTransfer.getData('slot')), i); }}>
      {keyLabel && <kbd>{keyLabel}</kbd>}
      {s && <><Icon name={s.id}/>{s.count > 1 && <b className="cnt">{s.count}</b>}
        {s.dur !== undefined && <i className="dur-bar"><span style={{ width: `${s.dur / maxDur(s.id) * 100}%` }}/></i>}</>}
    </button>;
  };

  return <Dialog title="Рюкзак, крафт и магия" close={close} wide>
    <div className="bag-view">
      <div className="bag-tabs five" role="tablist">
        <button role="tab" aria-selected={tab === 'inv'} className={tab === 'inv' ? 'active' : ''} onClick={() => setTab('inv')}><Icon name="bag"/><span>Инвентарь</span></button>
        <button role="tab" aria-selected={tab === 'workbench'} className={tab === 'workbench' ? 'active' : ''} onClick={() => setTab('workbench')}><Icon name="workbench"/><span>Верстак</span></button>
        <button role="tab" aria-selected={tab === 'fire'} className={tab === 'fire' ? 'active' : ''} onClick={() => setTab('fire')}><Icon name="fire"/><span>Костёр</span></button>
        <button role="tab" aria-selected={tab === 'story'} className={tab === 'story' ? 'active' : ''} onClick={() => setTab('story')}><Icon name="dragon"/><span>Сюжет</span></button>
        <button role="tab" aria-selected={tab === 'map'} className={tab === 'map' ? 'active' : ''} onClick={() => setTab('map')}><Icon name="map"/><span>Карта</span></button>
      </div>

      <div className="mat-strip">
        {matIds.map(id => <span key={id} title={ITEMS[id].name}><Icon name={id}/>{countItem(game.s.slots, id)}</span>)}
        <span className="mana-mat" title="Мана (голубая полоска слева в игре)"><Icon name="mana"/>{Math.floor(game.s.mana)}</span>
      </div>

      {tab === 'inv' && <>
        <div className="bag-equip">
          <div className="armor-box">
            <div className="armor-slot">
              {game.s.armorItem ? <>
                <Icon name={game.s.armorItem.id}/>
                <i className="dur-bar"><span style={{ width: `${(game.s.armorItem.dur || 0) / maxDur(game.s.armorItem.id) * 100}%` }}/></i>
              </> : <small>Броня</small>}
            </div>
            {game.s.armorItem && <Button className="mini-btn" onClick={unequipArmor}>Снять</Button>}
          </div>
          <div className="stats-strip">
            <span>Здоровье <b>{Math.round(game.s.hp)}</b></span>
            <span>Сытость <b>{Math.round(game.s.food)}</b></span>
            <span>Мана <b>{Math.floor(game.s.mana)}</b></span>
            <span>Защита <b>{game.defenseText}</b></span>
            <span>Убито <b>{game.s.kills}</b></span>
          </div>
        </div>

        <div className="slots-grid" aria-label="Ячейки инвентаря">
          {Array.from({ length: 27 }, (_, i) => slotBtn(i, `Ячейка рюкзака ${i + 1}${game.s.slots[i] ? ': ' + ITEMS[game.s.slots[i]!.id].name : ' пустая'}`))}
        </div>
        <div className="belt-caption">Пояс (видно в игре). В руке сейчас: <b>{game.held ? ITEMS[game.held.id].name : 'пустые руки'}</b></div>
        <div className="slots-grid belt" aria-label="Пояс быстрого доступа">
          {Array.from({ length: 9 }, (_, i) => slotBtn(27 + i, `Слот пояса ${i + 1}${game.s.slots[27 + i] ? ': ' + ITEMS[game.s.slots[27 + i]!.id].name : ' пустой'}`, String(i + 1)))}
        </div>

        <div className="item-detail" aria-live="polite">
          {selected ? <>
            <div className="item-info">
              <strong><Icon name={selected.id}/>{ITEMS[selected.id].name}{selected.count > 1 ? ` ×${selected.count}` : ''}</strong>
              <p>{ITEMS[selected.id].desc}{selected.dur !== undefined ? ` Прочность: ${selected.dur}/${maxDur(selected.id)}.` : ''}</p>
            </div>
            <div className="item-actions">
              {['food', 'heal', 'mana', 'armor'].includes(ITEMS[selected.id].group) &&
                <Button gold onClick={() => { game.useSlot(sel); refresh(); }}>{ITEMS[selected.id].group === 'armor' ? 'Надеть' : ITEMS[selected.id].group === 'food' ? 'Съесть' : ITEMS[selected.id].group === 'mana' ? 'Выпить ману' : 'Использовать'}</Button>}
              {sel < 27 && ITEMS[selected.id].group !== 'armor' && <Button gold onClick={() => toHand(sel)}>В руку</Button>}
              {sel >= 27 && game.selected !== sel - 27 && <Button gold onClick={() => { game.equipInSlot(sel - 27); close(); }}>Взять в руку</Button>}
              {sel >= 27 && game.selected === sel - 27 && <Button onClick={() => { game.selected = -1; refresh(); }}>Пустые руки</Button>}
              <Button onClick={() => { game.dropFromSlot(sel); refresh(); }}>Выбросить 1</Button>
              {selected.count > 1 && <Button onClick={() => { game.dropFromSlot(sel, true); refresh(); }}>Всё</Button>}
            </div>
          </> : <p className="empty-hint">{sel < 0 ? 'Выбери ячейку в рюкзаке или слот на поясе, чтобы увидеть описание и действия. Зелёная рамка — предмет сейчас в твоих руках.' : sel >= 27 ? 'Слот пояса пустой — твоя рука свободна. Положи сюда предмет из рюкзака кнопкой «В руку» или возьми в него инструмент на Верстаке.' : 'Пустая ячейка рюкзака. Ресурсы и трофеи складываются сюда автоматически.'}</p>}
        </div>
      </>}

      {tab === 'workbench' && <>
        <div className={`station-banner ${game.nearWorkbench ? 'good' : ''}`}>
          <div><Icon name="workbench"/><span>{game.nearWorkbench ? 'Ты у своего Верстака: открыты ВСЕ рецепты Мастерской — железо, катаны, магия и броня!' : 'Рецепты с меткой «у верстака» работают стоя рядом с поставленным в мире Верстаком. Скрафть его во «Стройке» и поставь в лагере!'}</span></div>
          {!game.nearWorkbench && countItem(game.s.slots, 'workbench') > 0 && <Button onClick={() => {
            const i = game.s.slots.findIndex(s => s?.id === 'workbench');
            game.useSlot(i); close();
          }}>Поставить</Button>}
        </div>
        <div className="filter-row" role="group" aria-label="Категории рецептов">
          {FILTERS.map(f => <button key={f.id} type="button" aria-pressed={filter === f.id} className={filter === f.id ? 'on' : ''} onClick={() => setFilter(f.id)}>{f.label}</button>)}
        </div>
        <div className="recipes-grid">
          {RECIPES.filter(r => r.tab === 'workbench').filter(r =>
            filter === 'all' || (filter === 'field' ? r.need === 'none' : filter === 'material' ? r.cat === 'material' && r.need === 'workbench' : r.cat === filter)
          ).map(r => <RecipeCard key={r.id} game={game} r={r} refresh={refresh}/>)}
        </div>
      </>}

      {tab === 'fire' && <>
        <div className={`station-banner ${game.heat ? 'good' : ''}`}>
          <div><Icon name="fire"/><span>{game.heat ? 'Ты у огня: жарь мясо, обжигай уголь, плавь железную руду и вари зелья маны и здоровья!' : 'Встань рядом с горящим Костром или Печью (до 4,8 м), чтобы готовить, варить магию и плавить железо.'}</span></div>
        </div>
        <div className="recipes-grid">
          {RECIPES.filter(r => r.tab === 'fire').map(r => <RecipeCard key={r.id} game={game} r={r} refresh={refresh}/>)}
        </div>
      </>}

      {tab === 'story' && <div className="story-view">
        {game.s.quest >= STORY.length ? <div className="story-done"><Icon name="dragon"/><strong>ЛЕГЕНДА ОСТРОВА!</strong><p>Ты прошёл все главы сюжета и сразил Дракона. Остров принадлежит тебе — строй, колдуй и выживай сколько хочешь!</p></div>
          : <div className="story-current">
            <small>Текущая глава {game.s.quest + 1} из {STORY.length}</small>
            <strong>{STORY[game.s.quest].title}</strong>
            <p>{STORY[game.s.quest].lore}</p>
            <div className="quest-goal"><Icon name="quest"/><span>{STORY[game.s.quest].goal}</span></div>
            <div className="q-progress"><span style={{ width: `${Math.min(100, chapterInfo(game.s.quest, game).now / chapterInfo(game.s.quest, game).max * 100)}%` }}/></div>
            <small className="quest-reward">Награда за главу: {STORY[game.s.quest].rewardText}</small>
          </div>}
        <div className="story-list">
          {STORY.map((ch, i) => <div key={ch.title} className={`story-row ${i < game.s.quest ? 'passed' : i === game.s.quest ? 'now' : 'later'}`}>
            <Icon name={i < game.s.quest ? 'check' : i === game.s.quest ? 'quest' : 'moon'}/><span>{ch.title}</span>
          </div>)}
        </div>
      </div>}

      {tab === 'map' && <IslandMap game={game} friends={friends}/>}
    </div>
  </Dialog>;
}

function RecipeCard({ game, r, refresh }: { game: Survival; r: Recipe; refresh: () => void }) {
  const ok = game.canCraft(r);
  const why = r.special === 'dog' ? (game.s.dog ? 'Пёс уже ходит рядом с тобой' : 'Нужно 3 сырое мясо')
    : r.special === 'rest' ? (!game.heat ? 'Отдыхать можно у костра или печи' : 'Днём, если сытость выше 10')
    : r.need === 'workbench' && !game.nearWorkbench ? 'Нужен Верстак рядом в мире'
    : r.need === 'fire' && !game.heat ? 'Нужен Костёр или Печь рядом' : '';
  return <div className={`recipe-card ${ok ? '' : 'locked'}`}>
    <div className="recipe-head"><Icon name={r.out}/><strong>{r.label || ITEMS[r.out].name}{r.count > 1 && !r.special ? ` ×${r.count}` : ''}</strong>
      {r.need === 'workbench' && <span className="wtag">у верстака</span>}
    </div>
    {!r.special && <p className="recipe-desc">{ITEMS[r.out].desc}</p>}
    <div className="cost-row">
      {(Object.entries(r.cost) as [ItemId, number][]).filter(([, n]) => n > 0).map(([id, n]) => {
        const have = countItem(game.s.slots, id);
        return <span key={id} className={have < n ? 'lack' : ''}><Icon name={id}/>{have}/{n}</span>;
      })}
      {r.special === 'rest' && <span><Icon name="food"/>8</span>}
    </div>
    {!ok && why && <small className="why">{why}</small>}
    <div className="recipe-btns">
      <Button gold={ok} disabled={!ok} onClick={() => { game.craft(r.id); refresh(); }}>
        {r.special === 'dog' ? (game.s.dog ? 'Рядом' : 'Приручить') : r.special === 'rest' ? 'Отдыхать' : 'Скрафтить'}
      </Button>
      {r.id === 'cook' && countItem(game.s.slots, 'meat') > 1 && <Button disabled={!ok} onClick={() => {
        const amount = countItem(game.s.slots, 'meat');
        for (let i = 0; i < amount; i++) if (!game.craft('cook')) break;
        refresh();
      }}>Всё ({countItem(game.s.slots, 'meat')})</Button>}
      {r.id === 'smeltIron' && countItem(game.s.slots, 'ironOre') >= 4 && countItem(game.s.slots, 'coal') >= 2 && <Button disabled={!ok} onClick={() => {
        const times = Math.min(countItem(game.s.slots, 'ironOre') / 2, countItem(game.s.slots, 'coal'));
        for (let i = 0; i < Math.floor(times); i++) if (!game.craft('smeltIron')) break;
        refresh();
      }}>Плавить пачку</Button>}
    </div>
  </div>;
}

function IslandMap({ game, friends }: { game: Survival; friends: RemoteVisual[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    const S = c.width, size = EXTENT * 2 + 1, cellPx = S / size, scale = S / 86;
    for (let i = -EXTENT; i <= EXTENT; i++) {
      for (let j = -EXTENT; j <= EXTENT; j++) {
        const h = game.map.height(i * CELL, j * CELL);
        ctx.fillStyle = h < 0 ? (h < -0.5 ? '#247fa5' : '#39a2b8') : h < 1 ? '#e8d193' : h > 3 ? '#5b9643' : '#73b051';
        ctx.fillRect((i + EXTENT) * cellPx, (j + EXTENT) * cellPx, cellPx + 0.4, cellPx + 0.4);
      }
    }
    // Draw goblin camp circles so hunting quests are clear.
    for (const camp of game.map.camps) {
      ctx.strokeStyle = 'rgba(183, 56, 255, 0.65)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(S / 2 + camp.x * scale, S / 2 + camp.z * scale, 9, 0, Math.PI * 2); ctx.stroke();
    }
    for (const r of game.s.resources) {
      if (r.hp <= 0) continue;
      ctx.fillStyle = r.kind === 'ironRock' ? '#d66a30' : r.kind === 'crystal' ? '#ba5dff' : r.kind === 'rock' ? '#6c737c' : r.kind === 'bush' ? '#c92c36' : '#234f30';
      const sz = r.kind === 'crystal' || r.kind === 'ironRock' ? 4 : 2.5;
      ctx.fillRect(S / 2 + r.x * scale - sz / 2, S / 2 + r.z * scale - sz / 2, sz, sz);
    }
    for (const b of game.s.buildings) {
      ctx.fillStyle = b.kind === 'fire' ? '#ff6b18' : b.kind === 'workbench' ? '#ffe59e' : b.kind === 'furnace' ? '#ffd0a0' : '#e7d9b0';
      ctx.fillRect(S / 2 + b.x * scale - 4, S / 2 + b.z * scale - 4, 7, 7);
    }
    for (const m of game.s.mobs) {
      if (m.kind === 'dragon') {
        ctx.fillStyle = '#ff1b1b';
        ctx.beginPath(); ctx.arc(S / 2 + m.x * scale, S / 2 + m.z * scale, 7, 0, Math.PI * 2); ctx.fill();
        continue;
      }
      if (isHostileKind(m.kind)) {
        ctx.fillStyle = m.kind === 'shaman' ? '#c14dff' : m.kind === 'goblin' ? '#7ed957' : '#ff4252';
        ctx.fillRect(S / 2 + m.x * scale - 2, S / 2 + m.z * scale - 2, 4, 4);
      }
    }
    for (const f of friends) {
      ctx.fillStyle = '#4dc4ff';
      ctx.beginPath(); ctx.arc(S / 2 + f.x * scale, S / 2 + f.z * scale, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    const px = S / 2 + game.s.player.x * scale, py = S / 2 + game.s.player.z * scale;
    ctx.save(); ctx.translate(px, py); ctx.rotate(game.s.player.yaw);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#0b1524'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6.5, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6.5, 7); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#ffd469'; ctx.lineWidth = 5; ctx.strokeRect(2.5, 2.5, S - 5, S - 5);
  }, [game, friends]);
  return <div className="map-box">
    <canvas ref={ref} width={360} height={360} aria-label="Карта острова"/>
    <div className="map-legend">
      <span><i style={{ background: '#ba5dff' }}/>Кристаллы</span>
      <span><i style={{ background: '#d66a30' }}/>Железная руда</span>
      <span><i style={{ background: '#7ed957' }}/>Гоблины</span>
      <span><i style={{ background: '#c14dff' }}/>Шаманы</span>
      <span><i style={{ background: '#ff1b1b' }}/>Дракон</span>
      <span><i style={{ background: '#4dc4ff' }}/>Друзья</span>
    </div>
  </div>;
}
