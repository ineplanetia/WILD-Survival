import { useEffect, useState } from 'react';
import type { MultiplayerSession } from '../net/session';
import { hasNativeLan } from '../net/session';
import type { Settings } from '../game/audio';
import type { Survival } from '../game/Survival';
import { Button, Dialog } from './Menus';
import { Icon } from './Icons';

type Props = {
  session: MultiplayerSession;
  settings: Settings;
  change: (p: Partial<Settings>) => void;
  game: Survival | null;
  close: () => void;
  leaveCoop: () => void;
};

async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    try {
      const area = document.createElement('textarea');
      area.value = text; area.style.position = 'fixed'; area.style.opacity = '0';
      document.body.appendChild(area); area.select();
      const ok = document.execCommand('copy');
      area.remove(); return ok;
    } catch { return false; }
  }
}

async function shareText(title: string, text: string) {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return; } catch { /* User closed share sheet. */ }
  }
  await copyText(text);
}

export function NetworkDialog({ session, settings, change, game, close, leaveCoop }: Props) {
  const [, refresh] = useState(0);
  const [tab, setTab] = useState<'online' | 'wifi'>(session.lanIps.length ? 'wifi' : 'online');
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [localErr, setLocalErr] = useState('');
  const [copied, setCopied] = useState(false);
  const native = hasNativeLan();

  useEffect(() => {
    const sub = session.subscribe(() => refresh(v => v + 1));
    const timer = window.setInterval(() => { if (tab === 'wifi') refresh(v => v + 1); }, 1200);
    return () => { sub(); clearInterval(timer); };
  }, [session, tab]);

  const run = async (fn: () => Promise<void>) => {
    setLocalErr(''); setBusy(true);
    try { await fn(); } catch (e) { setLocalErr((e as Error).message || 'Не получилось'); }
    setBusy(false); refresh(v => v + 1);
  };

  const copyCode = async (text: string) => {
    const ok = await copyText(text);
    setCopied(ok); window.setTimeout(() => setCopied(false), 1800);
  };

  const rooms = tab === 'wifi' && native ? session.scanLan() : [];
  const isHostSession = session.active && session.role === 'host';

  return <Dialog title="Игра с друзьями" close={close} wide>
    <div className="net-view">
      <label className="nick-row">
        <span>Твой ник в игре</span>
        <input type="text" maxLength={16} value={settings.playerName}
          onChange={e => { change({ playerName: e.target.value }); session.name = e.target.value || 'Странник'; }} aria-label="Твой ник в игре"/>
      </label>

      {!(session.active && session.role === 'guest') && <div className="segments net-tabs">
        <button aria-pressed={tab === 'online'} onClick={() => setTab('online')}><Icon name="wifi"/> Общая сеть (интернет)</button>
        <button aria-pressed={tab === 'wifi'} onClick={() => setTab('wifi')}><Icon name="map"/> Локальная сеть Wi-Fi</button>
      </div>}

      {session.statusText && <p className="net-status">{session.statusText}</p>}
      {(localErr || session.errorText) && <p className="net-error" role="alert">{localErr || session.errorText}</p>}

      {session.active && session.role === 'host' && <div className="room-live">
        <div className="room-live-top">
          <strong>{session.role === 'host' ? 'Твоя общая комната открыта' : 'Ты играешь с друзьями'}</strong>
          {session.roomOpen && session.roomCode && <div className="room-code-big">{session.roomCode}</div>}
          <span>{session.remotePlayerCount() === 0 ? 'Ждём друзей — можешь уже играть!' : `С тобой играют друзей: ${session.remotePlayerCount()}`}</span>
        </div>
        <div className="room-live-btns">
          {session.roomOpen && session.roomCode && <Button gold onClick={() => copyCode(session.roomCode)}>{copied ? 'Скопировано!' : 'Копировать код'}</Button>}
          {session.roomOpen && session.roomCode && <Button icon="wifi" onClick={() => shareText('Wildfall Survival — играем вместе!', `Заходи в мою игру Wildfall Survival! Код комнаты: ${session.roomCode}`)}>Позвать друга</Button>}
          <Button gold icon="play" onClick={close}>В игру</Button>
          <Button onClick={() => { session.closeSession(); refresh(v => v + 1); }}>Закрыть вход друзьям</Button>
        </div>
        {session.peopleForHud().length > 0 && <div className="players-list">
          {session.peopleForHud().map(p => <span key={p.id}><Icon name="dog"/>{p.name} — {p.hp} HP</span>)}
        </div>}
      </div>}

      {session.active && session.role === 'guest' && <div className="room-live">
        <div className="room-live-top"><strong>Ты играешь в общем мире с друзьями</strong><span>В мире рядом друзей: {session.peopleForHud().length}</span></div>
        <div className="room-live-btns"><Button gold icon="play" onClick={close}>Вернуться в игру</Button><Button onClick={leaveCoop}>Выйти из мира друга</Button></div>
      </div>}

      {!session.active && tab === 'online' && <>
        <div className="net-cards">
          <section className="net-card">
            <h3><Icon name="play"/>Создать общий мир</h3>
            <p>Игра работает через интернет. Друзьям нужно назвать короткий код комнаты — и они зайдут к тебе, где бы ни находились.</p>
            <Button gold disabled={busy} icon="wifi" onClick={() => run(() => session.hostOnline(settings.playerName, game))}>{busy ? 'Подключение...': 'Создать комнату'}</Button>
          </section>
          <section className="net-card">
            <h3><Icon name="back"/>Присоединиться</h3>
            <p>Введи 4-значный код, который показал друг на своём экране.</p>
            <div className="join-line">
              <input className="room-input" value={joinCode} maxLength={8} placeholder="КОД" aria-label="Код комнаты"
                onChange={e => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}/>
              <Button gold disabled={busy || joinCode.length < 3} onClick={() => run(() => session.joinOnline(joinCode, settings.playerName))}>Войти</Button>
            </div>
          </section>
        </div>
        <details className="fold">
          <summary>Приглашение длинным кодом (если код комнаты не проходит)</summary>
          <ManualBox internet session={session} settings={settings}/>
        </details>
      </>}

      {tab === 'wifi' && <>
        <p className="wifi-intro"><Icon name="wifi"/>Соедините все телефоны с одной точкой доступа Wi-Fi. <b>Интернет для этого не нужен.</b></p>
        {native ? <>
          <div className="net-cards">
            <section className="net-card">
              <h3><Icon name="wifi"/>Раздать свою игру в Wi-Fi</h3>
              <p>Открывает твой мир в этой сети. Другие Android-телефоны увидят твою комнату автоматически.</p>
              <Button gold icon="play" disabled={isHostSession} onClick={() => run(async () => { session.startLanHost(game, settings.playerName); })}>Открыть в Wi-Fi</Button>
            </section>
            <section className="net-card">
              <h3><Icon name="aim"/>Найденные игры рядом</h3>
              {rooms.length === 0 ? <p className="muted-text">Пока никого не видно. Пусть хозяин нажмёт «Открыть в Wi-Fi» — комната появится здесь сама за пару секунд.</p>
                : <div className="lan-list">{rooms.map(r => <div key={`${r.ip}:${r.port}`}>
                  <span><strong>{r.label}</strong><small>{r.ip}</small></span>
                  <Button gold disabled={busy} onClick={() => run(() => session.joinLan(r.ip, r.port))}>Войти</Button>
                </div>)}</div>}
            </section>
          </div>
        </> : <p className="browser-note">Ты играешь в браузере. В одной Wi-Fi сети с другом используй бесплатный способ ниже — код приглашения. Автопоиск телефонов работает в APK.</p>}
        <details className="fold" open={!native}>
          <summary>{native ? 'Код по Wi-Fi (для браузера или если список пуст)' : 'Приглашение кодом без интернета (работает всегда)'}</summary>
          <p className="fold-note">Не нужен никакой сервер. Обменяйтесь двумя кодами через любой мессенджер, по Bluetooth или просто продиктуйте друг другу.</p>
          <ManualBox internet={false} session={session} settings={settings}/>
        </details>
      </>}

      {!session.active && game && session.role !== 'guest' && <div className="mp-note">Можешь открыть для друзей <b>текущий одиночный мир</b> кнопкой «Создать комнату» выше — твоя одиночная игра при этом не потеряется.</div>}
    </div>
  </Dialog>;
}

function ManualBox({ internet, session }: { internet: boolean; session: MultiplayerSession; settings?: Settings }) {
  const [mode, setMode] = useState<'none' | 'host' | 'friend'>('none');
  const [invite, setInvite] = useState('');
  const [answer, setAnswer] = useState('');
  const [paste, setPaste] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const doRun = async (fn: () => Promise<void>) => {
    setBusy(true); setErr('');
    try { await fn(); } catch (e) { setErr((e as Error).message || 'Ошибка кода'); }
    setBusy(false);
  };
  const copy = async (t: string) => { setCopied(await copyText(t)); window.setTimeout(() => setCopied(false), 1600); };

  return <div className="manual-box">
    {mode === 'none' && <div className="manual-choices">
      <Button icon="wifi" onClick={() => setMode('host')}>Я хозяин</Button>
      <Button icon="play" onClick={() => setMode('friend')}>Я захожу к другу</Button>
    </div>}

    {mode === 'host' && <div className="manual-flow">
      <p className="step-text"><b>Шаг 1. Хозяин:</b> нажми кнопку и отправь первый код другу.</p>
      <Button gold disabled={busy} onClick={() => doRun(async () => { const c = await session.manualCreateInvite(internet); setInvite(c); setAnswer(''); })}>1. Создать мой код приглашения</Button>
      {invite && <>
        <textarea className="code-area" readOnly value={invite} rows={3} onFocus={e => e.currentTarget.select()} aria-label="Код приглашения"/>
        <div className="code-btns">
          <Button onClick={() => copy(invite)}>{copied ? 'Скопировано' : 'Копировать'}</Button>
          <Button onClick={() => shareText('Приглашение в Wildfall', invite)}>Отправить</Button>
        </div>
        <p className="step-text"><b>Шаг 3. Хозяин:</b> когда друг пришлёт свой «код ответа», вставь его сюда:</p>
        <textarea className="code-area" value={paste} onChange={e => setPaste(e.target.value)} rows={3} placeholder="Код ответа друга..." aria-label="Код ответа друга"/>
        <Button gold disabled={!paste.trim()} onClick={() => doRun(async () => {
          await session.manualAcceptAnswer(paste); setPaste(''); session.statusText = 'Код ответа принят, соединяемся...';
        })}>2. Подключить друга</Button>
      </>}
    </div>}

    {mode === 'friend' && <div className="manual-flow">
      <p className="step-text"><b>Шаг 2. Друг:</b> вставь код, который прислал тебе хозяин (шаг 1).</p>
      <textarea className="code-area" value={paste} onChange={e => setPaste(e.target.value)} rows={3} placeholder="Вставь код приглашения..." aria-label="Код приглашения от друга"/>
      <Button gold disabled={!paste.trim() || busy} onClick={() => doRun(async () => { const a = await session.manualMakeAnswer(paste, internet); setAnswer(a); setPaste(''); })}>Создать код ответа</Button>
      {answer && <>
        <p className="step-text">Отправь этот <b>код ответа</b> обратно хозяину. Как только он его введёт, ты сам войдёшь в игру:</p>
        <textarea className="code-area" readOnly value={answer} rows={3} onFocus={e => e.currentTarget.select()} aria-label="Мой код ответа"/>
        <div className="code-btns">
          <Button gold onClick={() => copy(answer)}>{copied ? 'Скопировано' : 'Копировать ответ'}</Button>
          <Button onClick={() => shareText('Код ответа Wildfall', answer)}>Отправить хосту</Button>
        </div>
        <p className="net-status">{session.statusText || 'Ждём, пока хозяин подтвердит ответ...'}</p>
      </>}
    </div>}
    {err && <p className="net-error">{err}</p>}
    {mode !== 'none' && <button className="link-back" onClick={() => { setMode('none'); setErr(''); }}>Вернуться</button>}
  </div>;
}
