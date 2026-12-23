import { useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { audio, type Settings } from '../game/audio';
import { Logo, Studio } from './Brand';
import { Icon } from './Icons';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: string; gold?: boolean; square?: boolean };

export function Button({ icon, children, gold, square, className = '', ...rest }: ButtonProps) {
  return <button type="button" className={`game-button ${gold ? 'gold' : ''} ${square ? 'square' : ''} ${className}`}
    onPointerEnter={e => { if (e.pointerType === 'mouse') audio.play('hover'); }} {...rest}>
    <span className="btn-face">{icon && <Icon name={icon}/>} {children && <span>{children}</span>}</span>
  </button>;
}

export function Intro({ skip }: {skip: () => void}) {
  return <div className="intro" onPointerDown={skip} onAnimationEnd={e => { if (e.target === e.currentTarget) skip(); }}>
    <Studio/>
  </div>;
}

function Valley() {
  return <div className="valley" aria-hidden="true">
    <div className="art">
      <picture>
        <source media="(max-aspect-ratio: 1/1)" srcSet="./art/valley-tall.jpg"/>
        <img src="./art/valley.jpg" alt="" fetchPriority="high" draggable={false}/>
      </picture>
      <div className="sky-dragon" title="Дракон на горизонте">
        <svg viewBox="0 0 120 64" shapeRendering="crispEdges" aria-hidden="true">
          <g className="sky-wing">
            <path fill="#341b38" d="M52 30h-8v-8h-4v-10h-8V2H18v4h6v8h6v8h8v8h14z"/>
            <path fill="#57253e" d="M50 30h-6v-7h-4v-9h-6V8H26v4h5v8h5v6h8v4z"/>
          </g>
          <path fill="#2b1633" d="M34 36h8v-4h28v-6h12v-4h14v4h10v6h-8v5H74v4H42v-2h-8z"/>
          <path fill="#3d1e3c" d="M40 34h32v-5h12v4H68v5H40z"/>
          <path fill="#26112b" d="M22 36h14v4H22zM6 34h16v4H6zM0 30h8v5H0z"/>
          <rect x="100" y="25" width="4" height="3" fill="#ff6b24"/>
          <path fill="#2b1633" d="M58 41h5v8h-5zM68 40h5v7h-5z"/>
        </svg>
      </div>
      <div className="camp-light"/>
      <div className="sparks">
        {Array.from({ length: 17 }, (_, i) => <i key={i} style={{
          '--wind': `${Math.cos(i * 3.7) * 4.2}%`, '--rise': `${12 + (i * 5) % 17}%`,
          left: `${48 + (i * 1.35) % 4}%`, width: `${2 + i % 4}px`,
          animationDelay: `${i * -1.045}s`, animationDuration: `${2.4 + i % 4 * 0.6}s`,
        } as CSSProperties}/>)}
      </div>
    </div>
  </div>;
}

type HomeProps = {
  resume: boolean;
  play: () => void;
  reset: () => void;
  online: () => void;
  legend: () => void;
  settings: () => void;
  help: () => void;
  best: number;
  muted: boolean;
  notice?: string;
  toggleAudio: () => void;
};

export function Home({ resume, play, reset, online, legend, settings, help, best, muted, notice, toggleAudio }: HomeProps) {
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const handle = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handle);
    return () => document.removeEventListener('fullscreenchange', handle);
  }, []);
  const expand = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch { setMessage('Полный экран недоступен в этом окне'); window.setTimeout(() => setMessage(''), 2700); }
  };
  return <main className={`home ${resume ? 'has-save' : ''}`}>
    <Valley/>
    <header className="menu-top flex items-center justify-between">
      <Studio/>
      <div className="flex items-center top-actions">
        <Button square icon={muted ? 'mute' : 'sound'} aria-label={muted ? 'Включить звук' : 'Выключить звук'} onClick={toggleAudio}/>
        {document.fullscreenEnabled && <Button square icon={fullscreen ? 'collapse' : 'expand'}
          aria-label={fullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'} onClick={expand}/>}
      </div>
    </header>
    <div className="main-content">
      <h1><Logo/></h1>
      <nav className="menu-actions" aria-label="Главное меню">
        <Button gold icon="play" onClick={play}>{resume ? 'Продолжить' : 'Играть'}</Button>
        {resume && <Button icon="plus" onClick={reset}>Новая игра</Button>}
        <Button icon="wifi" onClick={online}>Мультиплеер</Button>
        <Button icon="dragon" onClick={legend}>Легенда дракона</Button>
        <Button icon="gear" onClick={settings}>Настройки</Button>
        <Button icon="book" onClick={help}>Как играть</Button>
      </nav>
    </div>
    <footer className="menu-foot flex items-center justify-between">
      <span className="record flex items-center"><Icon name="trophy"/> Рекорд: <strong>{best}</strong></span>
      <span className="version">v1.2.0</span>
    </footer>
    {(message || notice) && <div className="full-notice">{message || notice}</div>}
  </main>;
}

export function Dialog({ title, close, children, wide = false }: { title: string; close?: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [title]);
  return <div className="shade" onClick={event => { if (event.target === event.currentTarget && close) close(); }}>
    <div className={`dialog ${wide ? 'wide' : ''}`} ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
      onKeyDown={e => {
        if (e.key !== 'Tab') return;
        const focus = ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input, textarea');
        if (!focus?.length) return;
        if (e.shiftKey && (document.activeElement === ref.current || document.activeElement === focus[0])) {
          e.preventDefault(); focus[focus.length - 1].focus();
        } else if (!e.shiftKey && document.activeElement === focus[focus.length - 1]) { e.preventDefault(); focus[0].focus(); }
      }}>
      <div className="dialog-top">
        <h2>{title}</h2>
        {close && <Button square icon="close" aria-label="Закрыть" onClick={close}/>}
      </div>
      <div className="dialog-content">{children}</div>
    </div>
  </div>;
}

type OptionsProps = { settings: Settings; change: (partial: Partial<Settings>) => void; close: () => void };

export function Options({ settings, change, close }: OptionsProps) {
  const slider = (key: 'music' | 'sound' | 'sensitivity', label: string, icon: string) =>
    <label className="slider" key={key}>
      <span className="flex items-center gap-3"><Icon name={icon}/>{label}<b className="ml-auto">{settings[key]}%</b></span>
      <input type="range" min={key === 'sensitivity' ? 30 : 0} max={key === 'sensitivity' ? 200 : 100} step="5"
        value={settings[key]} onChange={e => change({ [key]: Number(e.target.value), ...(key === 'sensitivity' ? {} : { muted: false }) })}
        onPointerUp={() => { if (key === 'sound') audio.play('pickup'); }} aria-label={label}/>
    </label>;
  return <Dialog title="Настройки" close={close}>
    <div className="options">
      {slider('music', 'Музыка (меню и ночь)', 'music')}
      {slider('sound', 'Звуки', 'sound')}
      {slider('sensitivity', 'Чувствительность', 'aim')}
      <div className="toggle-row"><span>Графика</span>
        <div className="segments">{(['low', 'normal', 'high'] as const).map((quality, i) =>
          <button key={quality} aria-pressed={settings.detail === quality} onClick={() => change({ detail: quality })}>
            {['Эко', 'Средняя', 'Макс.'][i]}</button>)}</div>
      </div>
      <button className="toggle-row" role="switch" aria-checked={settings.touch} onClick={() => change({ touch: !settings.touch })}>
        Экранные кнопки <span className="switch"/>
      </button>
      <button className="toggle-row" role="switch" aria-checked={settings.scares} onClick={() => change({ scares: !settings.scares })}>
        <span>Скримы <small>внезапный испуг ночью</small></span> <span className="switch"/>
      </button>
      <button className="toggle-row" role="switch" aria-checked={!settings.muted} onClick={() => change({ muted: !settings.muted })}>
        Звук в игре <span className="switch"/>
      </button>
      <Button gold onClick={close}>Готово</Button>
    </div>
  </Dialog>;
}

const keyboard = [
  ['W A S D / Shift', 'Идти / бежать'], ['ЛКМ / F', 'Удар по прицелу, стрельба или магия'],
  ['1–9 / колесо', 'Выбрать слот на поясе'], ['Q / ПКМ', 'Пустые руки'],
  ['E / Tab', 'Рюкзак, Верстак, Сюжет, Карта'], ['Esc / P', 'Пауза и Друзья и сеть'],
];
const mobile = [
  ['Джойстик', 'Ходить, до упора — бег'], ['Свайп по миру', 'Целиться и смотреть'],
  ['Кнопка предмета справа', 'Удар по прицелу, выстрел или магия'], ['9 слотов снизу', 'Взять предмет в руку'],
  ['Рюкзак справа от пояса', 'Инвентарь, Верстак и Сюжет'], ['Рюкзак → Карта', 'Кристаллы, руда и лагеря гоблинов'],
];

export function Guide({ touch, close }: { touch: boolean; close: () => void }) {
  const [phone, setPhone] = useState(touch);
  return <Dialog title="Как выживать и колдовать" close={close} wide>
    <div className="guide">
      <div className="survival-tips">
        <p><Icon name="aim"/>Ты бьёшь ТОЛЬКО туда, куда смотрит прицел (перекрестие по центру экрана). Подойди к сосне и повернись к ней, чтобы собрать дерево, повернись к камню — камень.</p>
        <p><Icon name="workbench"/>В рюкзаке «Верстак» с фильтрами: «С руками» — базовое сразу, а тег «у верстака» — продвинутые вещи стоя рядом с поставленным в лагерь Верстаком. Всего более 30 рецептов!</p>
        <p><Icon name="ironOre"/>Бывай у костра или построй Печь: на вкладке «Костёр» плавят железную руду с углём, жарят мясо и варят зелья. Уголь можно сжечь из дерева или найти в камнях.</p>
        <p><Icon name="fireStaff"/>Магия и мана: добывай фиолетовые кристаллы или бей гоблинов-шаманов. Огненный посох запускает взрывающиеся шары огня, Ледяной замораживает врагов в лёд! Голубая шкала маны пополняется сама.</p>
        <p><Icon name="wallWood"/>Деревянные стены — настоящие твёрдые блоки для своего дома! Мобы не бьют сквозь стены. Во вкладке «Сюжет» 7 глав, гоблины на «Карте» и Дракон, который прилетит!</p>
      </div>
      <div>
        <div className="segments">
          <button onClick={() => setPhone(false)} aria-pressed={!phone}>Клавиатура</button>
          <button onClick={() => setPhone(true)} aria-pressed={phone}>Телефон</button>
        </div>
        <dl className="bindings">{(phone ? mobile : keyboard).map(([control, action]) =>
          <div key={control}><dt>{control}</dt><dd>{action}</dd></div>)}</dl>
        <p className="mp-footnote">Мультиплеер работает и через интернет (код из 4 знаков), и по одной Wi-Fi без интернета (APK находит игры рядом сам!).</p>
      </div>
    </div>
    <Button className="under-guide" gold onClick={close}>Понятно</Button>
  </Dialog>;
}
