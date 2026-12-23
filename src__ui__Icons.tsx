const symbols = {
  play: 'M3 1h2v1h2v1h2v2h2v1h2v1h2v2h-2v1h-2v1H9v2H7v1H5v1H3Z',
  pause: 'M3 2h4v12H3zm6 0h4v12H9z',
  gear: 'M6 0h4v2h1v1h1V2h2v2h1v1h-2v1h3v4h-3v1h2v1h-1v2h-2v-1h-1v1h-1v2H6v-2H5v-1H4v1H2v-2H1v-1h2v-1H0V6h3V5H1V4h1V2h2v1h1V2h1ZM6 5v1H5v4h1v1h4v-1h1V6h-1V5Z',
  book: 'M0 3h1V2h5v1h4V2h5v1h1v10h-6v1H6v-1H0ZM2 4v7h4v1h1V5H6V4Zm12 0h-4v1H9v7h1v-1h4Z',
  sound: 'M0 6h1V5h3V4h1V3h1V2h2v12H6v-1H5v-1H4v-1H1v-1H0Zm10-1h1v1h1v4h-1v1h-1Zm2-3h2v1h1v2h1v6h-1v2h-1v1h-2v-2h1v-2h1V6h-1V4h-1Z',
  mute: 'M0 6h1V5h3V4h1V3h1V2h2v12H6v-1H5v-1H4v-1H1v-1H0Zm10-1h2v1h2V5h2v2h-1v2h1v2h-2v-1h-2v1h-2V9h1V7h-1Z',
  music: 'M6 3h4V2h5v10h-1v1h-3v-1h-1V9h1V8h2V5h-3v1H7v8H6v1H2v-1H1v-3h1v-1h3V3Z',
  expand: 'M1 1h6v2H3v4H1Zm8 0h6v6h-2V3H9Zm4 8h2v6H9v-2h4ZM1 9h2v4h4v2H1Z',
  collapse: 'M1 5h4V1h2v6H1Zm8-4h2v4h4v2H9Zm0 8h6v2h-4v4H9Zm-8 0h6v6H5v-4H1Z',
  close: 'M2 2h3v2h2v2h2V4h2V2h3v3h-2v2h-2v2h2v2h2v3h-3v-2H9v-2H7v2H5v2H2v-3h2V9h2V7H4V5H2Z',
  home: 'M1 7h1V6h1V5h1V4h1V3h1V2h1V1h2v1h1v1h1v1h1v1h1v1h1v1h1v2h-2v6H9v-5H7v5H3V9H1Z',
  jump: 'M1 7h2V5h2V3h2V1h2v2h2v2h2v2h2v3h-3V8h-2v6H6V8H4v2H1Z',
  plus: 'M6 1h4v5h5v4h-5v5H6v-5H1V6h5Z',
  check: 'M1 7h3v2h2v1h1V8h2V6h2V4h2V2h2v4h-2v2h-2v2H9v2H7v2H5v-1H4v-1H3v-1H1Z',
  back: 'M1 7h2V5h2V3h2V1h3v3H8v2h7v4H8v2h2v3H7v-2H5v-2H3V9H1Z',
  restart: 'M0 2h2v2h1V3h2V2h6v1h2v2h2v6h-2v2h-2v1H5v-1H3v-2H2V9h3v2h6V9h1V7h-1V5H6v1H5v1h2v1H0Z',
  aim: 'M7 0h2v4H7ZM0 7h4v2H0Zm7 5h2v4H7zm5-5h4v2h-4zM7 7h2v2H7Z',
  wifi: 'M8 12h1v1H8zM6 4h4v1H6Z M3 5h10v1H3Z M2 6h3v1H2Z M11 6h3v1H11Z M1 7h2v1H1Z M6 7h4v1H6Z M13 7h2v1H13Z M0 8h2v1H0Z M4 8h8v1H4Z M0 9h2v1H0Z M3 9h2v1H3Z M11 9h2v1H11Z M0 10h1v1H0Z M2 10h2v1H2Z M12 10h2v1H12ZM7.5 12h1v1h-1zM7 13h2v1H7z',
  hand: 'M4 1h2v5h1V0h2v6h1V1h2v6h1V3h2v8h-2v3H6v-1H4v-2H3v-2H1V7h2v2h1Z',
  target: 'M7 0h2v2h2v1h2v2h1v2h2v2h-2v2h-1v2h-2v1H9v2H7v-2H5v-1H3v-2H2V9H0V7h2V5h1V3h2V2h2ZM5 4v1H4v6h1v1h6v-1h1V5h-1V4Zm2 2h2v1h1v2H9v1H7V9H6V7h1Z',
  skull: 'M4 1h8v1h2v2h1v5h-2v2h-2v1h-1v2H6v-2H5v-1H3v-2H1V4h1V2h2ZM4 6h3v3H4zm5 0h3v3H9zm-2 4h2v2H7z',
};

const items = {
  trophy: <>
    <path fill="#ce6b15" d="M3 1h10v1h3v5h-1v1h-2v1h-2v1H9v2h2v1h2v2H3v-2h2v-1h2v-2H5V9H3V8H1V7H0V2h3ZM2 4v2h1v1h1V4Zm10 0v3h1V6h1V4Z" fillRule="evenodd"/>
    <path fill="#ffbc24" fillRule="evenodd" d="M3 1h10v1h3v4h-1v1h-2v1h-2v1H9v3h2v1H5v-1h2V9H5V8H3V7H1V6H0V2h3ZM2 3v3h2V3Zm10 0v3h2V3Z"/>
    <path fill="#fff18a" d="M3 1h10v1H3zM4 3h2v3H4zm2 3h1v1H6zm-2 7h8v1H4z"/>
  </>,
  axe: <>
    <path fill="#61331f" d="M1 13h1v-1h1v-1h1v-1h1V9h1V8h1V7h1V6h1V5h1V3h1V2h3v3h-2v2h-1v1h-1v1H9v1H8v1H7v1H6v1H5v1H4v1H1Z"/>
    <path fill="#df9b4e" d="M1 13h1v-1h1v-1h1v-1h1V9h1V8h1V7h1V6h2v2H9v1H8v1H7v1H6v1H5v1H4v1H1Z"/>
    <path fill="#9aafbf" d="M5 1h5v1h1v2h2v1h1v2h-2V6h-2V5H9v2H7v1H4V7H2V5h2V3h1Z"/>
    <path fill="#fbffff" d="M5 1h4v1H6v2H5v1H4v2H2V4h1V3h1V2h1Z"/>
    <path fill="#fc5524" d="M7 7h2v1h1v2H8V9H7Z"/>
  </>,
  greatAxe: <>
    <path fill="#5a2c18" d="M1 15h2v-2h1v-1h1v-2h2V8h1V6h2V4h2V1h3v5h-1v2h-1v2H9v2H7v1H5v1H4v1H1Z"/>
    <path fill="#ff9c28" d="M1 15h1v-1h1v-2h2v-2h1V8h2v2H7v1H6v2H5v2H4v1H1Z"/>
    <path fill="#58879f" d="M6 0h5v2h2v2h2v3h-3V6h-2v2H7v2H4V8H2V6h2V3h2Z"/>
    <path fill="#dcffff" d="M6 0h4v1H7v2H5v2H2V5h1V3h2V1h1Zm7 5h2v2h-2Z"/>
    <path fill="#fcdb44" d="M8 6h2v3H8z"/>
  </>,
  pickaxe: <>
    <path fill="#744222" d="M1 14h2v-2h2v-2h1V9h2V7h2V5h2V3h2v3h-2v2h-2v2H9v2H7v1H4v2H1Z"/>
    <path fill="#e9a85c" d="M2 14h2v-2h2v-2h2V8h2V6h2V4h1v2h-1v2h-2v2H8v2H6v1H4v1H2Z"/>
    <path fill="#5c6b7c" d="M3 1h7v1h3v2h2v4h-3V6h-2V4H7v3H5v2H3V8H1V5h2Z"/>
    <path fill="#c3d4df" d="M3 1h6v1H6v2H4v2H1V4h2Z"/>
  </>,
  spear: <>
    <path fill="#71411f" d="M0 13h2v-2h1v-1h2V9h1V7h2V5h2V3h2v3h-2v2h-2v2H8v2H6v1H4v2H0Z"/>
    <path fill="#e0a45b" d="M1 13h2v-2h2V9h2V7h2V5h1v2H9v2H7v2H5v2H3v1H1Z"/>
    <path fill="#b9cad6" d="M9 0h6v5h-1v2h-3v2H9V7H8V3h1Z"/>
    <path fill="#ffffff" d="M10 1h4v2h-1v1h-2v1h-1V2h0Z"/>
    <path fill="#e83d32" d="M9 5h2v2H9z"/>
  </>,
  wood: <>
    <path fill="#69351d" d="M1 8h1V7h1V6h2V5h1V4h2V3h2V2h4v1h1v1h1v5h-2v1h-2v1h-1v1H9v1H7v1H2v-1H1Z"/>
    <path fill="#a75b2e" d="M3 7h1V6h2V5h2V3h2V2h4v1h1v2h-2v1h-2v1h-1v1H8v1H6Z"/>
    <path fill="#e09044" d="M3 7V6h2V5h1V4h2V3h2V2h3v1h-2v1H9v1H7v1H6v1Z"/>
    <path fill="#f4b766" d="M1 8h1V7h4v1h1v1h1v3H7v1H6v1H2v-1H1Z"/>
    <path fill="#86442c" d="M3 9h2v1h1v2H3z"/>
  </>,
  stone: <>
    <path fill="#525d6a" d="M0 9h1V7h2V5h1V3h8v1h2v2h1v3h1v3h-2v1h-3v1H3v-1H1v-1H0Z"/>
    <path fill="#8795a4" d="M0 9h1V7h2V5h2V3h7v1h2v2h1v5h-4v1H2v-1H0Z"/>
    <path fill="#c9d2d2" d="M0 9h1V7h2V5h1V4h2V3h5v1h-1v2H9v2H6v1H3v1H0Z"/>
  </>,
  berries: <>
    <path fill="#4b802d" d="M2 2h5v2h2V3h2V2h4v3h-2v1h-3v2H6V6H3V5H2Z"/>
    <path fill="#9fd342" d="M2 2h4v1h2v2H6V4H3V3H2Zm8 2V3h2V2h3v2Z"/>
    <path fill="#8c2335" d="M2 7h1V6h10v1h2v5h-2v1h-2v2H6v-1H5v-2H2V11H1V8h1Z"/>
    <path fill="#ec3640" d="M2 7h1V6h3v1h1v3H6v1H2Zm7 0h1V6h3v1h1v4h-3V9H9Zm-3 4h1V9h3v1h1v3H6Z"/>
    <path fill="#ff9687" d="M3 7h2v2H3Zm8 0h2v1h-2Zm-4 4h2v1H7Z"/>
  </>,
  meat: <>
    <path fill="#7c1d2d" d="M3 1h8v1h2v2h1v5h-2v2H9v2H5v-1H4v-2H2V7H1V3h2Z"/>
    <path fill="#ea3f4f" d="M3 2h7v1h2v2h1v3h-2v2H9v1H5v-1H3V8H2V4h1Z"/>
    <path fill="#ff96a0" d="M4 4h4v1h1v2H7v1H5v-1H4Z"/>
    <path fill="#fff1d8" d="M11 8h3v3h1v3h-2v-1h-2v-2h-2V9Z"/>
  </>,
  cooked: <>
    <path fill="#6b3319" d="M3 2h8v1h2v2h1v5h-2v2H9v1H5v-1H3v-2H2V4h1Z"/>
    <path fill="#b86a31" d="M3 2h7v1h2v2h1v4h-2v2H9v1H5v-1H3V9H2V4h1Z"/>
    <path fill="#f0a45b" d="M4 4h5v1h1v2H9v1H6V7H4Z"/>
    <path fill="#ffefd0" d="M11 9h2v2h1v3h-2v-1h-1v-1h-2v-2h2Z"/>
  </>,
  bone: <>
    <path fill="#b8ac94" d="M2 0h3v1h1v1h4V1h1V0h3v3h-1v1h-2v2h1v1h2v1h1v3h-3v-1h-1V9H6v1H5v2H2v-3h1V8h2V7H4V6H3V4H2V3H1V2h1Z"/>
    <path fill="#f7efd9" d="M2 1h2v1h1v2h5V2h1V1h2v2h-1v1H9v2h1v1h3v2h-2V8h-1V7H5v1H4v2H3V8h1V7h2V5H4V3H2Z"/>
  </>,
  hide: <>
    <path fill="#6c4022" d="M3 1h4v1h2V1h4v2h2v3h-1v4h1v3h-3v2H8v-1H8v1H5v-2H2v-3h1V6H2V3h1Z"/>
    <path fill="#c0834c" d="M4 2h3v1h2V2h3v2h2v3h-1v4h1v2h-3v1H9v-1H7v1H5v-1H3v-2h1V7H3V4h1Z"/>
    <path fill="#e3ac73" d="M5 4h3v1h2v5H9v1H7v-1H5Z"/>
  </>,
  blood: <>
    <path fill="#8d1124" d="M6 0h4v3h2v2h2v7h-1v2H3v-2H2V5h2V3h2Z"/>
    <path fill="#e21d34" d="M6 1h4v3h2v2h1v5h-1v2H4v-2H3V6h2V4h1Z"/>
    <path fill="#ff8491" d="M5 7h2v4H5zM7 3h2v2H7Z"/>
  </>,
  armor: <>
    <path fill="#5c341d" d="M1 3h2V2h3v2h4V2h3v1h2v6h-2v6H3V9H1Z"/>
    <path fill="#c2834c" d="M2 3h2V2h2v2h4V2h2v1h2v5h-2v6H4V9H2Z"/>
    <path fill="#e8b578" d="M4 4h8v2H4zm1 3h6v4H5Z"/>
    <path fill="#f1ecdd" d="M7 5h2v6H7ZM5 7h6v2H5Z"/>
  </>,
  bandage: <>
    <path fill="#8d826f" d="M2 3h10v1h2v7h-2v2H2v-1H0V4h2Z"/>
    <path fill="#f2ecdc" d="M2 4h10v1h1v5h-1v1H2V9H1V5h1Z"/>
    <path fill="#b6ab93" d="M10 5h3v5h-3z"/>
    <path fill="#d8443e" d="M5 5h2v1h1v1H7v1H6v-1H5Z"/>
  </>,
  potion: <>
    <path fill="#8b1c2f" d="M6 1h4v2h1v1h2v1h1v7h-2v1H4v-1H2V5h1V4h2V3h1Z"/>
    <path fill="#f02a45" d="M5 6h6v1h1v5h-1v1H5v-1H4V7h1Z"/>
    <path fill="#ffb3bc" d="M6 7h1v4H6z"/>
    <path fill="#c99b5d" d="M6 0h4v3H6z"/>
  </>,
  workbench: <>
    <path fill="#6b3b1e" d="M1 5h14v3H1zm2 3h2v6H3zm8 0h2v6h-2z"/>
    <path fill="#c58246" d="M1 5h14v2H1zm1-2h9v2H2z"/>
    <path fill="#efbe7c" d="M1 5h14v1H1z"/>
    <path fill="#7a8896" d="M9 2h4v2H9zm-3 3h5v1H6z"/>
  </>,
  wall: <>
    <path fill="#9a512a" d="M1 4h4v11H1zm5-1h4v12H6zm5 1h4v11h-4Z"/>
    <path fill="#ed9a50" d="M1 4h2v11H1zm5-1h2v12H6zm5 1h2v11h-2Z"/>
    <path fill="#ffcc83" d="M1 5V4h1V2h2v2h1v1zm5-1V3h1V1h2v2h1v1zm5 1V4h1V2h2v2h1v1Z"/>
    <path fill="#67361c" d="M0 7h16v2H0zm0 5h16v2H0z"/>
  </>,
  torch: <>
    <path fill="#8b4e28" d="M6 5h4v10H6z"/>
    <path fill="#d9924c" d="M6 6h2v9H6z"/>
    <path fill="#ff6e17" d="M4 1h2V0h4v1h2v5h-2v2H6V7H4Z"/>
    <path fill="#ffe75d" d="M6 3h4v3H6z"/>
  </>,
  bag: <>
    <path fill="#71351b" d="M5 1h6v2h2v2h1v3h1v6h-2v1H3v-1H1V8h1V5h1V3h2Z"/>
    <path fill="#d47a32" d="M3 4h10v10H3z"/>
    <path fill="#a75326" d="M3 6h10v3H3zM4 10h8v3H4z"/>
    <path fill="#ffb84b" d="M3 3h10v3h-1v1H4V6H3zm1 7h8v1H4z"/>
    <path fill="#633319" d="M5 3h2v6H5zm4 0h2v6H9z"/>
    <path fill="#ffdc77" d="M5 6h2v2H5zm4 0h2v2H9z"/>
  </>,
  dog: <>
    <path fill="#7b808e" d="M1 1h3v1h1v2h6V2h1V1h3v12H1Z"/>
    <path fill="#ebdebc" d="M2 6h3v1h2v1h2V7h2V6h3v6h-2v2H4v-2H2Z"/>
    <path fill="#23212b" d="M4 7h2v2H4Zm6 0h2v2h-2Zm-4 3h4v2H6Z"/>
    <path fill="#eb5532" d="M3 13h10v2H3Z"/>
  </>,
  heart: <>
    <path fill="#851e30" d="M1 4h1V2h4v1h1v1h2V3h1V2h4v2h1v1h1v4h-2v2h-2v1h-1v1h-1v1H9v1H7v-1H6v-1H5v-1H4v-1H2V9H0V5h1Z"/>
    <path fill="#fb4943" d="M1 4h1V2h4v1h1v1h2V3h1V2h4v2h1v4h-2v2h-2v1h-1v1H9v1H7v-1H6v-1H5v-1H3V8H1Z"/>
    <path fill="#ffbbb1" d="M2 4h1V3h3v1H4v2H2Z"/>
  </>,
  food: <>
    <path fill="#ffefd3" d="M1 11h2l3-3 2 2-3 3v2H2v-1H1Z"/>
    <path fill="#9e4824" d="M4 7h1V5h1V3h2V2h5v1h1v1h1v5h-1v1h-2v1h-2v1H7v-1H6v-1H5V9H4Z"/>
    <path fill="#ff9237" d="M4 7h1V5h1V3h2V2h5v1h1v4h-2v1h-2v2H6V9H5V8H4Z"/>
    <path fill="#ffe398" d="M6 5h1V4h1V3h3v1H9v1H8v2H6Z"/>
  </>,
  sun: <>
    <path fill="#ffb117" d="M7 0h2v3H7Zm0 13h2v3H7ZM0 7h3v2H0Zm13 0h3v2h-3ZM2 2h2v2H2zm10 10h2v2h-2zm0-10h2v2h-2zM2 12h2v2H2zm3-7h1V4h4v1h1v1h1v4h-1v1h-1v1H6v-1H5v-1H4V6h1Z"/>
    <path fill="#ffed7b" d="M5 6h1V5h4v1h1v4H9v1H6v-1H5Z"/>
  </>,
  moon: <>
    <path fill="#7196ce" d="M6 1h3v2H7v5h2v1h5v-1h1v3h-2v2h-2v1H6v-1H4v-1H3v-2H2V5h1V3h1V2h2Z"/>
    <path fill="#e7f6ff" d="M5 1h3v2H6v5h1v1h2v1h5v1h-3v1H5v-1H3V9H2V5h1V3h1V2h1Zm6 3h1V3h1v1h1v1h-1v1h-1V5h-1Z"/>
  </>,
  map: <>
    <path fill="#6d4d2b" d="M0 2h4v1h4V2h4V1h4v12h-4v1h-4v1H4v-1H0Z"/>
    <path fill="#e8d69f" d="M1 3h3v1h4V3h4V2h3v11h-3v1H8v1H4v-1H1Z"/>
    <path fill="#52a4be" d="M1 5h3v1h1v3H3v1H1zm10 4h4v3h-4z"/>
    <path fill="#d94737" d="M8 4h2v2H8z"/>
  </>,
};


const extraIcons = {
  mana: <><path fill="#14549e" d="M6 0h4v2h2v2h2v2h1v4h-2v2h-2v2H5v-2H3v-2H1V6h1V4h2V2h2Z"/><path fill="#34b8ff" d="M6 1h4v2h2v2h2v3h-2v3h-2v2H6v-2H4V8H3V5h2V3h1Z"/><path fill="#c9f5ff" d="M6 3h3v2H7v2H5V5h1Z"/></>,
  dragon: <><path fill="#6d1320" d="M2 0h2v3h1V2h7v1h2V0h2v4h1v5h-2v2h-2v1h-2v1H6v-2H4v-1H2V6H0V4h2Z"/><path fill="#d9352b" d="M3 2h1v2h8V2h1v5h1v2h-3v1H6V9H4V7H2V5h1Z"/><path fill="#ffe13b" d="M4 5h3v2H4zm6 0h2v2h-2z"/><path fill="#1b1015" d="M5 6h1v1H5zm6 0h1v1h-1z"/><path fill="#ff9a1c" d="M5 10h6v2h2v2h-2v2H8v-2H7v-2H5z"/></>,
  goblin: <><path fill="#2c5c20" d="M0 4h3V2h10v2h3v3h-2v5h-2v3H4v-3H2V7H0Z"/><path fill="#68b546" d="M2 5h2V3h8v2h2v4h-2v4H4v-4H2Z"/><path fill="#ffe331" d="M4 6h3v2H4zm5 0h3v2H9z"/><path fill="#1d3b14" d="M6 10h4v2H6z"/></>,
  quest: <><path fill="#8e622c" d="M2 0h12v3h-1v10h1v3H2v-3h1V3H2Z"/><path fill="#ead9a6" d="M3 2h10v1H3zm0 2h10v8H3z"/><path fill="#c94b2b" d="M6 5h5v1H6zm0 2h4v1H6z"/><path fill="#b81f2d" d="M6 11h4v4H6z"/></>,
  planks: <><path fill="#6e4222" d="M0 4h16v3H0zm1 5h14v3H1zm-1 4h14v2H0z"/><path fill="#cc8d50" d="M0 4h16v2H0zm1 5h14v2H1zm-1 4h14v1H0z"/><path fill="#f2be7e" d="M1 4h14v1H1z"/></>,
  fiber: <><path fill="#3f842e" d="M2 1h2v10h1v3H3v1H1v-2h1zm5-1h2v11h1v4H8V9H7ZM12 2h2v8h1v4h-4v-2h1Z"/><path fill="#9ee35d" d="M3 2h1v10H3zm5-1h1v11H8zm5 2h1v8h-1z"/></>,
  rope: <><path fill="#8b6939" d="M3 2h10v1h2v10h-2v2H3v-2H1V3h2Z"/><path fill="#dfbd7a" d="M3 3h10v9H3z"/><path fill="#8b6939" d="M5 5h6v5H5z"/></>,
  coal: <><path fill="#1a1c22" d="M2 3h4V1h5v2h3v4h1v4h-3v3H5v-1H2v-3H0V6h2Z"/><path fill="#363b47" d="M3 4h4V3h4v2h2v4h-2v2H5v-1H3z"/><path fill="#737e92" d="M5 4h3v2H5z"/></>,
  ironOre: <><path fill="#3b3d47" d="M0 8h2V5h2V3h8v2h2v4h2v4h-3v2H2v-2H0Z"/><path fill="#c96633" d="M3 6h3v3H3zm6-1h3v3H9zm-1 5h3v3H8z"/><path fill="#f09b60" d="M4 6h2v1H4zm6-1h2v1h-2z"/></>,
  iron: <><path fill="#5b6b7d" d="M3 4h10v2h2v7H1V6h2Z"/><path fill="#bccbd8" d="M3 4h10v3H3z"/><path fill="#f2f9ff" d="M4 5h8v1H4z"/></>,
  ironAxe: <><path fill="#744222" d="M1 15h2v-2h2v-2h1V9h2V7h2V5h2V3h2v3h-2v2h-2v2H8v2H6v2H4v2H1z"/><path fill="#cbd8e4" d="M7 1h5v2h3v5h-3V7h-3v2H6V4h1z"/><path fill="#ffffff" d="M8 2h3v1H8zm4 2h2v2h-2z"/></>,
  ironPick: <><path fill="#784522" d="M1 14h2v-2h2v-2h2V8h2V6h2V4h2v3h-2v2H9v2H7v2H4v2H1z"/><path fill="#cedee9" d="M2 1h9v1h3v3h1v3h-3V6h-2V4H8v2H5v1H2V4h0Z"/><path fill="#ffffff" d="M3 1h6v1H6v2H3z"/></>,
  sword: <><path fill="#59402a" d="M0 13h2v-2h1V9h3v3H4v2H2v1H0z"/><path fill="#e0b63f" d="M2 8h7v2H5v1H2z"/><path fill="#bcccd9" d="M6 6h2V4h2V2h4v3h-2v2h-2v2H6z"/><path fill="#ffffff" d="M8 5h2V3h2v2h-2v2H8z"/></>,
  katana: <><path fill="#161824" d="M0 14h2v-2h2v-2h2v3H4v2H2v1H0z"/><path fill="#ffcc43" d="M2 10h5v1H4v1H2z"/><path fill="#9fe8ff" d="M6 9h2V7h2V5h2V3h2V1h2v5h-2v2h-2v2H8v1H6z"/><path fill="#ffffff" d="M8 8h2V6h2V4h2V2h1v3h-2v2h-2v2H8z"/></>,
  bow: <><path fill="#79451f" d="M4 1h5v2H6v3H5v4h1v3h3v2H4v-1H3v-3H2V6h1V3h1Z"/><path fill="#d9924e" d="M4 2h3v1H6v2H5v6h1v2h1v1H4v-1H3V4h1Z"/><path fill="#fff1cf" d="M10 2h1v12h-1z"/></>,
  arrow: <><path fill="#8c5b2e" d="M1 14h2v-2h1v-1h2V9h1V7h2V5h2V3h3v3h-2v2h-2v2H8v2H6v2H4v1H1z"/><path fill="#e4eef6" d="M10 1h5v5h-3V4h-2z"/><path fill="#ffffff" d="M11 2h3v2h-2V3z"/></>,
  crossbow: <><path fill="#73431f" d="M6 1h4v11H9v3H6v-3H5V1h1Z"/><path fill="#b47840" d="M7 2h2v9H7z"/><path fill="#565b66" d="M0 3h16v3H0Z"/><path fill="#eef6ff" d="M0 3h16v1H0z"/></>,
  ironArmor: <><path fill="#4c5c70" d="M1 2h3V0h8v2h3v6h-2v8H3V8H1Z"/><path fill="#aabccb" d="M3 2h10v4h-1v7H4V6H3z"/><path fill="#ecf6ff" d="M4 2h6v2H4zM5 6h6v2H5z"/></>,
  furnace: <><path fill="#4b4f5a" d="M1 4h14v12H1zm2-3h10v3H3z"/><path fill="#8a8d98" d="M2 5h12v10H2z"/><path fill="#211715" d="M4 8h8v6H4z"/><path fill="#ff6a13" d="M5 10h6v4H5z"/><path fill="#ffd44a" d="M7 11h2v3H7z"/></>,
  wallWood: <><path fill="#663d20" d="M1 1h14v14H1z"/><path fill="#c4874c" d="M2 2h3.5v12H2zm4.5 0H10v12H6.5zm4.5 0H14v12h-3z"/><path fill="#e6ab6b" d="M2 2h12v2H2z"/></>,
  fireStaff: <><path fill="#7a3e21" d="M0 15h2v-3h1v-3h2V6h2v2H6v3H4v3H2v1H0z"/><path fill="#ff5b14" d="M8 0h4v2h2v2h2v4h-2v3H9V10H7V7H6V4h2Z"/><path fill="#ffd640" d="M10 3h3v4h-2v1H9V5h1z"/></>,
  iceStaff: <><path fill="#385c82" d="M0 15h2v-3h1v-3h2V6h2v2H6v3H4v3H2v1H0z"/><path fill="#2ab4ff" d="M8 0h4v2h2v2h2v4h-2v3H9V10H7V7H6V4h2Z"/><path fill="#e2fcff" d="M10 2h3v4h-2v2H9V4h1z"/></>,
  horn: <><path fill="#9e7b45" d="M0 3h4v1h4v1h3v2h3v5h-3v2H8v-2H6v-3H3V8H0Z"/><path fill="#ecd9ab" d="M1 4h3v1h4v1h3v2h2v3h-2v1H9v-2H6V9H4V7H1Z"/></>,
};

export type SymbolName = keyof typeof symbols | keyof typeof items;

export function Icon({ name, className = '' }: { name: string; className?: string }) {
  if (name === 'spikes') name = 'wall';
  if (name === 'fire' || name === 'campfire') return <img src="./flame.svg" alt="" className={`picon ${className}`}/>;
  return <svg aria-hidden="true" viewBox="0 0 16 16" className={`picon ${className}`} fill="currentColor" shapeRendering="crispEdges">
    {name in extraIcons ? extraIcons[name as keyof typeof extraIcons] : name in items ? items[name as keyof typeof items] : <path fillRule="evenodd" d={symbols[name as keyof typeof symbols] || symbols.plus}/>}
  </svg>;
}
