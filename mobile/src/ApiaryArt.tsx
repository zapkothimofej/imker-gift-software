import { memo } from "react";
import { SvgXml } from "react-native-svg";

const hive = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 170 136">
<defs>
<linearGradient id="linde" x1="0" y1="0" x2=".15" y2="1"><stop stop-color="#ffe2a0"/><stop offset="1" stop-color="#efb35d"/></linearGradient>
<linearGradient id="zink" x2=".3" y2="1"><stop stop-color="#e2e2d6"/><stop offset="1" stop-color="#b7c1b6"/></linearGradient>
</defs>
<ellipse cx="85" cy="118" rx="63" ry="6" fill="#dddccc"/>
<g fill="#889464"><path d="M37 114Q16 110 15 98Q27 99 32 107Q23 88 30 81Q39 92 37 114M125 117Q129 90 140 86Q141 99 134 107Q144 95 153 97Q148 111 125 117"/></g>
<g stroke="#59402a" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.85">
<path fill="#95643b" d="M42 96H52L51 111H42ZM58 103H70V118H58ZM115 103H127V118H115Z"/>
<path fill="#b77a40" d="M35 90L54 99H132V108H54L35 99Z"/>
<path fill="#d29549" d="M39 28L55 35V99L39 91Z"/>
<path fill="url(#linde)" d="M55 35H129V65H55ZM55 65H129V97H55Z"/>
<path d="M39 58L55 65" fill="none"/>
<path d="M56 36H128V42H56ZM56 66H128V68H56Z" fill="#905421" opacity=".23" stroke="none"/>
<path d="M57 69H127M57 94H127" stroke="#ffe19c" stroke-width="1.4"/>
<path d="M80 49H104Q104 55 98 55H86Q80 55 80 49ZM80 78H104Q104 84 98 84H86Q80 84 80 78Z" fill="#aa6b31" stroke="#975c29" stroke-width="1"/>
<path d="M81 50H103M81 79H103" stroke="#75421f" stroke-width="2"/>
<path fill="#a5afa4" d="M33 21L52 29H135V38H52L33 30Z"/>
<path fill="url(#zink)" d="M33 21H115L135 29H52Z"/>
<path d="M52 29V38" stroke-width="1.4"/>
<path d="M54 31H132" stroke="#dce1d7" stroke-width="1.4"/>
<path d="M55 96H129V102H55Z" fill="#d89a4e"/>
<rect x="69" y="95" width="46" height="6" rx="1" fill="#372719" stroke="none"/>
<path d="M64 101H120L127 107H57Z" fill="#ffda89" stroke-width="1.5"/>
</g>
<path d="M21 117Q25 108 37 114Q32 102 37 100Q44 104 45 115Q50 108 56 113L51 118ZM122 119Q127 108 135 113Q138 103 145 104Q145 113 137 118Z" fill="#68784c"/>
</svg>
`;

// Centre of the entrance in the illustration's 170 × 136 viewBox.
export const entrance = { x: 92 / 170, y: 98 / 136 };

export const ApiaryArt = memo(function ApiaryArt({ width }: { width: number }) {
  return (
    <SvgXml xml={hive} width={width} height={width * 0.8} accessible={false} />
  );
});
