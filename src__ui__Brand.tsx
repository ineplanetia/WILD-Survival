const letters = [
  'M0 0h6v16h2V7h5v9h2V0h6v21h-2v3h-7v-3H9v3H2v-3H0Z',
  'M23 0h6v24h-6Z',
  'M31 0h6v18h7v6H31Z',
  'M46 0h12v2h2v2h2v16h-2v2h-2v2H46Z M52 5v14h3v-1h1V6h-1V5Z',
  'M64 0h14v5h-8v5h7v5h-7v9h-6Z',
  'M80 5h2V2h2V0h9v2h2v3h2v19h-6v-5h-5v5h-6Z M88 4v2h-1v2h-1v2h1v1h-2v2h-1v2h9v-2h-1v-2h-2v-1h1V8h-1V6h-1V4Z',
  'M99 0h6v18h7v6H99Z',
  'M114 0h6v18h7v6h-13Z',
].join(' ');

const subtitle = [
  'M1 0h6v2H2v1.5h4v1h1V8H6v1H0V7h5V5.5H1v-1H0V1h1Z',
  'M11 0h2v7h3V0h2v8h-1v1h-5V8h-1Z',
  'M22 0h6v1h1v4h-2v1h1v1h1v2h-2V8h-1V7h-1V6h-1v3h-2Z M24 2v2h3V2Z',
  'M33 0h2v5h1v2h1V5h1V0h2v6h-1v2h-1v1h-3V8h-1V6h-1Z',
  'M44 0h2v9h-2Z',
  'M50 0h2v5h1v2h1V5h1V0h2v6h-1v2h-1v1h-3V8h-1V6h-1Z',
  'M61 2h1V1h1V0h3v1h1v1h1v7h-2V6h-3v3h-2Z M63 2v2h3V2Z',
  'M72 0h2v7h5v2h-7Z',
].join(' ');

export function Logo() {
  return <svg className="game-logo" role="img" aria-label="Wildfall Survival" viewBox="-2 -2 131 44" fillRule="evenodd">
    <title>Wildfall Survival</title>
    <defs>
      <linearGradient id="ivory" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#fffef4"/><stop offset=".55" stopColor="#fff5da"/><stop offset="1" stopColor="#e5cba0"/>
      </linearGradient>
      <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#ffdf71"/><stop offset="1" stopColor="#ff971c"/>
      </linearGradient>
      <pattern id="flecks" width="23" height="16" patternUnits="userSpaceOnUse">
        <path fill="#7d502c" opacity=".14" d="M1 5h2v1H1zm1 1h4v1H2zm14 5h3v1h-3zm5-10h1v1h-1zM9 14h2v2H9zm3-6h2v1h-2z"/>
        <path fill="#fff" opacity=".37" d="M8 4h2v1H8zm-4 7h3v2H4zm15-7h2v2h-2z"/>
      </pattern>
      <path id="name" d={letters}/>
      <g id="survival">
        <path d={subtitle} transform="translate(32 32) scale(.8)"/>
        <path id="rule" d="M.5 35.2h20v-.75h1.25V33H24v1.45h1.25v.75h2v1.3h-2v.8H24v1.4h-2.25v-1.4H20.5v-.8H.5Z"/>
        <use href="#rule" transform="translate(127 0) scale(-1 1)"/>
      </g>
    </defs>
    <g strokeLinejoin="miter">
      <use href="#name" y="3.6" fill="#100f16" stroke="#100f16" strokeWidth="2.9"/>
      <use href="#name" y="1.1" fill="#15111a" stroke="#15111a" strokeWidth="2.9"/>
      <use href="#name" y="-.05" fill="#15111a" stroke="#15111a" strokeWidth="2.45"/>
      <use href="#name" y="3.25" fill="#7b462a"/>
      <use href="#name" y="2.4" fill="#b7743c"/>
      <use href="#name" y="1" fill="#d69854"/>
      <use href="#name" fill="url(#ivory)"/>
      <use href="#name" fill="url(#flecks)"/>
      <path fill="#fff" d="M0 0h6v.85H0zm15 0h6v.85h-6zm8 0h6v.85h-6zm8 0h6v.85h-6zm15 0h12v.85H46zm18 0h14v.85H64zm20 0h9v.85h-9zm15 0h6v.85h-6zm15 0h6v.85h-6zM37 18h7v.75h-7zm68 0h7v.75h-7zm15 0h7v.75h-7z"/>
      <path fill="#835533" opacity=".38" d="M0 11h1v1H0zm4 3h2v.9H4zm14 8h1v2h-1zm9-2h2v1.5h-2zm4-8h1v2h-1zm10 11h2v1h-2zm7-4h2v1h-2zm3 1h1v2h-1zm9-11h2v1h-2zm6-9h1v1h-1zm2 18h2v2h-2zm12-7h1v2h-1zm14 10h2v1h-2zm7-6h2v1h-2zm16 7h1v2h-1zm8-2h2v1h-2z"/>
    </g>
    <use href="#survival" y=".65" fill="#191520" stroke="#191520" strokeWidth="1.35"/>
    <use href="#survival" fill="url(#gold)"/>
  </svg>;
}

export function Studio() {
  return <span className="studio"><img width="44" height="48" src="./flame.svg" alt=""/>Inelanetian</span>;
}