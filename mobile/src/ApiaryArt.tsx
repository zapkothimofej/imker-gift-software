import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";
import { memo } from "react";

const bark = "#49351e";
export const ApiaryArt = memo(function ApiaryArt({ width }: { width: number }) {
  return (
    <Svg
      width={width}
      height={width * 0.8}
      viewBox="0 0 170 136"
      accessible={false}
    >
      <Circle cx="97" cy="68" r="55" fill="#ffedbc" />
      <Ellipse cx="91" cy="121" rx="70" ry="5" fill="#e1dec7" />
      <G strokeLinecap="round" strokeLinejoin="round">
        <Path
          d="M37 118Q12 103 20 85Q38 93 37 118 M42 118Q26 86 43 70Q55 85 42 118 M128 118Q122 77 142 68Q145 87 128 118 M140 119Q140 94 163 90Q161 111 140 119"
          fill="#99a573"
        />
        <Path
          d="M36 118L24 94 M42 118L43 81 M129 117L139 80 M139 119L156 98"
          fill="none"
          stroke="#667549"
          strokeWidth="1.5"
        />
        <G stroke={bark} strokeWidth="2.4">
          <Path
            d="M64 101L62 119H70L73 102M111 101L114 119H122L120 101"
            fill="#906039"
          />
          <Rect x="57" y="46" width="70" height="58" rx="3" fill="#ffca4e" />
          <Path d="M58 48H126V102H114V56H58Z" fill="#eca036" stroke="none" />
          <Path d="M57 67H127M57 86H127" />
          <Path d="M52 48L90 24Q92 23 94 24L132 48Z" fill="#fff9e0" />
          <Path
            d="M49 44L89 19Q92 17 95 19L135 44L131 51L92 27L53 51Z"
            fill="#b26a38"
          />
          <Path d="M84 58H100M84 77H100" strokeWidth="4" />
          <Path d="M77 101V97Q77 94 81 94H103Q107 94 107 97V101" fill={bark} />
          <Rect x="51" y="102" width="82" height="7" rx="2" fill="#ca8742" />
        </G>
        <Path
          d="M64 55H73M66 60H70M103 82H109M65 91H72M119 71H123"
          stroke="#d68c23"
          strokeWidth="1.7"
        />
        <Path
          d="M27 120Q16 117 11 109Q25 108 31 117Q27 98 32 98Q42 102 41 117Q48 102 58 105L49 120M126 120Q119 113 128 111L135 117Q134 95 144 98L142 118Q155 107 159 113L151 120"
          fill="#63784a"
        />
        {[
          [19, 97],
          [46, 108],
          [151, 87],
          [135, 108],
        ].map(([x, y]) => (
          <G key={x}>
            <Path
              d={`M${x} ${y}q4 8 3 ${120 - y}`}
              fill="none"
              stroke="#596b40"
              strokeWidth="1.7"
            />
            {[0, 60, 120].map((a) => (
              <Ellipse
                key={a}
                cx={x}
                cy={y}
                rx={2.6}
                ry={7}
                fill="#fffefa"
                rotation={a}
                origin={x + "," + y}
              />
            ))}
            <Circle cx={x} cy={y} r={3} fill="#efaa27" />
          </G>
        ))}
        <Path
          d="M3 63C31 71 35 45 21 49C8 53 24 68 41 39"
          stroke="#826841"
          strokeWidth="1.6"
          strokeDasharray="3 5"
          fill="none"
        />
        <G
          transform="translate(46 30) rotate(-23)"
          stroke={bark}
          strokeWidth="1.8"
        >
          <Path d="M-3 -4C-19 -14 -3 -22 0 -7C4 -23 17 -13 3 -4" fill="white" />
          <Ellipse rx="10" ry="6.8" fill="#ffbd2f" />
          <Path d="M-5 -5Q-2 0 -5 5M1 -6Q4 0 1 6" fill="none" strokeWidth="3" />
          <Circle cx={9} cy={0} r={4.2} fill={bark} />
        </G>
        <Path
          d="M140 26v9m-4.5-4.5h9M19 18v6m-3-3h6"
          stroke="#e9a426"
          strokeWidth="2"
        />
      </G>
    </Svg>
  );
});
