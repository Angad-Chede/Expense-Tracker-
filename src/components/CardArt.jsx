// Decorative card faces never contain account numbers.
function Waves({ color }) {
  return Array.from({ length: 48 }, (_, i) => (
    <path key={i} fill="none" stroke={color} strokeWidth=".7"
      d={`M${-75+i*5} 230 C ${75+i*5} ${135-i*2}, ${210-i*2} ${200+i}, ${264-i*1.9} ${44+i*2} S 390 40 390 -85`} />
  ));
}

const faces = [
  ["translate(213 16) rotate(10)", "#62800059", "#f4ffac", "#deff1a", "#a9d60c"],
  ["translate(136 51) rotate(1)", "#baeeff70", "#77d6ff", "#269fff", "#0261e6"],
  ["translate(32 102) rotate(-9)", "#b1ffb870", "#54cb94", "#16815c", "#043423"],
];

export default function CardArt() {
  return <svg className="card-art" viewBox="0 0 520 300" aria-hidden="true">
    <defs>
      {faces.map(([,,start,mid,end], i) => <linearGradient key={i} id={"card"+i} x2="1" y2=".8">
        <stop stopColor={start}/><stop offset=".4" stopColor={mid}/><stop offset="1" stopColor={end}/>
      </linearGradient>)}
      <linearGradient id="foil" x2="1" y2=".45">
        <stop stopColor="#d9fff2"/><stop offset=".34" stopColor="#93ae99"/><stop offset=".66" stopColor="#edfff0"/><stop offset="1" stopColor="#a4c7b0"/>
      </linearGradient>
      <linearGradient id="rim" x2=".7" y2="1">
        <stop stopColor="white" stopOpacity=".9"/><stop offset=".55" stopColor="white" stopOpacity=".22"/><stop offset="1" stopColor="#b6fcd1" stopOpacity=".65"/>
      </linearGradient>
      <clipPath id="face"><rect width="296" height="182" rx="19"/></clipPath>
      <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" stitchTiles="stitch"/></filter>
      <path id="star" d="M0 -16Q1 -1 14 0Q1 1 0 16Q-1 1 -14 0Q-1 -1 0 -16"/>
    </defs>
    {faces.map(([transform, color], i) => <g key={i} transform={transform} className="face">
      <rect width="296" height="182" rx="19" fill={`url(#card${i})`} stroke="url(#rim)" strokeWidth="1.6"/>
      <g clipPath="url(#face)">
        <Waves color={color}/>
        <rect width="296" height="182" filter="url(#grain)" opacity=".2" style={{mixBlendMode:"overlay"}}/>
      </g>
      <g transform="translate(252 32)" stroke={i ? "#fff" : "#294616"} strokeLinecap="round" fill="none" strokeWidth="2.4">
        {[0,1,2,3].map(n => <path key={n} d={`M ${n*5} ${-4-n*2.8} q ${5+n*2} ${4+n*2.8} 0 ${8+n*5.6}`} />)}
      </g>
      {i === 2 && <>
        <rect x="7" y="7" width="282" height="168" rx="14" stroke="#caffdf88" strokeDasharray="2 3" fill="none"/>
        <image href="/mark.svg" x="23" y="21" width="24" height="24"/>
        <text x="54" y="40" fontSize="20" fill="white" fontWeight="600">Planner</text>
        <g transform="translate(25 80)" stroke="#204938" strokeWidth=".85">
          <rect width="43" height="33" rx="6" fill="url(#foil)"/>
          <path d="M0 11h12m0 11H0M43 11H31m0 11h12M7 0l8 7h11l10-7M7 33l8-7h11l10 7M15 7q-7 10 0 19m11 0q9-10 0-19" fill="none"/>
        </g>
        {Array.from({length:16}, (_, n) =>
          <circle key={n} cx={28 + n*9 + Math.floor(n/4)*10} cy="145" r="2.5" fill="#e6fff1"/>)}
        <circle cx="240" cy="142" r="17" fill="#fff" opacity=".9"/>
        <circle cx="259" cy="142" r="17" fill="#fff" opacity=".55"/>
      </>}
    </g>)}
    <use href="#star" x="75" y="52" fill="#dcff40"/>
    <use href="#star" transform="translate(98 33) scale(.48)" fill="white"/>
    <use href="#star" x="436" y="264" fill="#f7ffb1"/>
  </svg>;
}
