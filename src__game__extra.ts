export const biomeOf = (x: number, z: number) => Math.hypot(x, z) < 14 ? 0 : Math.abs(x) > Math.abs(z) ? (x > 0 ? 1 : 2) : (z < 0 ? 3 : 4);
export const SCROLLS = [
  ['Свиток Искры', 'Морок боится живого огня.'], ['Свиток Волка', 'Бей и отходи: ярость слепа.'],
  ['Свиток Песка', 'В пустыне живут крепкие твари.'], ['Свиток Льда', 'Северные монстры самые стойкие.'],
  ['Свиток Мастера', 'Верстак важнее меча.'], ['Свиток Ами', 'Уголёк всегда идёт на тепло.'],
  ['Свиток Неба', 'Крыло дракона — его слабость.'], ['Свиток Морока', 'Он был гномом, пока не взял тьму.'],
];
const get = (k: string) => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
const set = (k: string, v: number) => { try { localStorage.setItem(k, String(v)); } catch { /* нет хранилища */ } };
export const scrollCount = () => Math.min(SCROLLS.length, get('wf-scrolls'));
export const grantScroll = () => set('wf-scrolls', scrollCount() + 1);
export const rewardChapter = (q: number) => { if (q > get('wf-chapter')) { set('wf-chapter', q); grantScroll(); } };
