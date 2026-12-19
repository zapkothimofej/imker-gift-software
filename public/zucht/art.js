const gear =
  '<svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M10 2h4l.7 2.6 2 .9 2.5-1.1 2.1 3.6-2 1.8v4.3l2 1.9-2.1 3.6-2.5-1.1-2 .9L14 22h-4l-.7-2.6-2-.9-2.5 1.1L2.7 16l2-1.9V9.8L2.7 8l2.1-3.6 2.5 1.1 2-.9Z"/><circle cx="12" cy="12" r="3.5"/></svg>';
const art =
  '<svg class="art" viewBox="0 0 220 145" fill="none"><ellipse cx="110" cy="128" rx="76" ry="6" fill="#ece6d8"/><g transform="rotate(-6 110 75)" stroke="#623c18" stroke-linejoin="round" stroke-width="2"><rect x="39" y="46" width="142" height="71" rx="4" fill="#f3bc63"/><rect x="48" y="51" width="124" height="57" fill="#fff5db"/><rect x="29" y="40" width="162" height="12" rx="3" fill="#ffdb8d"/><path d="M48 65h124v6H48z" fill="#f3bc63"/>' +
  Array.from(
    { length: 5 },
    (_, i) =>
      '<g transform="translate(' +
      (56 + 24 * i) +
      ' 71)"><path d="M0 0h12v10q-1 14-6 14T0 10Z" fill="#ffc044"/><path d="M-1 0h14v5H-1z" fill="#ba7228"/><path d="M3 9v5" stroke="#fff4b9"/></g>',
  ).join("") +
  '</g><image href="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9Ii01MCAtNTAgMTAwIDEwMCI+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMCAtOSkiPgogICAgICAgICAgICAgIDxnIHN0cm9rZT0iIzU2MmUxNiIgc3Ryb2tlLXdpZHRoPSIyLjciPgogICAgICAgICAgICAgICAgPHBhdGgKICAgICAgICAgICAgICAgICAgdHJhbnNmb3JtPSJyb3RhdGUoMTUpIgogICAgICAgICAgICAgICAgICBkPSJNMCAwQy0xNCAtNyAtMTkgLTM2IC0zIC0zNkMxMyAtMzYgMTQgLTE0IDAgMFoiCiAgICAgICAgICAgICAgICAgIGZpbGw9IiNmZmYxYzgiCiAgICAgICAgICAgICAgICAvPgogICAgICAgICAgICAgICAgPHBhdGgKICAgICAgICAgICAgICAgICAgdHJhbnNmb3JtPSJyb3RhdGUoLTQzKSIKICAgICAgICAgICAgICAgICAgZD0iTTAgMEMtMTQgLTcgLTE5IC0zNiAtMyAtMzZDMTMgLTM2IDE0IC0xNCAwIDBaIgogICAgICAgICAgICAgICAgICBmaWxsPSIjZmZmYmVlIgogICAgICAgICAgICAgICAgLz4KICAgICAgICAgICAgICA8L2c+CiAgICAgICAgICAgIDwvZz4KICAgICAgICAgICAgICA8ZGVmcz4KICAgICAgICAgICAgICAgIDxsaW5lYXJHcmFkaWVudCBpZD0iZ29sZCIgeDE9IjI1JSIgeDI9IjcwJSIgeTE9IjAlIiB5Mj0iMTAwJSI+CiAgICAgICAgICAgICAgICAgIDxzdG9wIG9mZnNldD0iMCIgc3RvcC1jb2xvcj0iI2ZmYjYyOCIgLz4KICAgICAgICAgICAgICAgICAgPHN0b3Agb2Zmc2V0PSI2MiUiIHN0b3AtY29sb3I9IiNmMzk4MTgiIC8+CiAgICAgICAgICAgICAgICAgIDxzdG9wIG9mZnNldD0iMSIgc3RvcC1jb2xvcj0iI2RmNzQwYyIgLz4KICAgICAgICAgICAgICAgIDwvbGluZWFyR3JhZGllbnQ+CiAgICAgICAgICAgICAgPC9kZWZzPgoKICAgICAgICAgICAgICA8ZyBmaWxsPSIjNTYyZTE2IiB0cmFuc2Zvcm09InRyYW5zbGF0ZSgyIC0xKSI+CiAgICAgICAgICAgICAgICA8cGF0aCBkPSJNLTI2IC00TC0zOSAxIC0yNSA2WiIgLz4KICAgICAgICAgICAgICAgIDxyZWN0IHg9Ii0zMiIgeT0iLTE2IiB3aWR0aD0iNTciIGhlaWdodD0iMzQiIHJ4PSIxNyIgLz4KICAgICAgICAgICAgICAgIDxwYXRoCiAgICAgICAgICAgICAgICAgIGZpbGw9InVybCgjZ29sZCkiCiAgICAgICAgICAgICAgICAgIGQ9Ik0tMTggLTEzUS0yNiAxIC0xOCAxNVEtMzQgMTEgLTI4IC01US0yNSAtMTEgLTE4IC0xM1pNLTEwIC0xM0gtMVEtOCAxIC0xIDE1SC0xMFEtMTggMSAtMTAgLTEzWk03IC0xM0gxMEExNCAxNCAwIDAgMSAxMCAxNUg3UTAgMSA3IC0xM1oiCiAgICAgICAgICAgICAgICAvPgogICAgICAgICAgICAgICAgPGNpcmNsZSBjeD0iMjMiIGN5PSItMiIgcj0iMTMiIGZpbGw9IiM1NjJlMTYiIC8+CiAgICAgICAgICAgICAgICA8Y2lyY2xlIGN4PSIyNyIgY3k9Ii01IiByPSIyLjUiIGZpbGw9IiNmZmY5ZGUiIC8+CiAgICAgICAgICAgICAgICA8cGF0aAogICAgICAgICAgICAgICAgICBkPSJNMTkgLTEyUTE3IC0yMiAyMiAtMjVNMjYgLTEyUTI5IC0yMCAzNiAtMjAiCiAgICAgICAgICAgICAgICAgIHN0cm9rZT0iIzU2MmUxNiIKICAgICAgICAgICAgICAgICAgc3Ryb2tlLXdpZHRoPSIyLjYiCiAgICAgICAgICAgICAgICAgIGZpbGw9Im5vbmUiCiAgICAgICAgICAgICAgICAgIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIKICAgICAgICAgICAgICAgIC8+CiAgICAgICAgICAgICAgICA8ZyBmaWxsPSIjNTYyZTE2Ij4KICAgICAgICAgICAgICAgICAgPGNpcmNsZSBjeD0iMjIiIGN5PSItMjUiIHI9IjIuNCIgLz4KICAgICAgICAgICAgICAgICAgPGNpcmNsZSBjeD0iMzYiIGN5PSItMjAiIHI9IjIuNCIgLz4KICAgICAgICAgICAgICAgIDwvZz4KICAgICAgICAgICAgICA8L2c+CiAgICAgICAgICAgIDwvc3ZnPg==" width="61" height="61" x="143" y="1"/><path d="M81 22Q95 9 105 15T100 25Q92 20 112 18T143 21" stroke="#916d43" stroke-dasharray="3 4" stroke-linecap="round" stroke-width="1.6"/></svg>';
const flower = (x, y, k) =>
  `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 0Q-5 25 4 55" stroke="#859461" fill="none" stroke-width="2"/><path fill="#94a470" d="M0 37Q-24 34-23 16Q-5 19 0 37M-2 27Q4 5 17 9Q14 24-2 27"/>${Array.from({ length: 7 }, (_, i) => '<ellipse rx="4" ry="8" cy="-7" fill="#fffdf5" transform="rotate(' + (i * 360) / 7 + ')"/>').join("")}<circle r="5" fill="#eaa634"/></g>`;
const scene = `<svg viewBox="0 0 349 355" width="100%" aria-hidden="true">
<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#faf7ef"/><stop offset="1" stop-color="#ffe8b0"/></linearGradient><clipPath id="edge"><path d="M4 232C-4 129 60 43 159 32C255 15 335 85 344 180Q364 291 281 311C209 335 22 331 4 232"/></clipPath></defs>
<g clip-path="url(#edge)">
<rect width="349" height="344" fill="url(#sky)"/>
<circle cx="170" cy="158" r="115" fill="#ffedbd"/><circle cx="170" cy="158" r="94" fill="#ffde8c"/>
<path fill="#fffcf2" d="M0 113h105q0-12-19-11C77 76 48 78 43 97Q17 85 0 113M241 144h120v-20q-30-10-44 4Q285 100 269 134Q248 130 241 144"/>
<path fill="#e7d6a0" d="M0 179Q80 166 221 239H0"/>
<path fill="#c6cb96" d="M0 231Q117 249 228 198T370 186V345H0"/>
<path fill="#adb681" d="M0 265Q272 169 360 245V345H0"/>
<path fill="#e2e2ad" d="M0 221Q114 198 365 286V352H0"/>
<path fill="#cbd198" d="M0 264Q131 282 352 227V360H0"/>
<ellipse cx="176" cy="269" rx="109" ry="10" fill="#879360" opacity=".35"/>
${art.replace('class="art"', 'width="322" height="212" x="13" y="82"').replace(/<ellipse[^>]+\/>/, "")}
<path fill="#a4b67b" d="M0 273Q48 282 94 322H0M244 334Q290 274 357 270V354H253"/>
${[
  [27, 236, 0.83],
  [57, 261, 1],
  [83, 293, 0.7],
  [311, 251, 1.15],
  [282, 278, 0.76],
  [336, 217, 0.68],
  [13, 281, 0.65],
  [256, 301, 0.58],
]
  .map((a) => flower(...a))
  .join("")}
</g><g stroke="#c58f28" stroke-width="2" stroke-linecap="round"><path d="M62 145h10m-5-5v10M205 73h12m-6-6v12M289 174h8m-4-4v8"/></g></svg>`;
const symbol = (i) =>
  '<svg class="picture" viewBox="0 0 52 52" stroke="#67431e" stroke-width="1.9" fill="#ffce6b" stroke-linecap="round" stroke-linejoin="round"><circle cx="26" cy="26" r="26" stroke="none" fill="#fff1cd"/>' +
  [
    '<path d="M12 27h19l-2 9q-7 9-15 0z"/><path d="M11 26h21v4H11z" fill="#efac49"/><path d="M39 10 24 24q-7 1-4-4l4 1 12-14z" fill="#fffefa"/><path d="m31 12 4 3"/>',
    '<path d="M14 24h24v14H14zM10 24l16-12 16 12z"/><path d="M13 30h26M20 38v-4h12v4" fill="#fffefa"/><path d="M9 39h34"/>',
    '<path d="m12 18 14-6 14 6-14 6z"/><path d="M12 18v15l14 7 14-7V18l-14 6z" fill="#ffdf92"/><path d="M26 24v16M20 15l13 6v6M16 28l5 2"/>',
  ][i] +
  "</svg>";
const frame =
  '<svg class="picture" viewBox="0 0 80 80" fill="#ffce6b" stroke="#67431e" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><circle cx="40" cy="40" r="40" fill="#fff1cd" stroke="none"/><path d="M17 33v28h46V33h-5v23H22V33z"/><path d="M13 28h54v6H13z"/><path d="M26 34v9q4 10 8 0v-9m2 0v9q4 10 8 0v-9m2 0v9q4 10 8 0v-9"/><path d="M40 11v12m-5-5 5 5 5-5" fill="none"/></svg>';
export { gear, scene, art, symbol, frame };
