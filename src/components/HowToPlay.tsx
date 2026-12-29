import { useState, type ReactNode } from 'react';
import type { TreatColor } from '../engine/types';
import { BoosterArt, CrateArt, DropArt, INK, IceArt, TREATS, TangleArt, TreatArt } from './art';
import { Button, Modal } from './ui';
import { VillainArt } from './villains';

const C = 40;

/** A tiny board with a chain drawn across it. */
function MiniBoard({
  cells,
  path,
  closed = false,
}: {
  cells: TreatColor[][];
  path: [number, number][];
  closed?: boolean;
}) {
  const points = (closed ? [...path, path[0]] : path).map(
    ([r, c]) => `${c * C + C / 2} ${r * C + C / 2}`,
  );
  const color = TREATS[cells[path[0][0]][path[0][1]]].fill;
  const d = `M${points.join(' L')}`;
  return (
    <div className="mini-board" style={{ width: cells[0].length * C, height: cells.length * C }}>
      <svg fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={d} stroke={INK} strokeWidth="16" />
        <path d={d} stroke={color} strokeWidth="11" />
      </svg>
      {cells.flatMap((row, r) =>
        row.map((color2, c) => (
          <span
            key={`${r}-${c}`}
            className={path.some(([pr, pc]) => pr === r && pc === c) ? '' : 'mini-dim'}
            style={{ left: c * C, top: r * C, width: C, height: C }}
          >
            <TreatArt color={color2} />
          </span>
        )),
      )}
    </div>
  );
}

function Row({ art, title, children }: { art: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="guide-row">
      <span className="guide-art">{art}</span>
      <p>
        <b>{title}</b> {children}
      </p>
    </div>
  );
}

const PAGES: { title: string; body: ReactNode }[] = [
  {
    title: 'Connect treats',
    body: (
      <>
        <MiniBoard
          cells={[
            [0, 1, 2, 3],
            [2, 0, 3, 1],
            [1, 3, 0, 0],
          ]}
          path={[
            [0, 0],
            [1, 1],
            [2, 2],
            [2, 3],
          ]}
        />
        <p>
          Drag across <b>3 or more</b> matching treats: sideways, up, down or diagonally. Let go to
          munch them!
        </p>
        <p>Changed your mind? Slide back to undo the last treat.</p>
      </>
    ),
  },
  {
    title: 'Super Loop!',
    body: (
      <>
        <MiniBoard
          cells={[
            [4, 1, 3, 4],
            [1, 4, 4, 2],
            [0, 4, 4, 1],
          ]}
          path={[
            [1, 1],
            [1, 2],
            [2, 2],
            [2, 1],
          ]}
          closed
        />
        <p>
          With <b>4 or more</b> treats, drag back onto your own chain to close a loop. It grabs{' '}
          <b>every treat of that kind</b> on the board and leaves a bonus booster!
        </p>
      </>
    ),
  },
  {
    title: 'Boosters',
    body: (
      <>
        <Row art={<BoosterArt kind="lineH" color={3} />} title="6–7 treats: Line Swipe.">
          Clears a whole row or column.
        </Row>
        <Row art={<BoosterArt kind="bomb" color={0} />} title="8–9 treats: Paw Bomb.">
          Clears everything around it.
        </Row>
        <Row art={<BoosterArt kind="yarn" color={null} />} title="10+ treats: Super Yarn.">
          Joins any chain and gathers that treat from the whole board.
        </Row>
        <p>
          <b>Tap</b> a booster to set it off, or include it in a chain. Boosters trigger each other!
        </p>
      </>
    ),
  },
  {
    title: 'Watch out for…',
    body: (
      <>
        <Row art={<CrateArt hp={2} />} title="Crates">
          break when you clear treats next to them. Taped ones need two hits.
        </Row>
        <Row art={<IceArt layers={1} />} title="Frost">
          cracks when the treat on top is cleared.
        </Row>
        <Row
          art={
            <>
              <TreatArt color={2} />
              <TangleArt />
            </>
          }
          title="Tangles"
        >
          hold a treat in place. The first hit sets it free.
        </Row>
        <Row art={<DropArt kind="milk" />} title="Milk & golden fish">
          must reach the bottom of the board.
        </Row>
        <Row art={<VillainArt id="raccoon" />} title="Villains">
          lose health with every treat, and play pranks every few moves!
        </Row>
      </>
    ),
  },
];

export function HowToPlay({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState(0);
  const last = page === PAGES.length - 1;
  return (
    <Modal title={PAGES[page].title} onClose={onClose} className="guide">
      <div className="guide-page" key={page}>
        {PAGES[page].body}
      </div>
      <div className="guide-dots" aria-label={`Page ${page + 1} of ${PAGES.length}`}>
        {PAGES.map((p, i) => (
          <i key={p.title} className={i === page ? 'on' : ''} />
        ))}
      </div>
      <div className="btn-row">
        {page > 0 && <Button onClick={() => setPage(page - 1)}>Back</Button>}
        <Button tone="primary" onClick={() => (last ? onClose() : setPage(page + 1))}>
          {last ? 'Let’s play!' : 'Next'}
        </Button>
      </div>
    </Modal>
  );
}
