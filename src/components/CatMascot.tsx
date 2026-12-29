import { memo, useId } from 'react';
import type { Coat } from '../../server/saveSchema';
import { INK } from './art';

export type CatMood =
  | 'idle'
  | 'excited'
  | 'loop'
  | 'happy'
  | 'worried'
  | 'victory'
  | 'boss'
  | 'sad';

interface CoatStyle {
  name: string;
  base: string;
  paw: string;
  inner: string;
}

export const COAT_STYLES: Record<Coat, CoatStyle> = {
  tuxedo: { name: 'Tuxedo', base: '#4b4550', paw: '#fffdf8', inner: '#f7a8b8' },
  tabby: { name: 'Tabby', base: '#c2a98b', paw: '#c2a98b', inner: '#f7b8b0' },
  calico: { name: 'Calico', base: '#fffaf0', paw: '#fffaf0', inner: '#f7b8b0' },
  ginger: { name: 'Ginger', base: '#f9a95a', paw: '#fff1dc', inner: '#ffd0c2' },
  snowball: { name: 'Snowball', base: '#ffffff', paw: '#ffffff', inner: '#ffc4d0' },
};

const HEAD = 'M100 34 C140 34 162 58 162 88 C162 118 136 134 100 134 C64 134 38 118 38 88 C38 58 60 34 100 34Z';
const EAR_LEFT = 'M44 72 C36 48 36 26 42 14 C56 18 72 30 80 42Z';
const EAR_RIGHT = 'M156 72 C164 48 164 26 158 14 C144 18 128 30 120 42Z';

const ink = {
  stroke: INK,
  strokeWidth: 5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/** Fur markings, clipped to the head outline. */
function Markings({ coat }: { coat: Coat }) {
  switch (coat) {
    case 'tuxedo':
      return (
        <path
          d="M100 58 C106 78 116 84 132 92 C150 104 140 140 100 140 C60 140 50 104 68 92 C84 84 94 78 100 58Z"
          fill="#fffdf8"
        />
      );
    case 'tabby':
      return (
        <>
          <path d="M100 96 C124 94 138 108 134 140 L66 140 C62 108 76 94 100 96Z" fill="#f3e6d2" />
          <path
            d="M100 32 L100 58 M84 32 L87 54 M116 32 L113 54 M34 84 L54 88 M36 100 L54 100 M166 84 L146 88 M164 100 L146 100"
            stroke="#7d6248"
            strokeWidth="8"
            strokeLinecap="round"
          />
        </>
      );
    case 'calico':
      return (
        <>
          <path d="M30 30 L92 30 C96 54 84 82 60 86 C46 88 36 84 30 80Z" fill="#f4a259" />
          <path d="M122 30 L170 30 L170 92 C150 92 128 72 122 30Z" fill="#5a5058" />
        </>
      );
    case 'ginger':
      return (
        <>
          <path d="M100 96 C124 94 138 108 134 140 L66 140 C62 108 76 94 100 96Z" fill="#fff1dc" />
          <path
            d="M100 32 L100 56 M85 32 L88 50 M115 32 L112 50 M34 88 L52 91 M166 88 L148 91"
            stroke="#d9762b"
            strokeWidth="7"
            strokeLinecap="round"
          />
        </>
      );
    case 'snowball':
      return <path d="M36 112 C60 130 140 130 164 112 L164 140 L36 140Z" fill="#e8eef6" />;
  }
}

function Eyes({ mood }: { mood: CatMood }) {
  if (mood === 'happy' || mood === 'victory') {
    return <path d="M63 88 Q73 74 83 88 M117 88 Q127 74 137 88" fill="none" {...ink} strokeWidth={6} />;
  }
  if (mood === 'loop') {
    const star = 'M0 -15 L4.5 -5 L15 -4 L7 3.5 L9.5 14 L0 8 L-9.5 14 L-7 3.5 L-15 -4 L-4.5 -5Z';
    return (
      <g fill="#ffd84f" {...ink} strokeWidth={3.5}>
        <path className="cat-star" d={star} transform="translate(73 84)" />
        <path className="cat-star" d={star} transform="translate(127 84)" />
      </g>
    );
  }
  const big = mood === 'excited' || mood === 'worried';
  const pupil = { idle: 6.5, excited: 9.5, worried: 3.6, boss: 5.5, sad: 7 }[mood];
  const look = mood === 'boss' ? 3 : 0;
  const drop = mood === 'sad' ? 3 : mood === 'excited' ? 4 : 1;
  return (
    <>
      <g className="cat-eyes">
        {[73, 127].map((x) => (
          <g key={x}>
            <ellipse cx={x} cy="84" rx={big ? 13.5 : 11.5} ry={big ? 15 : 13} fill="#fffef6" {...ink} strokeWidth={4} />
            <ellipse cx={x + look} cy={84 + drop} rx={pupil} ry={pupil * 1.2} fill={INK} />
            <circle cx={x + look - pupil * 0.35} cy={84 + drop - pupil * 0.5} r={pupil * 0.36} fill="#fff" />
          </g>
        ))}
      </g>
      {mood === 'boss' && (
        <path d="M58 66 L86 75 M142 66 L114 75" fill="none" {...ink} strokeWidth={7} />
      )}
      {(mood === 'worried' || mood === 'sad') && (
        <path d="M59 69 L80 61 M141 69 L120 61" fill="none" {...ink} />
      )}
    </>
  );
}

function Mouth({ mood }: { mood: CatMood }) {
  const smile = 'M84 111 Q92 119 100 110 Q108 119 116 111';
  switch (mood) {
    case 'excited':
    case 'loop':
    case 'victory':
      return (
        <>
          <path d="M87 110 Q100 116 113 110 C114 128 107 132 100 132 C93 132 86 128 87 110Z" fill="#a83b4c" {...ink} strokeWidth={4} />
          <path d="M93 126 Q100 119 107 126 Q104 131 100 131 Q96 131 93 126Z" fill="#ff9fae" />
        </>
      );
    case 'worried':
      return <path d="M86 116 Q91 110 96 116 Q101 122 106 116 Q110 111 115 116" fill="none" {...ink} strokeWidth={4} />;
    case 'sad':
      return <path d="M88 119 Q100 108 112 119" fill="none" {...ink} strokeWidth={4} />;
    case 'boss':
      return <path d="M86 112 Q104 122 118 107" fill="none" {...ink} strokeWidth={4.5} />;
    default:
      return <path d={smile} fill="none" {...ink} strokeWidth={4} />;
  }
}

interface Props {
  coat: Coat;
  mood?: CatMood;
  /** Shows only the head, for avatars. */
  portrait?: boolean;
}

export const CatMascot = memo(function CatMascot({ coat, mood = 'idle', portrait = false }: Props) {
  const style = COAT_STYLES[coat];
  const clip = useId();
  const ears = coat === 'calico' ? ['#f4a259', '#5a5058'] : [style.base, style.base];
  const cheer = mood === 'victory';
  return (
    <svg
      viewBox={portrait ? '28 4 144 136' : '0 0 200 160'}
      className={`cat cat-${mood}`}
      aria-hidden="true"
    >
      {!portrait && (
        <path
          className="cat-tail"
          d="M150 152 C186 152 194 128 184 108 C178 96 184 84 193 88"
          fill="none"
          stroke={INK}
          strokeWidth="23"
          strokeLinecap="round"
        />
      )}
      {!portrait && (
        <path
          className="cat-tail"
          d="M150 152 C186 152 194 128 184 108 C178 96 184 84 193 88"
          fill="none"
          stroke={ears[1]}
          strokeWidth="13"
          strokeLinecap="round"
        />
      )}
      <g className="cat-head">
        <path className="cat-ear cat-ear-left" d={EAR_LEFT} fill={ears[0]} {...ink} />
        <path className="cat-ear cat-ear-right" d={EAR_RIGHT} fill={ears[1]} {...ink} />
        <path d="M50 56 C46 42 46 32 48 25 C57 29 65 36 70 43Z" fill={style.inner} />
        <path d="M150 56 C154 42 154 32 152 25 C143 29 135 36 130 43Z" fill={style.inner} />
        <clipPath id={clip}>
          <path d={HEAD} />
        </clipPath>
        <path d={HEAD} fill={style.base} />
        <g clipPath={`url(#${clip})`}>
          <Markings coat={coat} />
        </g>
        <path d={HEAD} fill="none" {...ink} />
        <ellipse cx="57" cy="106" rx="9" ry="6" fill="#ff9d94" opacity=".7" />
        <ellipse cx="143" cy="106" rx="9" ry="6" fill="#ff9d94" opacity=".7" />
        <Eyes mood={mood} />
        <path d="M93 99 Q100 96 107 99 Q105 107 100 108 Q95 107 93 99Z" fill="#f2788c" {...ink} strokeWidth={3} />
        <Mouth mood={mood} />
        <path
          d="M46 100 L20 94 M46 109 L20 112 M154 100 L180 94 M154 109 L180 112"
          fill="none"
          stroke={coat === 'tuxedo' ? '#8d8590' : INK}
          strokeWidth="3"
          strokeLinecap="round"
        />
        {mood === 'worried' && (
          <path className="cat-sweat" d="M160 44 C168 56 170 62 164 67 C156 71 150 64 154 56Z" fill="#8fd6ff" {...ink} strokeWidth={3} />
        )}
      </g>
      {!portrait && (
        <g className={cheer ? 'cat-paws-up' : 'cat-paws'}>
          {[60, 140].map((x) => (
            <g key={x} transform={cheer ? `translate(${x === 60 ? -34 : 34} -50)` : undefined}>
              <path
                d={`M${x - 18} 162 C${x - 21} 134 ${x - 12} 126 ${x} 126 C${x + 12} 126 ${x + 21} 134 ${x + 18} 162Z`}
                fill={style.paw}
                {...ink}
              />
              <path d={`M${x - 6} 131 L${x - 6} 142 M${x + 6} 131 L${x + 6} 142`} {...ink} strokeWidth={3.5} />
            </g>
          ))}
        </g>
      )}
    </svg>
  );
});
