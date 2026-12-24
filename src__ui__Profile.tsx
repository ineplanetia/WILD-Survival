import { Town } from './Town';
import { useEffect, useState } from 'react';
import type { Survival } from '../game/Survival';
import { STORY } from '../game/story';
import { SCROLLS, rewardChapter, scrollCount } from '../game/extra';

const TALK = [
  'Ами (плачет): «Мой кот Уголёк убежал… Помоги мне!»',
  'Морок: «Жги свой костёр. Ночь всё равно моя».',
  'Мастер Берик: «Я с тобой. Начнём с верстака».',
  'Следопыт Айша: «Кота видели у гоблинов. Вооружайся».',
  'Морок: «Гоблины — лишь мои слуги».',
  'Ами: «Дракон унёс Уголька! Спаси его».',
  'Морок: «Дракон падёт, но есть другой мир…»',
];

export function Profile({ game }: { game: Survival }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(game.s.quest);
  const [talk, setTalk] = useState(true);
  useEffect(() => { const t = window.setInterval(() => setQ(game.s.quest), 500); return () => clearInterval(t); }, [game]);
  useEffect(() => { setTalk(true); rewardChapter(q); }, [q]);
  const toggle = (v: boolean) => { game.frozen = v; setOpen(v); };
  const box = { position: 'absolute' as const, zIndex: 50, background: 'rgba(10,15,27,.95)', border: '2px solid #ffbf3c', borderRadius: 14 };
  return <>
    <Town game={game} />
    <button onClick={() => toggle(true)} aria-label="Профиль" style={{ ...box, top: '22%', left: 10, width: 48, height: 48, fontSize: 26 }}>🧙</button>
    {talk && !open && TALK[q] && <button onClick={() => setTalk(false)} style={{ ...box, top: '32%', left: '15%', right: '15%', padding: 12, lineHeight: 1.4 }}>{TALK[q]}</button>}
    {open && <div style={{ ...box, inset: 10, padding: 18, overflowY: 'auto', touchAction: 'pan-y', lineHeight: 1.5 }}>
      <button onClick={() => toggle(false)} style={{ float: 'right', fontSize: 24 }}>✕</button>
      <h2>🧙 Выживший · уровень {game.level}</h2>
      <p>День {game.s.day} · Побед {game.s.kills} · Гоблинов {game.s.statsGoblins} · Очки {game.s.score}</p>
      <h3>Мой путь</h3>
      {STORY.slice(0, q + 1).map((c, i) => <p key={i}><b>{i + 1}. {c.title}</b><br />{TALK[i]}</p>)}
      <h3>Свитки {scrollCount()}/{SCROLLS.length} (каждый даёт +3% урона)</h3>
      {SCROLLS.slice(0, scrollCount()).map(([name, text]) => <p key={name}>📜 <b>{name}</b>: {text}</p>)}
    </div>}
  </>;
}
