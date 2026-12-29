import { memo, type ReactNode } from 'react';
import type { BoosterKind, DropKind, Piece, TreatColor } from '../engine/types';

/** All artwork is original and drawn on a 100×100 grid with the same bold ink outline. */
export const INK = '#1f1b18';

export interface TreatStyle {
  name: string;
  fill: string;
  light: string;
  dark: string;
}

export const TREATS: Record<TreatColor, TreatStyle> = {
  0: { name: 'Fish Biscuit', fill: '#ff7f73', light: '#ffb3a8', dark: '#dd5148' },
  1: { name: 'Cheese Puff', fill: '#ffd84f', light: '#fff0a6', dark: '#e0a41f' },
  2: { name: 'Catnip Leaf', fill: '#74d69b', light: '#b9f0cb', dark: '#35a167' },
  3: { name: 'Berry Drop', fill: '#6fc0f7', light: '#bfe5ff', dark: '#2f86c9' },
  4: { name: 'Yarn Bite', fill: '#b697f2', light: '#dccbff', dark: '#7f58cc' },
  5: { name: 'Shrimp Crunch', fill: '#ffac5e', light: '#ffd7a8', dark: '#e07a26' },
};

export const RAINBOW = ['#ff7f73', '#ffac5e', '#ffd84f', '#74d69b', '#6fc0f7', '#b697f2'];

const line = {
  stroke: INK,
  strokeWidth: 5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;
const thin = { ...line, strokeWidth: 3.5, fill: 'none' } as const;

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 100 100" className="art" aria-hidden="true">
      {children}
    </svg>
  );
}

function FishBiscuit({ s }: { s: TreatStyle }) {
  return (
    <>
      <path
        d="M66 50 C74 40 84 30 91 29 C94 38 90 45 87 50 C90 55 94 63 91 71 C84 70 74 60 66 50Z"
        fill={s.dark}
        {...line}
      />
      <path
        d="M8 51 C15 28 34 19 50 23 C64 27 73 39 75 50 C72 63 62 74 48 77 C32 79 14 71 8 51Z"
        fill={s.fill}
        {...line}
      />
      <path d="M20 41 C27 32 38 28 48 30" stroke={s.light} strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M41 35 C48 45 48 57 41 67" {...thin} />
      <circle cx="26" cy="47" r="4.6" fill={INK} />
      <path d="M18 60 Q23 65 29 62" {...thin} />
      <circle cx="58" cy="43" r="2.8" fill={INK} />
      <circle cx="63" cy="54" r="2.8" fill={INK} />
      <circle cx="54" cy="61" r="2.8" fill={INK} />
    </>
  );
}

function CheesePuff({ s }: { s: TreatStyle }) {
  return (
    <>
      <path
        d="M10 60 C9 53 13 50 19 47 L60 19 C74 15 89 28 91 44 L91 72 C91 80 86 83 80 83 L20 83 C13 83 10 79 10 73Z"
        fill={s.fill}
        {...line}
      />
      <path d="M13 53 C38 56 66 53 90 45" {...thin} strokeWidth={4} />
      <path d="M34 45 L60 27 C67 25 73 28 78 33" stroke={s.light} strokeWidth="6" strokeLinecap="round" fill="none" />
      <ellipse cx="33" cy="69" rx="8" ry="6.5" fill={s.dark} {...line} strokeWidth={3.5} />
      <ellipse cx="60" cy="64" rx="5.5" ry="4.5" fill={s.dark} {...line} strokeWidth={3.5} />
      <ellipse cx="76" cy="73" rx="6.5" ry="5.5" fill={s.dark} {...line} strokeWidth={3.5} />
    </>
  );
}

function CatnipLeaf({ s }: { s: TreatStyle }) {
  return (
    <>
      <path d="M50 72 C50 82 47 89 40 93" {...line} fill="none" strokeWidth={6} />
      <path
        d="M50 6 C61 15 65 26 62 37 C72 29 85 29 94 37 C91 49 83 57 72 58 C76 63 76 69 73 75 C64 77 56 75 50 70 C44 75 36 77 27 75 C24 69 24 63 28 58 C17 57 9 49 6 37 C15 29 28 29 38 37 C35 26 39 15 50 6Z"
        fill={s.fill}
        {...line}
      />
      <path d="M46 20 C43 26 43 31 44 36" stroke={s.light} strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M50 24 L50 70 M50 55 L77 42 M50 55 L23 42" {...thin} />
    </>
  );
}

function BerryDrop({ s }: { s: TreatStyle }) {
  return (
    <>
      <path
        d="M50 94 C27 94 13 78 13 60 C13 42 31 28 50 24 C69 28 87 42 87 60 C87 78 73 94 50 94Z"
        fill={s.fill}
        {...line}
      />
      <path d="M25 63 C24 53 30 45 38 41" stroke={s.light} strokeWidth="7" strokeLinecap="round" fill="none" />
      <path
        d="M50 38 L42 29 L28 30 L35 19 L30 8 L43 12 L50 4 L57 12 L70 8 L65 19 L72 30 L58 29Z"
        fill="#74d69b"
        {...line}
        strokeWidth={4.5}
      />
      <path d="M41 66 Q41 72 41 72 M60 66 Q60 72 60 72" {...line} strokeWidth={6} />
      <path d="M45 79 Q50.5 84 56 79" {...thin} />
    </>
  );
}

function YarnBite({ s }: { s: TreatStyle }) {
  return (
    <>
      <path d="M74 80 C84 88 92 84 94 76" {...line} strokeWidth={6} fill="none" />
      <circle cx="48" cy="50" r="39" fill={s.fill} {...line} />
      <path d="M20 36 C27 22 40 17 51 18" stroke={s.light} strokeWidth="6" strokeLinecap="round" fill="none" />
      <path
        d="M12 58 C32 38 58 28 81 31 M19 73 C36 51 62 41 86 45 M34 86 C46 68 66 57 86 59"
        {...thin}
      />
      <path d="M28 21 C35 35 36 44 32 50 M47 12 C54 20 56 25 55 32" {...thin} />
    </>
  );
}

function ShrimpCrunch({ s }: { s: TreatStyle }) {
  return (
    <>
      <path d="M29 73 L10 70 L17 82 L9 92 L30 88Z" fill={s.dark} {...line} />
      <path
        d="M27 74 C41 78 55 74 58 62 C60 52 50 46 40 50 C27 54 14 44 18 29 C23 12 47 5 66 13 C88 22 96 46 86 67 C77 87 51 97 27 89 C22 84 22 78 27 74Z"
        fill={s.fill}
        {...line}
      />
      <path d="M34 21 C45 15 58 16 68 23" stroke={s.light} strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M57 53 C66 45 77 40 89 41 M58 66 C68 67 77 71 83 74 M47 75 C51 82 53 87 53 92" {...thin} />
      <circle cx="35" cy="34" r="4.6" fill={INK} />
      <path d="M19 28 C12 21 9 14 11 7 M25 19 C22 13 23 8 26 4" {...thin} />
    </>
  );
}

const TREAT_SHAPES = [FishBiscuit, CheesePuff, CatnipLeaf, BerryDrop, YarnBite, ShrimpCrunch];

export const TreatArt = memo(function TreatArt({ color }: { color: TreatColor }) {
  const Shape = TREAT_SHAPES[color];
  return (
    <Svg>
      <Shape s={TREATS[color]} />
    </Svg>
  );
});

/** A small treat for use inside other drawings. */
function MiniTreat({ color, scale = 0.5 }: { color: TreatColor; scale?: number }) {
  const Shape = TREAT_SHAPES[color];
  const offset = 50 - 50 * scale;
  return (
    <g transform={`translate(${offset} ${offset}) scale(${scale})`}>
      <Shape s={TREATS[color]} />
    </g>
  );
}

function LineSwipe({ color, vertical }: { color: TreatColor; vertical: boolean }) {
  const s = TREATS[color];
  return (
    <g transform={vertical ? 'rotate(90 50 50)' : undefined}>
      <path
        d="M1 50 L26 16 L26 33 C42 28 58 28 74 33 L74 16 L99 50 L74 84 L74 67 C58 72 42 72 26 67 L26 84Z"
        fill={s.fill}
        {...line}
      />
      <circle cx="50" cy="50" r="31" fill="#fffaf0" {...line} />
      <g transform={vertical ? 'rotate(-90 50 50)' : undefined}>
        <MiniTreat color={color} scale={0.52} />
      </g>
    </g>
  );
}

export function PawPrint({ fill = INK }: { fill?: string }) {
  return (
    <g fill={fill}>
      <path d="M50 52 C61 52 70 63 68 71 C66 79 57 76 50 76 C43 76 34 79 32 71 C30 63 39 52 50 52Z" />
      <ellipse cx="29" cy="50" rx="6.5" ry="9" transform="rotate(-24 29 50)" />
      <ellipse cx="42" cy="37" rx="6.5" ry="9.5" transform="rotate(-8 42 37)" />
      <ellipse cx="58" cy="37" rx="6.5" ry="9.5" transform="rotate(8 58 37)" />
      <ellipse cx="71" cy="50" rx="6.5" ry="9" transform="rotate(24 71 50)" />
    </g>
  );
}

function PawBomb({ color }: { color: TreatColor }) {
  const s = TREATS[color];
  return (
    <>
      <path d="M64 21 C69 9 80 7 87 13" {...line} fill="none" />
      <path
        d="M88 3 L91 10 L98 11 L93 16 L95 23 L88 20 L82 24 L83 16 L78 11 L85 10Z"
        fill="#ffd84f"
        {...line}
        strokeWidth={3}
      />
      <path d="M52 19 L70 26 L65 37 L47 30Z" fill="#8c8078" {...line} strokeWidth={4} />
      <circle cx="47" cy="58" r="37" fill={s.fill} {...line} strokeWidth={6} />
      <path d="M20 50 C23 39 30 33 38 31" stroke={s.light} strokeWidth="6" strokeLinecap="round" fill="none" />
      <g transform="translate(-1 6) scale(.96)">
        <PawPrint />
      </g>
    </>
  );
}

function SuperYarn() {
  const bands = ['M6 40 C30 18 66 8 92 24', 'M4 52 C30 30 68 20 97 38', 'M6 66 C32 42 70 34 98 52'];
  const more = ['M12 80 C36 54 72 48 98 66', 'M24 92 C44 70 74 62 94 80', 'M42 100 C56 86 74 78 88 90'];
  return (
    <>
      <clipPath id="super-yarn-clip">
        <circle cx="50" cy="51" r="39" />
      </clipPath>
      <circle cx="50" cy="51" r="39" fill={RAINBOW[0]} />
      <g clipPath="url(#super-yarn-clip)" fill="none">
        {[...bands, ...more].map((d, i) => (
          <path key={d} d={d} stroke={RAINBOW[(i + 1) % 6]} strokeWidth="15" />
        ))}
        {[...bands, ...more].map((d) => (
          <path key={d} d={d} stroke={INK} strokeWidth="2.5" transform="translate(0 -7)" />
        ))}
      </g>
      <circle cx="50" cy="51" r="39" fill="none" {...line} strokeWidth={6} />
      <path
        d="M50 29 L56 43 L71 44 L59 54 L63 69 L50 61 L37 69 L41 54 L29 44 L44 43Z"
        fill="#fffaf0"
        {...line}
        strokeWidth={4}
      />
    </>
  );
}

export const BoosterArt = memo(function BoosterArt({
  kind,
  color,
}: {
  kind: BoosterKind;
  color: TreatColor | null;
}) {
  return (
    <Svg>
      {kind === 'yarn' || color === null ? (
        <SuperYarn />
      ) : kind === 'bomb' ? (
        <PawBomb color={color} />
      ) : (
        <LineSwipe color={color} vertical={kind === 'lineV'} />
      )}
    </Svg>
  );
});

export const CrateArt = memo(function CrateArt({ hp }: { hp: number }) {
  return (
    <Svg>
      <path d="M8 27 L20 9 L80 9 L92 27 L92 91 L8 91Z" fill="#d9a56b" {...line} />
      <path d="M8 27 L20 9 L80 9 L92 27Z" fill="#efc48d" {...line} />
      <path d="M43 9 L41 27 L41 46 L50 41 L59 46 L59 27 L57 9Z" fill="#fff0cf" {...line} strokeWidth={4} />
      {hp > 1 ? (
        <>
          <path d="M8 50 L92 50 L92 67 L8 67Z" fill="#9aa7b1" {...line} strokeWidth={4} />
          <path d="M20 50 L14 67 M38 50 L32 67 M56 50 L50 67 M74 50 L68 67 M90 52 L86 67" {...thin} />
        </>
      ) : (
        <>
          <g transform="translate(34 51) scale(.34)">
            <PawPrint fill="#8a5a2c" />
          </g>
          <path d="M16 79 L27 79 M16 71 L22 71" {...thin} stroke="#8a5a2c" />
        </>
      )}
    </Svg>
  );
});

export const DropArt = memo(function DropArt({ kind }: { kind: DropKind }) {
  if (kind === 'milk') {
    return (
      <Svg>
        <path d="M10 44 L90 44 C90 70 78 88 64 88 L36 88 C22 88 10 70 10 44Z" fill="#6fc0f7" {...line} />
        <ellipse cx="50" cy="43" rx="41" ry="15" fill="#bfe5ff" {...line} />
        <ellipse cx="50" cy="45" rx="31" ry="9" fill="#ffffff" {...line} strokeWidth={3.5} />
        <path d="M56 45 C60 31 66 25 72 20 C67 14 58 14 53 20 C47 28 47 38 44 45" fill="#fff" {...line} strokeWidth={4} />
        <g transform="translate(33 54) scale(.34)">
          <PawPrint fill="#fffaf0" />
        </g>
      </Svg>
    );
  }
  return (
    <Svg>
      <path d="M50 2 L56 11 M20 12 L27 20 M82 12 L75 20" {...thin} stroke="#e0a41f" strokeWidth={5} />
      <path d="M68 55 C78 42 88 37 95 38 C95 48 91 53 88 57 C93 63 95 71 92 78 C83 77 75 69 68 55Z" fill="#f0a81c" {...line} />
      <path d="M34 34 C40 21 54 19 62 26 L60 38Z" fill="#f0a81c" {...line} />
      <path d="M6 57 C15 37 33 29 49 32 C64 35 75 46 77 57 C73 73 61 83 46 84 C28 85 11 75 6 57Z" fill="#ffc933" {...line} />
      <path d="M20 47 C27 40 35 38 43 39" stroke="#fff0a6" strokeWidth="6" strokeLinecap="round" fill="none" />
      <circle cx="25" cy="54" r="5" fill={INK} />
      <path d="M41 42 C48 52 48 64 41 74 M56 48 Q62 53 57 59 M57 63 Q63 67 57 73" {...thin} />
    </Svg>
  );
});

/** Thin strands with the bow in a corner, so the treat underneath stays recognisable. */
export const TangleArt = memo(function TangleArt() {
  const strands = 'M4 30 C30 34 66 66 96 72 M96 24 C70 34 32 64 4 76';
  return (
    <Svg>
      <path d={strands} fill="none" stroke={INK} strokeWidth="13" strokeLinecap="round" />
      <path d={strands} fill="none" stroke="#f778b0" strokeWidth="6.5" strokeLinecap="round" />
      <g transform="translate(38 36) scale(.74)">
        <path
          d="M50 51 C40 32 18 34 22 50 C18 68 40 68 50 51 C60 68 82 68 78 50 C82 34 60 32 50 51Z M46 56 L36 78 M54 56 L64 78"
          fill="#f778b0"
          {...line}
          strokeWidth={6}
        />
        <circle cx="50" cy="51" r="8" fill="#ffd0e4" {...line} strokeWidth={5} />
      </g>
    </Svg>
  );
});

export const IceArt = memo(function IceArt({ layers }: { layers: number }) {
  const thick = layers > 1;
  return (
    <Svg>
      <rect
        x="4"
        y="4"
        width="92"
        height="92"
        rx="16"
        fill={thick ? '#5fb8ee' : '#a9dcfb'}
        fillOpacity={thick ? 0.3 : 0.22}
        stroke="#4b9fcf"
        strokeWidth={thick ? 9 : 5}
      />
      <path d="M12 34 L34 12 M12 48 L25 35" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      {thick ? (
        <path
          d="M88 62 L88 88 L62 88 M88 88 L70 70 M12 74 L12 88 L26 88 M12 88 L22 78"
          stroke="#fff"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ) : (
        <path
          d="M96 60 L80 66 L74 82 L60 86 L56 96 M80 66 L70 60"
          stroke="#4b9fcf"
          strokeWidth="3"
          strokeLinejoin="round"
          fill="none"
        />
      )}
    </Svg>
  );
});

export function PieceArt({ piece }: { piece: Piece }) {
  if (piece.type === 'crate') return <CrateArt hp={piece.hp} />;
  if (piece.type === 'drop') return <DropArt kind={piece.drop} />;
  return (
    <>
      {piece.booster || piece.color === null ? (
        <BoosterArt kind={piece.booster ?? 'yarn'} color={piece.color} />
      ) : (
        <TreatArt color={piece.color} />
      )}
      {piece.tangled && <TangleArt />}
    </>
  );
}

/** Comic starburst used when a treat pops. */
export const BurstArt = memo(function BurstArt({ color }: { color: string }) {
  return (
    <Svg>
      <path
        d="M50 4 L58 31 L82 15 L70 40 L97 46 L71 56 L86 82 L60 68 L52 97 L43 69 L17 85 L30 58 L3 52 L30 42 L15 17 L42 31Z"
        fill={color}
        stroke={INK}
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <circle cx="50" cy="50" r="15" fill="#fffaf0" />
    </Svg>
  );
});

export function Star({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className={`star ${filled ? 'star-on' : ''}`} aria-hidden="true">
      <path
        d="M50 7 C54 7 61 32 65 35 C69 38 94 36 95 41 C96 46 74 58 72 63 C71 68 82 90 78 93 C74 96 55 79 50 79 C45 79 26 96 22 93 C18 90 29 68 28 63 C26 58 4 46 5 41 C6 36 31 38 35 35 C39 32 46 7 50 7Z"
        fill={filled ? '#ffd84f' : '#e9dfcc'}
        stroke={INK}
        strokeWidth="6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const ICONS = {
  back: 'M62 18 L30 50 L62 82',
  close: 'M24 24 L76 76 M76 24 L24 76',
  help: 'M34 36 C34 14 68 14 68 36 C68 50 50 50 50 64 M50 82 L50 83',
  sound: 'M16 38 L32 38 L54 20 L54 80 L32 62 L16 62Z M68 36 C76 45 76 55 68 64 M79 24 C95 40 95 60 79 76',
  muted: 'M16 38 L32 38 L54 20 L54 80 L32 62 L16 62Z M70 40 L90 60 M90 40 L70 60',
  bulb: 'M38 68 C38 58 26 54 26 38 C26 6 74 6 74 38 C74 54 62 58 62 68Z M40 80 L60 80 M45 91 L55 91',
  retry: 'M78 34 C62 10 24 16 18 46 C12 80 54 96 76 70 M80 12 L79 36 L56 34',
  lock: 'M26 46 L74 46 L74 86 L26 86Z M34 46 C32 12 68 12 66 46 M50 62 L50 70',
  pencil: 'M20 80 L24 60 L66 18 L82 34 L40 76Z M56 28 L72 44',
  gear: 'M42 10 L58 10 L60 24 L72 31 L85 26 L93 40 L82 49 L82 53 L93 62 L85 76 L72 70 L60 77 L58 91 L42 91 L40 77 L28 70 L15 76 L7 62 L18 53 L18 49 L7 40 L15 26 L28 31 L40 24Z M50 38 C66 38 66 63 50 63 C34 63 34 38 50 38Z',
  next: 'M38 18 L70 50 L38 82',
  check: 'M18 54 L42 78 L84 24',
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 100 100" className="icon" aria-hidden="true">
      <path
        d={ICONS[name]}
        fill={name === 'bulb' ? '#ffd84f' : 'none'}
        stroke="currentColor"
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
