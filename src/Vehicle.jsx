import React, { useId } from 'react'

// Small independent vector scenes. The variant follows the vehicle class of the order.
const themes = {
  motorcycle: ['#d2dfed', '#f7fcff', '#88aacb', '#ee643e', '#c43218', '#ef6349'],
  other: ['#dce3ed', '#fafaff', '#a1b7d6', '#597493', '#2d455f', '#233956'],
  rescue: ['#c4e4ee', '#effafd', '#82bbcc', '#e8f4f7', '#b1cad4', '#f04b39'],
  pickup: ['#f9d3ae', '#fff2db', '#dc996f', '#225692', '#103266', '#264c72'],
  van: ['#cfdbfc', '#f4f6ff', '#9dafe1', '#f2b83d', '#c58120', '#ec9a22'],
  patrol: ['#dcd5f8', '#f8f3ff', '#ae9dd5', '#fafbff', '#bdc9de', '#253853'],
  sedan: ['#cce7dd', '#f0faf5', '#91c2ad', '#4e8388', '#265162', '#304c53'],
  cargo: ['#c0dfef', '#f2fbff', '#77b6d7', '#ffcd68', '#ed9549', '#ea9650'],
  service: ['#f9d7bd', '#fff7e3', '#e8af81', '#f5f7fa', '#c5c9d6', '#e98839'],
  bus: ['#d4e9db', '#f5fbeb', '#8cb8a5', '#f0ac2f', '#e18321', '#ee9222'],
  suv: ['#c9ddd8', '#eff5eb', '#7ba59f', '#57897c', '#1c554f', '#47746b'],
}
function Wheel({ x }) {
  return (
    <g transform={'translate(' + x + ' 92)'}>
      <circle r="15" fill="#151f30" />
      <circle r="12.7" stroke="#333d4d" strokeWidth="1.7" fill="none" />
      <circle r="9.7" fill="#a3adb9" />
      <circle r="8" fill="#31394b" />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <path key={a} transform={'rotate(' + a + ')'} d="M-1.6 -8.8H1.6L1 0H-1Z" fill="#dce1e9" />
      ))}
      <circle r="3.4" fill="#858fa0" />
      <circle r="1.7" fill="#263145" />
    </g>
  )
}
function World({ c, mountains, city }) {
  return (
    <>
      <circle cx={mountains ? 226 : 75} cy="32" r={mountains ? 22 : 19} fill="#fff" opacity=".8" />
      <path
        d="M15 30h48l-11-3H35l-7 1ZM192 16h45l-12-3h-21ZM74 20h71l-22-3-25 1ZM249 42h60l-20-3h-27Z"
        fill="white"
        opacity=".62"
      />
      {city ? (
        <g fill={c[2]}>
          {[36, 56, 27, 47, 62, 43, 31, 55, 33, 68, 43, 54, 38, 27, 62, 39, 51, 34, 66, 50, 20, 34].map(
            (h, i) => (
              <g
                key={i}
                transform={'translate(' + (i * 16 - 12) + ' ' + (88 - h) + ')'}
                opacity={i % 2 ? 0.26 : 0.44}
              >
                <path d={'M0 0h18v' + h + 'H0Z'} />
                <path d="M3 1v-4h9v4M8 1v-8" stroke={c[2]} />
                {[5, 12, 19, 26, 33].map((y) => (
                  <path key={y} d={'M3 ' + y + 'h4m3 0h4'} strokeWidth="2" stroke="#fff" opacity=".62" />
                ))}
              </g>
            ),
          )}
        </g>
      ) : (
        <>
          <path
            d="M0 54 44 24 62 35 73 31 114 57 172 40 188 48 215 34 241 57 282 24 320 51V98H0Z"
            fill={c[2]}
            opacity=".38"
          />
          <path d="m0 57 48-22 29 18 17-4 37 16 57-11 41 14 53-40 38 22v43H0Z" fill={c[2]} opacity=".46" />
          <path d="m215 79 62-44-19 23 13-3 15-18 34 27v38H0V58l29-9 51 29Z" fill={c[2]} opacity=".61" />
        </>
      )}
      <g fill={c[2]}>
        {[1, 7, 16, 27, 32, 45, 60, 258, 273, 279, 290, 302, 315].map((x, i) => (
          <g key={x} transform={'translate(' + x + ' 87) scale(' + (1 + (i % 4) * 0.34) + ')'}>
            {mountains ? <path d="M-5 0 -2-5H-4L0-17 4-5H2L5 0Z" /> : <path d="M-1 0v-3a5 5 0 1 1 2 0V0Z" />}
          </g>
        ))}
      </g>
      <path d="M0 84H320V126H0Z" fill={c[2]} opacity=".52" />
      <path d="M0 88H320V126H0Z" fill={c[0]} />
      <path d="M0 94H320M0 115H45m28 0h74m54 0h91" fill="none" stroke="#fff" strokeWidth="2" opacity=".65" />
      <ellipse cx="160" cy="104" rx="117" ry="5" fill="#243248" opacity=".14" />
      <ellipse cx="160" cy="105" rx="93" ry="2" fill="#202d48" opacity=".24" />
    </>
  )
}
export default function Vehicle({ type }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, ''),
    c = themes[type] || themes.suv
  const car = ['patrol', 'suv', 'sedan'].includes(type),
    truck = type === 'pickup',
    box = type === 'cargo',
    med = type === 'rescue',
    bus = type === 'bus',
    van = !car && !truck && !box
  const paint = 'url(#b' + id + ')',
    glass = 'url(#g' + id + ')'
  const scale = car ? 1.04 : 1
  const d = car
    ? 'M58 90 55 79 60 66 76 63 91 47Q94 44 113 44H167Q176 44 188 53L209 66 248 72 254 79 255 92 58 94Z'
    : truck
      ? 'M51 55H116L119 40Q121 37 128 37H176Q181 37 185 41L206 60 242 65Q254 67 256 76L257 91 52 92Z'
      : bus
        ? 'M48 88V32Q48 24 58 24H244Q254 24 256 35L261 72V94H48Z'
        : box
          ? 'M46 23H177V45H213Q222 46 224 52L239 72 252 76 255 91H46Z'
          : 'M58 92V35Q58 24 70 24H173Q181 24 185 30L204 59 241 66Q252 68 253 76V91Z'
  return (
    <svg className="vehicle" viewBox="0 0 320 122" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        {[
          ['s', c[0], c[1]],
          ['b', c[3], c[4]],
          ['g', '#55758e', '#142941'],
        ].map(([k, top, end]) => (
          <linearGradient key={k} id={k + id} x1="0" y1="0" x2={k === 'g' ? 0.4 : 0} y2="1">
            <stop offset="0" stopColor={top} />
            <stop offset=".5" stopColor={top} />
            <stop offset="1" stopColor={end} />
          </linearGradient>
        ))}
      </defs>
      <path fill={'url(#s' + id + ')'} d="M0 0H320V125H0Z" />
      <World
        c={c}
        mountains={truck || type === 'suv'}
        city={med || type === 'patrol' || type === 'service'}
      />
      {type === 'motorcycle' ? (
        <g>
          <Wheel x={113} />
          <Wheel x={205} />
          <path
            d="M113 92 151 86 169 66M205 92 178 38H165"
            fill="none"
            stroke="#263448"
            strokeWidth="6"
            strokeLinejoin="round"
          />
          <path d="M146 91 128 63H186L174 91Z" fill="#25394a" />
          <path d="M91 52 127 56 145 63 159 49 177 48 187 60 171 74 138 71 100 62Z" fill={paint} />
          <path d="M93 46 117 49 133 55H151L146 64H126L98 54Z" fill="#213145" />
          <path d="M178 35 196 39 199 54 189 57Z" fill="#263448" />
          <path d="M189 41 196 43 198 51H192Z" fill="#ffedb9" />
          <circle cx="157" cy="79" r="8" fill="#718095" />
          <path d="M107 81 147 91H170" stroke="#ced7de" strokeWidth="5" fill="none" />
          <path d="M187 79Q202 64 220 76" fill="none" stroke={c[3]} strokeWidth="5" />
        </g>
      ) : type === 'other' ? (
        <g fill={paint}>
          <path d="M98 78 106 52Q108 45 117 45H204Q212 45 214 52L222 78V96H98Z" />
          <path d="M110 67 116 51H204L210 67Z" fill="#edf4ff" />
          <rect x="103" y="92" width="15" height="13" rx="4" />
          <rect x="202" y="92" width="15" height="13" rx="4" />
          <path d="M107 78H125M195 78H213" stroke="#fff1cc" strokeWidth="6" />
          <path d="M137 79H183M137 85H183" stroke="#192b42" strokeWidth="3" />
        </g>
      ) : (
        <g
          transform={
            'translate(' + (160 - 154 * scale) + ' ' + (105 - 105 * scale) + ') scale(' + scale + ')'
          }
        >
          <path d="M56 75H251V95H56Z" fill="#18273c" />
          <path
            d={d}
            fill={paint}
            stroke="#27394a"
            strokeOpacity=".43"
            strokeWidth=".85"
            strokeLinejoin="round"
          />
          {truck && (
            <>
              <path fill="#132638" d="M50 54h65v4H50ZM115 55h2v34h-2Z" />
              <path
                fill={glass}
                stroke="#152743"
                strokeWidth="2"
                d="M123 43h25v17h-26ZM154 43h24l20 17h-44Z"
              />
              <path d="M150 63v25M198 62v26M67 62h39" stroke="#102b47" fill="none" opacity=".7" />
              <path d="M123 66h7m26 0h7M196 40" stroke="#a7bed3" strokeWidth="2" />
              <path d="m125 44 11 0-11 15h-2ZM159 44h13l-12 15h-5Z" fill="#fff" opacity=".12" />
            </>
          )}
          {car && (
            <>
              <path
                d="M84 64 97 49Q99 48 108 48H165L171 50 195 65Z"
                fill={glass}
                stroke="#1d2e42"
                strokeWidth="2"
              />
              <path d="M118 47v17M148 47l-2 18" stroke="#142840" strokeWidth="4" />
              <path d="m101 50 11-1-13 14H90ZM157 50h8l10 7-6 7h-21Z" opacity=".2" fill="white" />
              <path
                d="M112 65 101 71 116 90M146 66v25M190 65v22"
                opacity=".66"
                stroke="#657285"
                fill="none"
              />
              {type === 'patrol' && (
                <>
                  <path d="M55 73 253 76V87H56Z" fill="#183160" />
                  <path d="M110 70h85l-7 18h-75Z" fill="#214889" />
                  <text
                    x="151"
                    y="83"
                    fontSize="10"
                    fontWeight="900"
                    textAnchor="middle"
                    fill="#fff"
                    letterSpacing="1.6"
                  >
                    POLICÍA
                  </text>
                </>
              )}
            </>
          )}
          {van && (
            <>
              {bus ? (
                <>
                  {[58, 91, 124, 157, 190, 223].map((x) => (
                    <rect key={x} x={x} y="31" width="28" height="27" rx="2" fill={glass} />
                  ))}
                </>
              ) : (
                <>
                  <path d="M157 39H181L196 59H157Z" fill={glass} stroke="#24374b" strokeWidth="2" />
                  <path d="M163 40h10l-11 18h-4Z" fill="white" opacity=".16" />
                  <path d="M152 34v52M199 62v25" stroke="#304665" opacity=".55" />
                </>
              )}
              {type === 'van' && (
                <>
                  {[66, 95, 124].map((x) => (
                    <path
                      key={x}
                      d={'M' + x + ' 37h26v22h-26Z'}
                      fill={glass}
                      stroke="#273644"
                      strokeWidth="2"
                    />
                  ))}
                  <path d="M60 76h188v4H60Z" fill="#233751" />
                </>
              )}
              {med && (
                <>
                  <path d="M58 65H239L251 70H58Z" fill="#e1333b" />
                  <path d="M59 72H252V76H59Z" fill="#f26c47" />
                  <path d="M97 33h10v9h9v10h-9v9H97v-9h-9V42h9Z" fill="#e63840" />
                  <rect x="64" y="27" width="13" height="4" rx="1" fill="#ea3d43" />
                  <path d="M73 81h66" stroke="#bfcdd6" strokeWidth="2" />
                </>
              )}
              {type === 'service' && <path d="M58 72h80l18-25h-22l-10 15H58Z" fill={c[5]} />}
            </>
          )}
          {box && (
            <>
              <path d="M47 23H178V84H47Z" fill="#edf4f6" stroke="#718c9d" />
              {Array.from({ length: 18 }, (_, i) => (
                <path key={i} d={'M' + (52 + i * 7) + ' 26v55'} stroke="#c6d2de" strokeWidth="2" />
              ))}
              <path d="M186 50h30l14 21h-44Z" fill={glass} />
            </>
          )}
          {(type === 'patrol' || med) && (
            <g transform={'translate(' + (med ? 161 : 140) + ' ' + (med ? 24 : 44) + ')'}>
              <path d="M-14 0v-3h28v3" fill="#152942" />
              <path d="M-12-3v-4H0v4" fill="#ff4744" />
              <path d="M0-3v-4h12v4" fill="#317dff" />
            </g>
          )}
          <path
            d={'M' + (truck ? 51 : car ? 57 : box ? 46 : bus ? 47 : 57) + ' 87h202v6H56Z'}
            fill="#22344a"
          />
          <path d="M111 89h86" stroke="#acbed5" strokeWidth="1.5" />
          <path d="M238 73h13l2 6h-11Z" fill="#fff7cf" />
          <rect x={truck ? 51 : 57} y="68" width="5" height="13" rx="1" fill="#d33136" />
          <rect
            x={car ? 183 : bus ? 233 : box ? 220 : 192}
            y={car ? 60 : truck ? 55 : 51}
            width="10"
            height="6"
            rx="2"
            fill="#1b3044"
          />
          <path
            d="M65 90a19 19 0 0 1 38 0m99 0a19 19 0 0 1 38 0"
            stroke="#1a293f"
            strokeWidth="3.5"
            fill="#142132"
          />
          <Wheel x={84} />
          <Wheel x={221} />
        </g>
      )}
    </svg>
  )
}
