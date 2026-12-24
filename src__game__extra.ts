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

export const CITY = { x: 0, z: 36 };
const HOUSES = [[-10.5, -7.5], [0, -10.5], [10.5, -7.5], [-10.5, 7.5], [0, 10.5], [10.5, 7.5]];
/** 0 — не город, 1 — площадь и пол, 2 — стена дома */
export function cityCell(x: number, z: number) {
  const dx = x - CITY.x, dz = z - CITY.z;
  if (Math.abs(dx) > 16 || Math.abs(dz) > 16) return 0;
  for (const [hx, hz] of HOUSES) {
    const ax = Math.abs(dx - hx), az = Math.abs(dz - hz);
    if (ax > 3 || az > 3) continue;
    const door = ax < 1 && (hz < 0 ? dz > hz : dz < hz);
    return (ax > 2 || az > 2) && !door ? 2 : 1;
  }
  return 1;
}
