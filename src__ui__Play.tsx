import { Profile } from './Profile';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { Controls } from '../game/controls';
import { audio, type Settings } from '../game/audio';
import { ITEMS, maxDur } from '../game/items';
import type { Survival } from '../game/Survival';
import { WorldView, type RemoteVisual } from '../game/WorldView';
import type { MultiplayerSession } from '../net/session';
import { distance, isHostileKind, isMobKind, names } from '../game/world';
import { Icon } from './Icons';
import { Button } from './Menus';
import './play.css';

type Props = {
  game: Survival;
  settings: Settings;
  session?: MultiplayerSession | null;
  paused: boolean;
  pause: () => void;
  bag: () => void;
  network: () => void;
  gameOver: () => void;
  failed: () => void;
  onScare: () => void;
};

function TouchControls({ input, attackIcon }: { input: RefObject<Controls | null>; attackIcon: string }) {
  const thumb = useRef<HTMLSpanElement>(null);
  const touch = useRef<{ id: number; x: number; y: number } | null>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const control = input.current;
    if (!control || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - rect.x - rect.width / 2, dy = e.clientY - rect.y - rect.height / 2;
    const length = Math.hypot(dx, dy), max = rect.width * 0.37;
    const x = dx / Math.max(length, max), y = dy / Math.max(length, max);
    control.stick = { x, y, run: length > max * 1.12 };
    thumb.current!.style.transform = `translate(${x * max}px, ${y * max}px)`;
  };
  useEffect(() => () => {
    if (!input.current) return;
    input.current.stick = { x: 0, y: 0, run: false };
    input.current.touchAttack = false;
  }, [input]);
  return <>
    <div className="stick" aria-label="Джойстик" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
      onPointerMove={move} onLostPointerCapture={() => {
        if (input.current) input.current.stick = { x: 0, y: 0, run: false };
        if (thumb.current) thumb.current.style.transform = '';
      }}><span ref={thumb}/></div>
    <button className="attack-touch" aria-label="Удар или действие" onPointerDown={e => {
      if (touch.current || !input.current) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      input.current.touchAttack = true;
      input.current.attack();
    }} onPointerMove={e => {
      const old = touch.current;
      if (!old || old.id !== e.pointerId) return;
      input.current?.pan(e.clientX - old.x, e.clientY - old.y, true);
      old.x = e.clientX; old.y = e.clientY;
    }} onLostPointerCapture={e => {
      if (touch.current?.id !== e.pointerId) return;
      if (input.current) input.current.touchAttack = false;
      touch.current = null;
    }}><Icon name={attackIcon}/></button>
    <button className="jump-touch" aria-label="Прыжок" onPointerDown={() => input.current?.jump()}><Icon name="jump"/></button>
  </>;
}

function Vitals({ name, value }: {name: 'heart' | 'food' | 'mana'; value: number}) {
  return <div className={`vital ${name} ${value < 20 ? 'critical' : ''}`}>
    <Icon name={name}/><div className="meter"><span style={{ width: `${value}%` }}/></div><b>{Math.ceil(value)}</b>
  </div>;
}

function Prompt({ game, touch }: {game: Survival; touch: boolean}) {
  const place = game.placement;
  const obj = place ? null : game.target();
  if (!place && !obj) {
    const info = game.heldInfo;
    if (info?.ranged === 'bow' || info?.ranged === 'crossbow') {
      const count = game.s.slots.reduce((n, s) => n + (s?.id === 'arrow' ? s.count : 0), 0);
      return <div className={`interaction ${count > 0 ? '' : 'invalid'}`}><span>{info.name} — стрел в рюкзаке: {count}</span><span>{count > 0 ? (!touch ? 'ЛКМ / F — стрелять' : 'Жми кнопку справа — стрелять') : 'Скрафть стрелы во вкладке «Верстак»'}</span></div>;
    }
    if (info?.ranged === 'fire' || info?.ranged === 'ice') {
      const cost = info.manaCost || 12;
      return <div className="interaction"><span>{info.name}</span><span>{game.s.mana >= cost ? (!touch ? `ЛКМ — магия (${cost} маны)` : `Колдуй кнопкой (${cost} маны)`) : 'Восстанавливаем ману...'}</span></div>;
    }
    if (game.held?.id === 'horn') return <div className="interaction"><strong>Рог дракона</strong><span>Используй в открытом месте, чтобы позвать Дракона!</span></div>;
    return null;
  }
  if (place) {
    const name = game.held ? ITEMS[game.held.id].name : 'Постройка';
    return <div className={`interaction ${place.valid ? '' : 'invalid'}`}>
      <strong>{name}</strong>
      <span>{place.valid ? <>{!touch && <kbd>ЛКМ / F</kbd>}Поставить</> : 'Здесь занято — отойди'}</span>
    </div>;
  }
  if (!obj) return null;
  const mob = isMobKind(obj.kind);
  const verb = mob ? (obj.kind === 'deer' ? 'Охотиться' : obj.kind === 'boar' ? 'Атаковать кабана' : 'Атаковать')
    : obj.kind === 'bush' ? 'Собрать ягоды' : obj.kind === 'rock' ? 'Дробить камень' : game.heldInfo?.woodHit ? 'Рубить дерево' : 'Рубить руками';
  return <div className="interaction">
    <strong>{names[obj.kind]}</strong>
    {obj.hp < obj.maxHp && <span className="target-hp"><span style={{ width: `${Math.max(0, obj.hp / obj.maxHp * 100)}%` }}/></span>}
    <span>{!touch && <kbd>ЛКМ / F</kbd>}{verb}</span>
  </div>;
}

function Hud({ game, settings, pause, bag, network, input, session, friends }: Pick<Props, 'game' | 'settings' | 'pause' | 'bag' | 'network' | 'session'> & { input: RefObject<Controls | null>; friends: RemoteVisual[] }) {
  const s = game.s, p = s.player;
  const boss = game.bossNearby;
  const nearThreat = game.night && s.mobs.some(m => isHostileKind(m.kind) && distance(m, p) < 11);
  const heldIcon = game.held ? game.held.id : 'axe';
  const people = session?.active ? session.peopleForHud() : [];
  return <div className={`hud ${settings.touch ? 'has-touch' : ''}`}>
    <div className="damage" style={{ opacity: game.hurt }}/>
    <div className="health-block">
      <Vitals name="heart" value={s.hp}/><Vitals name="food" value={s.food}/><Vitals name="mana" value={s.mana}/>
      {(s.armorItem || game.heat) && <div className="resources">
        {s.armorItem && <><Icon name="armor"/>{game.defenseText}</>}
        {game.heat && <Icon name="fire"/>}
      </div>}
      {people.length > 0 && <div className="team-hud">
        {people.slice(0, 5).map(person => <div key={person.id}><span>{person.name}</span><i><b style={{ width: `${person.hp}%` }}/></i></div>)}
      </div>}
    </div>
    <div className="daytime">
      <div><Icon name={game.night ? 'moon' : 'sun'}/>{game.night ? 'Ночь' : 'День'} {s.day}</div>
      <span>{game.night ? 'До утра' : 'До ночи'} 00:{String(game.remaining).padStart(2, '0')}</span>
    </div>
    <div className="hud-score">
      <span className="score-chip"><Icon name="trophy"/>УР {game.level} · {s.score}</span>
      {session?.active && <button type="button" className="net-chip" onClick={network} aria-label="Друзья и сеть"><Icon name="wifi"/>{session.role === 'host' && session.roomCode ? session.roomCode : session.connected ? `${friends.length + 1}` : ''}</button>}
      <Button square icon="pause" aria-label="Пауза" onClick={pause}/>
    </div>
    <div className="crosshair"><Icon name="aim"/></div>{boss && <div className="boss-bar"><strong><Icon name="dragon"/>ДРАКОН-РАЗРУШИТЕЛЬ</strong><div><span style={{ width: `${Math.max(0, boss.hp / boss.maxHp * 100)}%` }}/></div></div>}{nearThreat && !boss && <div className="threat-hint">Опасность рядом</div>}
    <Prompt game={game} touch={settings.touch}/>
    {game.bannerTime > 0 && <div className="banner" key={game.banner}>{game.banner}</div>}
    {game.respawnTimer > 0 && <div className="respawn-box"><strong>Ты ранен!</strong><span>Друзья поднимут тебя через {Math.ceil(game.respawnTimer)} сек...</span></div>}
    <div className="quick-area">
      {game.noticeTime > 0 && <div className="notice" key={game.notice}>{game.notice}</div>}
      <div className="goal"><Icon name="target"/>{game.objective}</div>
      <div className="hotbar-row">
        <div className="hotbar" role="toolbar" aria-label="Пояс с предметами">
          {Array.from({ length: 9 }, (_, i) => {
            const item = s.slots[27 + i];
            return <button type="button" key={i} aria-label={`Слот ${i + 1}${item ? ': ' + ITEMS[item.id].name : ' пустой'}`}
              className={`slot ${game.selected === i ? 'selected' : ''} ${item ? 'filled' : 'empty'}`}
              onClick={e => { game.selectHotbar(i); e.currentTarget.blur(); }}>
              <kbd>{i + 1}</kbd>
              {item && <Icon name={item.id}/>}
              {item && item.count > 1 && <b>{item.count}</b>}
              {item?.dur !== undefined && <i className="dur-bar"><span style={{ width: `${item.dur / maxDur(item.id) * 100}%` }}/></i>}
            </button>;
          })}
        </div>
        <button type="button" className="bag-open-btn" aria-label="Рюкзак и верстак" onClick={e => { bag(); e.currentTarget.blur(); }}>
          <Icon name="bag"/><kbd>E</kbd>
        </button>
      </div>
      <div className="hand-strip">
        <button type="button" onClick={() => { game.selected = -1; }} className={game.selected < 0 ? 'on' : ''}><Icon name={game.held ? heldIcon : 'hand'}/>{game.held ? ITEMS[game.held.id].name : 'Пустые руки'} <small>{!settings.touch ? '(Q)' : ''}</small></button>
      </div>
    </div>
    {settings.touch && <TouchControls input={input} attackIcon={game.held ? heldIcon : 'axe'}/>}
  </div>;
}

export default function Play(props: Props) {
  const { game, paused, settings, session } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<Controls | null>(null);
  const view = useRef<WorldView | null>(null);
  const state = useRef(props);
  const [ready, setReady] = useState(false);
  const [, refresh] = useState(0);
  const friends = session?.active ? session.listFriends() : [];

  useLayoutEffect(() => {
    state.current = props;
    game.allowScares = settings.scares;
    game.onScare = props.onScare;
    input.current?.setActive(!paused);
    if (input.current) {
      input.current.sensitivity = settings.sensitivity / 100;
      // In co-op the world never freezes, but UI panels disable local movement/attacks.
    }
  });

  useEffect(() => { view.current?.setQuality(settings.detail); view.current?.render(0); }, [settings.detail]);

  useEffect(() => {
    const element = canvas.current!;
    const controls = input.current = new Controls(element, game, () => state.current.pause(), () => state.current.bag());
    controls.sensitivity = state.current.settings.sensitivity / 100;
    let prev = 0, hud = 0, lastSave = 0, frame = 0;
    let redraw = true, needResize = true;
    const scheduleResize = () => { needResize = true; redraw = true; };
    const lose = (e?: Event) => {
      if (e?.type === 'webglcontextlost' && e.cancelable) e.preventDefault();
      if (!game.coop) game.save();
      state.current.failed();
    };
    const loop = (now: number) => {
      if (!view.current) {
        try {
          view.current = new WorldView(element, game, state.current.settings.detail, () => state.current.session?.listFriends() || []);
          needResize = false;
          setReady(true);
          if (!game.coop) game.save();
        } catch (err) { console.error(err); lose(); return; }
      }
      const elapsed = prev ? Math.min(0.24, (now - prev) * 0.001) : 0;
      prev = now;
      const online = !!(state.current.session && state.current.session.active);
      const worldRuns = online || !state.current.paused;
      if (worldRuns && (game.s.hp > 0 || game.respawnTimer > 0)) {
        controls.setActive(!state.current.paused);
        let dt = elapsed;
        while (dt > 0) { const step = Math.min(dt, 1 / 60); controls.update(step); dt -= step; }
        if (!state.current.paused && !game.alive && !game.coop) controls.setActive(false);
        game.allowScares = state.current.settings.scares && !state.current.paused;
        state.current.session?.update(elapsed, game);
        audio.switch(game.bossNearby ? 'boss' : game.night ? 'night' : 'day');
        audio.fire = game.heat;
        for (const cue of game.sounds.splice(0)) audio.play(cue);
        redraw = true;
        if (now - hud > 60) { hud = now; refresh(now); }
        if (!game.coop && (now - lastSave > 5000 || game.s.hp <= 0)) { lastSave = now; game.save(); }
      } else if (!worldRuns && session?.active) {
        session.update(elapsed, game);
      }
      if (needResize) { view.current.resize(); needResize = false; }
      if (redraw) { view.current.render(elapsed); redraw = false; }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    window.addEventListener('resize', scheduleResize);
    element.addEventListener('webglcontextlost', lose);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', scheduleResize);
      element.removeEventListener('webglcontextlost', lose);
      controls.dispose();
      input.current = null;
      view.current?.dispose();
      view.current = null;
    };
  }, [game]);

  return <div className="play-screen">
    <Profile game={game} />
    <canvas ref={canvas} aria-label="Игровой мир Wildfall"/>
    {!ready && <div className="loading"><Icon name="fire"/>Создаём мир...</div>}
    {ready && !paused && <Hud game={game} settings={settings} pause={props.pause} bag={props.bag} network={props.network} input={input} session={session} friends={friends}/>}
  </div>;
}
