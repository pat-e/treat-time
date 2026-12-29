import { useLayoutEffect, useRef, useState } from 'react';
import { MAX_LEVEL, totalStars, type SaveData } from '../../server/saveSchema';
import { Icon, INK, Star } from '../components/art';
import { Button, IconButton, Modal, Stars } from '../components/ui';
import { VillainArt } from '../components/villains';
import { LEVELS_PER_CHAPTER, chapterOf, getChapter, isBossLevel } from '../engine/levels';
import { sound } from '../audio/sound';

/** Level spots on a 100×100 map, bottom to top. */
const SPOTS = [
  { x: 24, y: 87 },
  { x: 70, y: 73 },
  { x: 28, y: 56 },
  { x: 72, y: 40 },
  { x: 42, y: 20 },
];
const TRAIL =
  'M24 100 C20 96 20 92 24 87 C32 78 62 84 70 73 C78 62 36 66 28 56 C20 45 66 51 72 40 C78 28 46 32 42 20 C40 12 52 6 62 0';

const ink = { stroke: INK, strokeWidth: 1, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/**
 * Simple hand-drawn scenery for the five themes, on the same 100×100 grid. The grid stretches with
 * the screen; the CSS of `.prop` takes the stretching out of each object again.
 */
function Scenery({ theme }: { theme: number }) {
  switch (theme) {
    case 0:
      return (
        <g {...ink}>
          <g className="prop">
            <path d="M60 87 L94 87 L94 99 L60 99Z" fill="#f6c9a0" />
            <path d="M58 84 L96 84 L96 88 L58 88Z" fill="#e09a63" />
            <path d="M66 84 C66 76 84 76 84 84Z M75 77 L75 75" fill="#ff9d94" />
          </g>
          <g className="prop">
            <path d="M4 30 L22 30 L22 46 L4 46Z M13 30 L13 46 M4 38 L22 38" fill="#cfeaf7" />
            <path d="M3 28 C8 34 8 38 4 42 L4 28Z M23 28 C18 34 18 38 22 42 L22 28Z" fill="#ff9d94" />
          </g>
          <g className="prop">
            <path d="M80 8 L96 8 M84 8 L84 14 M91 8 L91 13" fill="none" />
            <path d="M81 14 C81 21 88 21 88 14Z M88 13 L94 13 L94 21 L88 21Z" fill="#b9c6cf" />
          </g>
        </g>
      );
    case 1:
      return (
        <g {...ink}>
          <g className="prop">
            <circle cx="14" cy="13" r="7" fill="#ffd84f" />
            <path d="M14 3 L14 1 M4 13 L2 13 M24 13 L26 13 M7 6 L5 4 M21 6 L23 4 M7 20 L5 22 M21 20 L23 22" />
          </g>
          <g className="prop">
            <path d="M82 88 L82 60" strokeWidth="1.6" />
            <path d="M66 64 C68 52 96 52 98 64 C94 62 90 62 87 64 C84 62 80 62 77 64 C74 62 70 62 66 64Z" fill="#ff9d94" />
            <path d="M72 88 L93 88 L90 91 L75 91Z M77 91 L75 98 M88 91 L90 98" fill="#e6b27a" />
          </g>
          <g className="prop">
            <path d="M4 66 L14 66 L12 76 L6 76Z" fill="#e08a5b" />
            <path d="M9 66 C2 60 4 54 9 58 C13 52 17 60 9 66Z" fill="#74d69b" />
          </g>
        </g>
      );
    case 2:
      return (
        <g {...ink}>
          <g className="prop">
            <path d="M2 38 L2 24 L6 20 L10 24 L10 38Z M12 38 L12 24 L16 20 L20 24 L20 38Z" fill="#fffaf0" />
            <path d="M1 28 L22 28 L22 31 L1 31Z" fill="#fffaf0" />
          </g>
          <g className="prop">
            <path d="M84 98 L84 74" strokeWidth="1.8" stroke="#35a167" />
            <path d="M84 82 C76 76 74 82 84 87 M84 88 C92 80 96 86 84 93" fill="#74d69b" />
            <path d="M84 62 C88 56 94 60 90 66 C96 70 90 76 86 72 C82 78 76 74 79 69 C73 65 78 58 84 62Z" fill="#ffd84f" />
            <circle cx="84.5" cy="67.5" r="3.4" fill="#a5673a" />
          </g>
          <g className="prop">
            <path d="M6 78 C2 70 14 70 13 77 Z M7 78 L12 78 L11 84 L8 84Z" fill="#ff9d94" />
          </g>
          <g className="prop">
            <path d="M84 18 C88 12 94 14 92 19 C96 22 90 26 87 22 L84 24Z" fill="#dccbff" />
          </g>
        </g>
      );
    case 3:
      return (
        <g {...ink}>
          <g className="prop">
            <path d="M52 100 C54 88 78 82 100 86 L100 100Z" fill="#8fd6ff" />
            <path d="M72 93 C72 89 86 89 86 93 L79 93Z" fill="#74d69b" />
            <path d="M79 89 C77 85 81 85 80 83 C84 84 83 88 79 89Z" fill="#ffb6d0" />
          </g>
          <g className="prop">
            <path d="M93 86 L93 68 M97 88 L97 72" stroke="#35a167" strokeWidth="1.6" />
            <path d="M92 72 L92 65 L94 65 L94 72Z M96 76 L96 69 L98 69 L98 76Z" fill="#a5673a" />
          </g>
          <g className="prop">
            <path d="M2 40 L18 36 L22 47 L6 51Z" fill="#fffaf0" />
            <path d="M7 38.7 L11 49.7 M12.5 37.4 L16.5 48.4 M3.5 44 L19.5 40" stroke="#ff7f73" strokeWidth="1.4" />
            <path d="M8 40 L17 38 L18 44 L10 46Z M9 40 C10 33 15 33 16 38" fill="#e6b27a" />
          </g>
        </g>
      );
    default:
      return (
        <g {...ink}>
          <g className="prop">
            <path d="M84 4 C74 8 74 22 86 25 C78 28 68 22 69 13 C70 6 77 2 84 4Z" fill="#ffe98a" />
          </g>
          <g className="prop">
            <path d="M10 8 L11 11 L14 12 L11 13 L10 16 L9 13 L6 12 L9 11Z" fill="#ffe98a" />
          </g>
          <g className="prop">
            <path d="M92 34 L93 36 L95 37 L93 38 L92 40 L91 38 L89 37 L91 36Z" fill="#ffe98a" />
          </g>
          <g className="prop">
            <path d="M8 44 L9 46 L11 47 L9 48 L8 50 L7 48 L5 47 L7 46Z" fill="#ffe98a" />
          </g>
          <g className="prop">
            <path d="M0 100 L0 74 L8 66 L16 74 L16 100Z" fill="#8a7fb8" />
            <path d="M3 78 L8 78 L8 84 L3 84Z" fill="#ffe98a" />
          </g>
          <g className="prop">
            <path d="M80 100 L80 62 L100 62 L100 100Z" fill="#8a7fb8" />
            <path d="M84 62 L84 53 L91 53 L91 62" fill="#e08a5b" />
            <path d="M84 68 L89 68 L89 74 L84 74Z M92 68 L97 68 L97 74 L92 74Z M84 80 L89 80 L89 86 L84 86Z" fill="#ffe98a" />
          </g>
        </g>
      );
  }
}

function JumpDialog({
  highest,
  onClose,
  onJump,
}: {
  highest: number;
  onClose: () => void;
  onJump: (chapter: number) => void;
}) {
  const [level, setLevel] = useState(String(highest));
  const value = Number(level);
  const valid = Number.isInteger(value) && value >= 1 && value <= MAX_LEVEL;
  const go = (): void => {
    if (valid) onJump(chapterOf(value));
  };
  return (
    <Modal title="Jump to level" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <label className="field">
          Level number
          <input
            inputMode="numeric"
            value={level}
            enterKeyHint="go"
            onChange={(e) => setLevel(e.target.value.replace(/\D/g, '').slice(0, 7))}
          />
        </label>
        <p className="hint-text">You have unlocked everything up to level {highest}.</p>
        <div className="btn-row">
          <Button onClick={() => onJump(1)}>First</Button>
          <Button onClick={() => onJump(chapterOf(highest))}>Current</Button>
          <Button tone="primary" disabled={!valid} onClick={go}>
            Go
          </Button>
        </div>
      </form>
    </Modal>
  );
}

interface Props {
  save: SaveData;
  /** Level to show first, e.g. the one that was just played. */
  focus?: number;
  onPlay: (level: number) => void;
  onBack: () => void;
}

export function MapScreen({ save, focus, onPlay, onBack }: Props) {
  const highest = save.progress.highestLevel;
  const [chapter, setChapter] = useState(chapterOf(focus ?? highest));
  const [jumping, setJumping] = useState(false);
  // Levels unlocked on another device move the map along, unless an older chapter is open.
  const [seen, setSeen] = useState(highest);
  if (seen !== highest) {
    setSeen(highest);
    if (chapter === chapterOf(seen)) setChapter(chapterOf(highest));
  }
  const { name, theme, villain } = getChapter(chapter);
  const pageRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const page = pageRef.current!;
    const measure = (): void => {
      const ratio = page.clientWidth / page.clientHeight;
      page.style.setProperty('--prop-x', String(Math.min(1, 1 / ratio)));
      page.style.setProperty('--prop-y', String(Math.min(1, ratio)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(page);
    return () => observer.disconnect();
  }, [chapter]);
  const first = (chapter - 1) * LEVELS_PER_CHAPTER + 1;
  const lastChapter = chapterOf(MAX_LEVEL);

  return (
    <main className={`screen map theme-${theme}`}>
      <header className="topbar">
        <IconButton icon="back" label="Back" onClick={onBack} />
        <span className="spacer" />
        <span className="pill">
          <Star filled /> {totalStars(save)}
        </span>
        <Button size="small" onClick={() => setJumping(true)}>
          Jump…
        </Button>
      </header>
      <div className="chapter-banner">
        <IconButton
          icon="back"
          label="Previous chapter"
          disabled={chapter <= 1}
          onClick={() => setChapter(chapter - 1)}
        />
        <div>
          <small>
            Chapter {chapter} · Levels {first}–{first + LEVELS_PER_CHAPTER - 1}
          </small>
          <h1>{name}</h1>
        </div>
        <IconButton
          icon="next"
          label="Next chapter"
          disabled={chapter >= lastChapter}
          onClick={() => setChapter(chapter + 1)}
        />
      </div>
      <div className="map-page" key={chapter} ref={pageRef}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="map-art" aria-hidden="true">
          <path d={TRAIL} fill="none" stroke={INK} strokeWidth="19" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
          <path className="trail" d={TRAIL} fill="none" strokeWidth="13" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
          <path d={TRAIL} fill="none" stroke={INK} strokeWidth="2.5" strokeDasharray="2 13" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
        </svg>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="map-art" aria-hidden="true">
          <Scenery theme={theme} />
        </svg>
        {SPOTS.map((spot, i) => {
          const level = first + i;
          const boss = isBossLevel(level);
          const locked = level > highest;
          const result = save.progress.levels[level];
          const state = locked ? 'node-locked' : level === highest ? 'node-current' : '';
          return (
            <button
              key={level}
              type="button"
              className={`node ${boss ? 'node-boss' : ''} ${state}`}
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
              disabled={locked}
              aria-label={`Level ${level}${boss ? ', villain' : ''}${locked ? ', locked' : ''}`}
              onClick={() => {
                sound.tap();
                onPlay(level);
              }}
            >
              <span className="node-face">
                {boss ? <VillainArt id={villain} /> : locked ? <Icon name="lock" /> : level}
              </span>
              {boss && <span className="node-number">{level}</span>}
              {!locked && <Stars count={result?.stars ?? 0} />}
            </button>
          );
        })}
      </div>
      {jumping && (
        <JumpDialog
          highest={highest}
          onClose={() => setJumping(false)}
          onJump={(target) => {
            setChapter(target);
            setJumping(false);
          }}
        />
      )}
    </main>
  );
}
