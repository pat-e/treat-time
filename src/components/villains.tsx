import { memo, type ReactElement } from 'react';
import type { VillainId } from '../engine/types';
import { INK } from './art';

export interface VillainInfo {
  name: string;
  intro: string;
  tangle: string[];
  crate: string[];
  hurt: string[];
  defeat: string;
}

export const VILLAINS: Record<VillainId, VillainInfo> = {
  squirrel: {
    name: 'Sneaky Squirrel',
    intro: 'Your biscuits? MY biscuits!',
    tangle: ['Oops, dropped my yarn!', 'Tied it with a bow!'],
    crate: ['Storing this for winter!', 'Special delivery!'],
    hurt: ['Eek!', 'My tail!', 'Rude!'],
    defeat: 'Fine! I like acorns better anyway!',
  },
  hedgehog: {
    name: 'Grumpy Hedgehog',
    intro: 'Hmph. Too much crunching out here.',
    tangle: ['Hmph. Knotted.', 'Try chewing THAT.'],
    crate: ['Box. Now hush.', 'Do not disturb!'],
    hurt: ['Hmph!', 'Ow, my prickles!', 'Grr!'],
    defeat: 'Hmph. I was napping anyway.',
  },
  crow: {
    name: 'Bandit Crow',
    intro: 'Shiny snacks! Hand them over, caw!',
    tangle: ['Caw! Nest string!', 'All wrapped up, caw!'],
    crate: ['Loot goes in the box!', 'Finders keepers, caw!'],
    hurt: ['CAW!', 'My feathers!', 'Squawk!'],
    defeat: 'Caw-ses closed… I give up!',
  },
  frog: {
    name: 'Puddle Frog',
    intro: 'Ribbit! This picnic is mine!',
    tangle: ['Sticky! Ribbit!', 'Slurp… tangled!'],
    crate: ['Lily box! Ribbit!', 'Hop over this!'],
    hurt: ['Croak!', 'Splat!', 'Ribbit-ouch!'],
    defeat: 'I am hopping off! Ribbit!',
  },
  raccoon: {
    name: 'Raccoon Chef',
    intro: 'Tonight’s special: YOUR treats!',
    tangle: ['Fresh spaghetti!', 'A dash of string!'],
    crate: ['Order up!', 'Leftovers, boxed!'],
    hurt: ['My soufflé!', 'Hot hot hot!', 'Zut!'],
    defeat: 'The kitchen is… closed!',
  },
};

const ink = {
  stroke: INK,
  strokeWidth: 5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;
const fine = { ...ink, strokeWidth: 3.5, fill: 'none' } as const;

function Eye({ x, y, r = 9, hurt }: { x: number; y: number; r?: number; hurt: boolean }) {
  if (hurt) {
    const d = r * 0.7;
    return <path d={`M${x - d} ${y - d} L${x + d} ${y + d} M${x + d} ${y - d} L${x - d} ${y + d}`} {...fine} strokeWidth={5} />;
  }
  return (
    <>
      <circle cx={x} cy={y} r={r} fill="#fffef6" {...ink} strokeWidth={3.5} />
      <circle cx={x - r * 0.2} cy={y + r * 0.1} r={r * 0.5} fill={INK} />
    </>
  );
}

const Squirrel = ({ hurt }: { hurt: boolean }) => (
  <>
    <path d="M98 128 C142 128 150 88 130 66 C120 54 128 40 138 44 C136 20 108 12 96 32 C84 52 104 72 94 96Z" fill="#b9693a" {...ink} />
    <path d="M112 114 C130 104 130 86 118 70 C108 56 110 42 120 34" {...fine} stroke="#e9a878" strokeWidth={7} />
    <path d="M36 132 C32 98 46 84 66 84 C88 84 102 100 98 132Z" fill="#d9854c" {...ink} />
    <path d="M52 132 C50 112 56 100 66 100 C78 100 84 112 82 132Z" fill="#fbe3c4" />
    <path d="M34 38 C28 22 30 10 36 6 C46 10 52 20 52 30Z M80 30 C82 18 88 9 98 6 C104 14 104 26 98 40Z" fill="#b9693a" {...ink} />
    <path d="M66 24 C94 24 106 42 104 60 C102 80 86 90 66 90 C46 90 30 80 28 60 C26 42 38 24 66 24Z" fill="#d9854c" {...ink} />
    <ellipse cx="66" cy="73" rx="21" ry="14" fill="#fbe3c4" />
    <path d="M26 46 C44 40 88 40 106 46 L104 60 C88 54 44 54 28 60Z" fill="#4b4550" {...ink} strokeWidth={4} />
    <Eye x={50} y={51} hurt={hurt} />
    <Eye x={83} y={51} hurt={hurt} />
    <path d="M61 66 L71 66 L66 72Z" fill={INK} {...ink} strokeWidth={3} />
    <path d="M62 78 L62 87 L70 87 L70 78" fill="#fff" {...ink} strokeWidth={3} />
    <path d="M53 77 Q66 80 79 76" {...fine} />
    <path d="M52 112 C54 102 78 102 80 112 C80 122 72 128 66 128 C60 128 52 122 52 112Z" fill="#e8b36a" {...ink} strokeWidth={4} />
  </>
);

const Hedgehog = ({ hurt }: { hurt: boolean }) => (
  <>
    <path
      d="M12 128 L20 108 L4 100 L20 88 L8 70 L28 68 L22 46 L42 52 L46 28 L62 44 L76 22 L86 44 L106 30 L106 52 L128 50 L118 70 L138 78 L122 92 L136 108 L120 112 L128 128Z"
      fill="#7b6254"
      {...ink}
    />
    <path d="M36 70 L42 80 M58 54 L62 64 M88 56 L84 66 M110 74 L104 82 M26 98 L36 102 M116 100 L106 102" {...fine} stroke="#c8ad98" strokeWidth={4} />
    <path d="M70 66 C96 66 110 84 110 104 C110 122 100 132 70 132 C40 132 30 122 30 104 C30 84 44 66 70 66Z" fill="#f3d9b8" {...ink} />
    <Eye x={52} y={94} hurt={hurt} />
    <Eye x={88} y={94} hurt={hurt} />
    <path d="M36 78 L62 87 M104 78 L78 87" {...ink} strokeWidth={7} />
    <ellipse cx="70" cy="106" rx="8" ry="6" fill={INK} />
    <path d="M56 122 Q70 111 84 122" {...fine} strokeWidth={4.5} />
    <ellipse cx="42" cy="110" rx="6" ry="4" fill="#ff9d94" opacity=".7" />
    <ellipse cx="98" cy="110" rx="6" ry="4" fill="#ff9d94" opacity=".7" />
  </>
);

const Crow = ({ hurt }: { hurt: boolean }) => (
  <>
    <path d="M24 130 C10 96 24 62 40 54 L100 54 C118 64 130 96 116 130Z" fill="#4a4a63" {...ink} />
    <path d="M24 84 C4 96 4 118 12 128 C22 122 32 112 36 98Z M116 84 C136 96 136 118 128 128 C118 122 108 112 104 98Z" fill="#3a3a52" {...ink} />
    <path d="M58 20 C54 8 60 4 66 10 C68 2 78 2 78 12 C86 8 90 14 84 22Z" fill="#4a4a63" {...ink} />
    <path d="M70 16 C98 16 112 34 110 54 C108 74 92 84 70 84 C48 84 32 74 30 54 C28 34 42 16 70 16Z" fill="#5b5b78" {...ink} />
    <path d="M29 38 L111 38 L110 58 C98 56 88 52 82 46 L58 46 C52 52 42 56 30 58Z" fill="#e0574f" {...ink} strokeWidth={4} />
    <path d="M110 44 L128 34 L124 48 L132 58 L111 54Z" fill="#e0574f" {...ink} strokeWidth={4} />
    <Eye x={51} y={49} hurt={hurt} />
    <Eye x={89} y={49} hurt={hurt} />
    <path d="M52 62 Q70 54 88 62 L70 92Z" fill="#ffc04a" {...ink} />
    <path d="M56 68 Q70 74 84 68" {...fine} />
    <path d="M52 104 L58 112 L64 104 L70 112 L76 104 L82 112 L88 104" {...fine} stroke="#8d8db0" strokeWidth={4} />
    <circle cx="70" cy="122" r="7" fill="#ffd84f" {...ink} strokeWidth={3.5} />
  </>
);

const Frog = ({ hurt }: { hurt: boolean }) => (
  <>
    <path d="M10 130 C2 110 16 94 34 98 L106 98 C124 94 138 110 130 130Z" fill="#5fae5a" {...ink} />
    <path d="M70 42 C108 42 126 64 126 88 C126 114 106 128 70 128 C34 128 14 114 14 88 C14 64 32 42 70 42Z" fill="#83cf6f" {...ink} />
    <path d="M70 92 C96 92 110 104 108 120 C96 128 44 128 32 120 C30 104 44 92 70 92Z" fill="#d9f2b4" />
    <circle cx="42" cy="38" r="20" fill="#83cf6f" {...ink} />
    <circle cx="98" cy="38" r="20" fill="#83cf6f" {...ink} />
    <Eye x={42} y={38} r={12} hurt={hurt} />
    <Eye x={98} y={38} r={12} hurt={hurt} />
    <path d="M26 82 Q70 116 114 82" {...fine} strokeWidth={5} />
    <path d="M78 98 C80 116 98 116 96 94Z" fill="#ff8fa3" {...ink} strokeWidth={3.5} />
    <path d="M64 72 L64 74 M76 72 L76 74" {...ink} />
    <circle cx="30" cy="72" r="4" fill="#5fae5a" />
    <circle cx="112" cy="70" r="5" fill="#5fae5a" />
    <circle cx="102" cy="62" r="3" fill="#5fae5a" />
    <path d="M58 26 C46 10 58 2 70 12 C82 2 94 10 82 26 L70 22Z" fill="#ffb6d0" {...ink} strokeWidth={4} />
  </>
);

const Raccoon = ({ hurt }: { hurt: boolean }) => (
  <>
    <path d="M28 132 C28 108 44 98 70 98 C96 98 112 108 112 132Z" fill="#fffaf0" {...ink} />
    <path d="M52 100 L70 114 L88 100 L84 122 L70 114 L56 122Z" fill="#e0574f" {...ink} strokeWidth={4} />
    <path d="M28 62 C16 48 18 36 26 32 C38 34 46 42 48 50Z M112 62 C124 48 122 36 114 32 C102 34 94 42 92 50Z" fill="#7d7f8c" {...ink} />
    <path d="M70 38 C102 38 118 58 120 76 C116 96 98 106 70 106 C42 106 24 96 20 76 C22 58 38 38 70 38Z" fill="#a7a9b5" {...ink} />
    <path d="M22 74 C32 56 54 58 66 72 C60 90 34 94 22 74Z M118 74 C108 56 86 58 74 72 C80 90 106 94 118 74Z" fill="#45424d" />
    <path d="M70 74 C84 80 90 90 86 100 C78 106 62 106 54 100 C50 90 56 80 70 74Z" fill="#fffaf0" />
    <Eye x={48} y={74} hurt={hurt} />
    <Eye x={92} y={74} hurt={hurt} />
    <ellipse cx="70" cy="86" rx="7" ry="5" fill={INK} />
    <path d="M58 95 Q64 101 70 95 Q78 101 86 91" {...fine} />
    <path d="M44 42 C40 36 40 34 40 30 C24 28 24 8 42 10 C46 -2 62 -2 70 5 C78 -2 94 -2 98 10 C116 8 116 28 100 30 L98 42 C80 36 60 36 44 42Z" fill="#ffffff" {...ink} />
    <path d="M56 24 L57 34 M70 20 L70 33 M84 24 L83 34" {...fine} />
  </>
);

const ART: Record<VillainId, (props: { hurt: boolean }) => ReactElement> = {
  squirrel: Squirrel,
  hedgehog: Hedgehog,
  crow: Crow,
  frog: Frog,
  raccoon: Raccoon,
};

export const VillainArt = memo(function VillainArt({
  id,
  hurt = false,
}: {
  id: VillainId;
  hurt?: boolean;
}) {
  const Art = ART[id];
  return (
    <svg viewBox="0 -4 144 140" className="villain-art" aria-hidden="true">
      <Art hurt={hurt} />
    </svg>
  );
});
