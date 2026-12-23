import { useEffect, useRef, useState } from 'react';
import { audio, loadSettings, type Settings } from './game/audio';
import { Survival, bestScore, loadWorld } from './game/Survival';
import { MultiplayerSession } from './net/session';
import { Button, Dialog, Guide, Home, Intro, Options } from './ui/Menus';
import { Icon } from './ui/Icons';
import { Bag } from './ui/Bag';
import { NetworkDialog } from './ui/Network';
import { LegendDialog } from './ui/Legend';
import Play from './ui/Play';

type Panel = 'pause' | 'backpack' | 'settings' | 'guide' | 'restart' | 'network' | 'legend' | 'over' | 'graphics' | null;

export default function App() {
  const [intro, setIntro] = useState(true);
  const [settings, setSettings] = useState(loadSettings);
  const [save, setSave] = useState(loadWorld);
  const [record, setRecord] = useState(bestScore);
  const [game, setGame] = useState<Survival | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [scare, setScare] = useState(false);
  const [menuNotice, setMenuNotice] = useState('');
  const sessionRef = useRef<MultiplayerSession | null>(null);
  if (!sessionRef.current) sessionRef.current = new MultiplayerSession();
  const session = sessionRef.current;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const scareTimer = useRef<number | undefined>(undefined);

  const triggerScare = () => {
    setScare(true);
    clearTimeout(scareTimer.current);
    scareTimer.current = window.setTimeout(() => setScare(false), 470);
  };

  useEffect(() => {
    const skip = window.setTimeout(() => setIntro(false), 1550);
    const activate = () => audio.unlock();
    document.addEventListener('pointerdown', activate, true);
    document.addEventListener('keydown', activate, true);
    session.name = settings.playerName || 'Странник';
    session.onHostWorld = g => {
      g.allowScares = settingsRef.current.scares;
      g.onScare = triggerScare;
      setGame(g);
    };
    session.onJoinWorld = g => {
      g.allowScares = settingsRef.current.scares;
      g.onScare = triggerScare;
      setGame(g);
      setPanel(null);
    };
    session.onKicked = reason => {
      session.closeSession();
      setGame(null);
      setPanel(null);
      setMenuNotice(reason);
      window.setTimeout(() => setMenuNotice(''), 6500);
    };
    return () => {
      clearTimeout(skip);
      clearTimeout(scareTimer.current);
      document.removeEventListener('pointerdown', activate, true);
      document.removeEventListener('keydown', activate, true);
      session.closeSession();
    };
  }, [session]);

  useEffect(() => {
    audio.apply(settings);
    if (game) game.allowScares = settings.scares;
    try { localStorage.setItem('wildfall:settings', JSON.stringify(settings)); } catch { /* Private mode. */ }
  }, [settings, game]);

  useEffect(() => {
    if (!game) audio.switch('menu');
    else if (panel && !game.coop) { game.save(); audio.switch('pause'); }
    else audio.switch(game.bossNearby ? 'boss' : game.night ? 'night' : 'day');
  }, [game, panel]);

  const change = (values: Partial<Settings>) => setSettings(prev => ({ ...prev, ...values }));

  const start = (fresh: boolean) => {
    audio.play('start');
    if (session.active) session.leaveWorld(game);
    setIntro(false);
    const g = new Survival(fresh ? null : save);
    g.allowScares = settings.scares;
    if (!save || fresh) g.message('Рюкзак и пояс пустые! Бей сосны и валуны руками — потом загляни в «Верстак» по клавише E', 6);
    setGame(g);
    setSave(loadWorld());
    setPanel(null);
  };

  const menu = () => {
    setScare(false);
    if (game?.coop || session.active) {
      session.leaveWorld(game || undefined);
    } else if (game) {
      game.save();
      setSave(game.alive ? game.s : loadWorld());
    }
    setRecord(bestScore());
    setGame(null);
    setPanel(null);
  };

  const leaveCoop = () => {
    setScare(false);
    session.leaveWorld(game || undefined);
    setGame(null);
    setPanel(null);
    setRecord(bestScore());
  };

  const dismiss = () => {
    if (intro) { setIntro(false); return; }
    if (panel === 'over') { menu(); return; }
    if (panel === 'graphics') { menu(); return; }
    if (!game) { setPanel(null); return; }
    if (panel === 'pause' || panel === 'backpack' || panel === 'network') setPanel(null);
    else setPanel('pause');
  };

  useEffect(() => {
    const pause = () => {
      if (!game?.alive) return;
      if (!game.coop) game.save();
      // In co-op closing a tab or losing focus never pauses the shared world; guests keep living in it.
      if (!game.coop && !panel) setPanel('pause');
    };
    const visibility = () => {
      if (document.hidden) pause();
      audio.visibility(document.hidden);
    };
    const back = (event: Event) => {
      if (game || panel || intro) { event.preventDefault(); dismiss(); }
    };
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        if (e.code === 'Escape') { back(e); }
        return;
      }
      if (intro) { e.preventDefault(); setIntro(false); return; }
      if (e.code === 'Escape') { back(e); return; }
      if (!game && !panel && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) {
        e.preventDefault();
        const items = Array.from(document.querySelectorAll<HTMLButtonElement>('.menu-actions button'));
        const index = items.findIndex(el => el === document.activeElement);
        const delta = e.code === 'ArrowDown' ? 1 : -1;
        const next = index === -1 ? (delta > 0 ? 0 : items.length - 1) : (index + delta + items.length) % items.length;
        items[next]?.focus();
        audio.play('hover');
        return;
      }
      if (game) {
        if ((e.code === 'KeyE' || e.code === 'Tab') && (!panel || panel === 'backpack')) {
          e.preventDefault(); setPanel(panel ? null : 'backpack');
        } else if (e.code === 'KeyP' && (!panel || panel === 'pause')) {
          e.preventDefault(); setPanel(panel ? null : 'pause');
        }
      }
      if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        if (!panel && !game) start(false);
        else if (panel === 'pause') setPanel(null);
      }
    };
    window.addEventListener('blur', pause);
    window.addEventListener('pagehide', pause);
    window.addEventListener('wildfall-back', back);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('blur', pause);
      window.removeEventListener('pagehide', pause);
      window.removeEventListener('wildfall-back', back);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('keydown', key);
    };
  });

  return <div className="app" onClickCapture={event => {
    if ((event.target as Element).closest('button')) audio.play('click');
  }}>
    {game ? <Play game={game} settings={settings} session={session} paused={!!panel} pause={() => setPanel('pause')}
      bag={() => setPanel('backpack')} network={() => setPanel('network')} gameOver={() => setPanel('over')}
      failed={() => setPanel('graphics')} onScare={triggerScare}/>
      : <Home resume={!!save} play={() => start(false)} reset={() => setPanel('restart')} best={record} notice={menuNotice}
        online={() => setPanel('network')} legend={() => setPanel('legend')} settings={() => setPanel('settings')} help={() => setPanel('guide')} muted={settings.muted}
        toggleAudio={() => change({ muted: !settings.muted })}/>}

    {intro && <Intro skip={() => setIntro(false)}/>}

    {panel === 'settings' && <Options settings={settings} change={change} close={dismiss}/>}
    {panel === 'guide' && <Guide touch={settings.touch} close={dismiss}/>}
    {panel === 'legend' && <LegendDialog close={dismiss}/>}
    {panel === 'network' && <NetworkDialog session={session} settings={settings} change={change} game={game} close={() => setPanel(null)} leaveCoop={leaveCoop}/>}
    {panel === 'restart' && <Dialog title="Новая игра" close={dismiss}>
      <p className="dialog-text">Начать заново с пустым рюкзаком? Сохранение соло будет заменено. Рекорд останется.</p>
      <div className="dialog-actions">
        <Button gold icon="play" onClick={() => start(true)}>Начать</Button>
        <Button icon="back" onClick={dismiss}>Отмена</Button>
      </div>
    </Dialog>}

    {game && panel === 'backpack' && <Bag game={game} friends={session.listFriends()} close={dismiss}/>}
    {game && panel === 'pause' && <Dialog title="Пауза" close={dismiss}>
      <div className="dialog-actions">
        <Button gold icon="play" onClick={dismiss}>Продолжить</Button>
        <Button icon="bag" onClick={() => setPanel('backpack')}>Рюкзак и верстак</Button>
        <Button icon="wifi" onClick={() => setPanel('network')}>Друзья и сеть</Button>
        <Button icon="gear" onClick={() => setPanel('settings')}>Настройки</Button>
        <Button icon="book" onClick={() => setPanel('guide')}>Как играть</Button>
        <Button icon="home" onClick={menu}>В меню</Button>
      </div>
      <p className="save-info">{game.coop ? 'Общая игра: мир живёт, пока открыта комната' : game.saved ? 'Одиночная игра сохранена на устройстве' : 'Автосохранение недоступно'}</p>
    </Dialog>}

    {game && panel === 'over' && <Dialog title="Игра окончена">
      <div className="result">
        <p>{game.endReason || 'Тебя не стало в темноте'}</p>
        <strong><Icon name="trophy"/>{game.s.score}</strong>
        {game.s.score > record && <span>Новый рекорд!</span>}
        <p>Уровень {game.s.day} &nbsp; / &nbsp; Мобов добыто: {game.s.kills}</p>
      </div>
      <div className="dialog-actions">
        <Button gold icon="restart" onClick={() => { setRecord(bestScore()); start(true); }}>Ещё раз</Button>
        <Button icon="home" onClick={menu}>В меню</Button>
      </div>
    </Dialog>}

    {panel === 'graphics' && <Dialog title="3D недоступно" close={menu}>
      <p className="dialog-text">Не удалось запустить WebGL 2. Включи аппаратное ускорение или обнови браузер и Android System WebView.</p>
      <Button gold icon="back" onClick={menu}>В меню</Button>
    </Dialog>}

    {scare && <div className="jumpscare" aria-hidden="true">
      <svg viewBox="0 0 60 60" shapeRendering="crispEdges">
        <rect width="60" height="60" fill="#08050c"/>
        <path fill="#d8d3c8" d="M15 5h30v3h5v8h4v22h-4v8h-6v6H16v-6h-6v-8H6V16h5V8h4Z"/>
        <path fill="#efeae0" d="M18 8h22v4h6v22h-5v10H18V44h-5V12h5Z"/>
        <path fill="#6f1b26" d="M13 8h6v2h-4v4h-3zm30 0h4v6h-3V10h-1zM8 34h4v5h3v3H9zm38 0h4v8h-7v-3h3z"/>
        <rect x="12" y="20" width="13" height="12" fill="#050408"/>
        <rect x="35" y="20" width="13" height="12" fill="#050408"/>
        <rect x="16" y="25" width="4" height="4" fill="#ff182c"/>
        <rect x="40" y="25" width="4" height="4" fill="#ff182c"/>
        <path fill="#07050a" d="M23 36h14v4h3v11h-4v3H24v-3h-4V40h3Z"/>
        <path fill="#fff8ea" d="M24 38h2v4h-2zm5 0h2v5h-2zm5 0h2v4h-2zm-11 12h2v3h-2zm5 1h2v3h-2zm5-1h2v3h-2z"/>
        <path fill="#351c2b" d="M28 32h4v5h-4zM29 9h2v9h-2zM13 34h2v6h-2z"/>
      </svg>
    </div>}
  </div>;
}
