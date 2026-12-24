import { useEffect, useState } from 'react';
import type { Survival } from '../game/Survival';
import { CITY, grantScroll } from '../game/extra';

const get = (k: string, d = 0) => { try { const v = localStorage.getItem(k); return v === null ? d : Number(v); } catch { return d; } };
const set = (k: string, v: number) => { try { localStorage.setItem(k, String(v)); } catch { /* нет хранилища */ } };
const QUESTS = [
  { who: 'Староста Берик', say: 'Гоблины душат наш город. Прогони троих.', key: 'statsGoblins' as const, need: 3, pay: 50 },
  { who: 'Охотница Айша', say: 'Нужны припасы и смелость. Одержи 6 побед.', key: 'kills' as const, need: 6, pay: 70 },
  { who: 'Ами', say: 'Морок забрал кота… Набери 500 очков, и я открою тайну.', key: 'score' as const, need: 500, pay: 100 },
];

export function Town({ game }: { game: Survival }) {
  const [near, setNear] = useState(false);
  const [open, setOpen] = useState(false);
  const [, redraw] = useState(0);
  useEffect(() => { const t = window.setInterval(() => setNear(Math.hypot(game.s.player.x - CITY.x, game.s.player.z - CITY.z) < 17), 500); return () => clearInterval(t); }, [game]);
  const toggle = (v: boolean) => { game.frozen = v; setOpen(v); };
  const box = { position: 'absolute' as const, zIndex: 51, background: 'rgba(10,15,27,.95)', border: '2px solid #ffbf3c', borderRadius: 14, padding: 10 };
  const coins = get('wf-coins');
  return <>
    {near && !open && <button onClick={() => toggle(true)} style={{ ...box, top: '45%', left: 10 }}>🏘️ Жители</button>}
    {open && <div style={{ ...box, inset: 10, overflowY: 'auto', touchAction: 'pan-y', lineHeight: 1.5 }}>
      <button onClick={() => toggle(false)} style={{ float: 'right', fontSize: 24 }}>✕</button>
      <h2>🏘️ Город · 🪙 {coins}</h2>
      {QUESTS.map((m, i) => {
        const start = get(`wf-q${i}`, -1), done = start < 0 ? 0 : Math.max(0, game.s[m.key] - start);
        const act = () => {
          if (start < 0) set(`wf-q${i}`, game.s[m.key]);
          else if (done >= m.need) { set('wf-coins', coins + m.pay); set(`wf-q${i}`, -1); grantScroll(); }
          redraw(n => n + 1);
        };
        return <p key={m.who}><b>{m.who}</b>: «{m.say}»<br />
          <button onClick={act} style={{ ...box, position: 'static', marginTop: 4 }}>{start < 0 ? 'Взять задание' : done >= m.need ? `Забрать ${m.pay} 🪙 и свиток` : `${done}/${m.need}`}</button></p>;
      })}
      <button onClick={() => { if (coins >= 100) { set('wf-coins', coins - 100); grantScroll(); redraw(n => n + 1); } }} style={{ ...box, position: 'static' }}>Торговец: свиток за 100 🪙</button>
    </div>}
  </>;
}
