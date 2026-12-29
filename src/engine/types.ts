/** 0 fish biscuit, 1 cheese puff, 2 catnip leaf, 3 berry drop, 4 yarn bite, 5 shrimp crunch. */
export type TreatColor = 0 | 1 | 2 | 3 | 4 | 5;
export const ALL_COLORS: readonly TreatColor[] = [0, 1, 2, 3, 4, 5];

export type BoosterKind = 'lineH' | 'lineV' | 'bomb' | 'yarn';
export type DropKind = 'milk' | 'fish';
export type VillainId = 'squirrel' | 'hedgehog' | 'crow' | 'frog' | 'raccoon';

export interface TreatPiece {
  id: number;
  type: 'treat';
  /** `null` only for Super Yarn, which matches every colour. */
  color: TreatColor | null;
  booster: BoosterKind | null;
  tangled: boolean;
}

export interface CratePiece {
  id: number;
  type: 'crate';
  hp: number;
}

export interface DropPiece {
  id: number;
  type: 'drop';
  drop: DropKind;
}

export type Piece = TreatPiece | CratePiece | DropPiece;

export interface Cell {
  /** Cut-out cells are not part of the board at all. */
  blocked: boolean;
  /** Remaining frost layers (0–2). */
  ice: number;
  piece: Piece | null;
}

export interface Board {
  rows: number;
  cols: number;
  cells: Cell[];
  nextId: number;
}

/** The chain currently under the player's finger. */
export interface Selection {
  path: number[];
  /** Cell index (already in `path`) onto which the loop was closed. */
  loopAt: number | null;
}

export type GameMode = 'campaign' | 'zen' | 'score';
export type GameStatus = 'playing' | 'won' | 'lost';

export type ObjectiveType = 'collect' | 'crates' | 'ice' | 'tangles' | 'drops' | 'villain';

export interface Objective {
  type: ObjectiveType;
  color?: TreatColor;
  drop?: DropKind;
  villain?: VillainId;
  target: number;
  progress: number;
}

export interface GameState {
  mode: GameMode;
  level: number;
  colors: TreatColor[];
  board: Board;
  rng: number;
  /** `null` means unlimited (Zen). */
  movesLeft: number | null;
  movesUsed: number;
  score: number;
  objectives: Objective[];
  status: GameStatus;
  villain: { id: VillainId; pranksIn: number } | null;
  drops: { kind: DropKind; pending: number; maxOnBoard: number } | null;
  fever: { value: number; max: number; fills: number } | null;
  zenLevel: number;
  longestChain: number;
  loops: number;
}

export type Action =
  | { type: 'chain'; path: number[]; loopAt: number | null }
  | { type: 'activate'; index: number };

export interface ClearEvent {
  index: number;
  piece: TreatPiece;
  /** Animation wave: chain position first, then booster shock waves. */
  wave: number;
}

export interface BlastEvent {
  kind: BoosterKind;
  index: number;
  color: TreatColor | null;
  wave: number;
  cells: number[];
}

export interface PrankEvent {
  villain: VillainId;
  kind: 'tangle' | 'crate';
  cells: number[];
}

/** Everything the UI needs to animate one resolved turn. */
export interface TurnResult {
  state: GameState;
  action: Action;
  color: TreatColor | null;
  chainLength: number;
  loop: boolean;
  cleared: ClearEvent[];
  blasts: BlastEvent[];
  crateHits: { index: number; hpLeft: number }[];
  iceHits: { index: number; left: number }[];
  freed: number[];
  spawned: { index: number; booster: BoosterKind }[];
  collectedDrops: { index: number; drop: DropKind }[];
  scoreGain: number;
  /** Bonus awarded for unused moves when the level is won. */
  movesBonus: number;
  villainDamage: number;
  critical: boolean;
  feverMoves: number;
  zenLevelUp: boolean;
  prank: PrankEvent | null;
  shuffled: boolean;
  /** Board right after clearing, before gravity. */
  boardCleared: Board;
  /** Board after gravity and refill, before pranks and shuffles. */
  boardSettled: Board;
}

export type ObjectiveDef =
  | { type: 'collect'; color: TreatColor; count: number }
  | { type: 'crates' | 'ice' | 'tangles' }
  | { type: 'drops'; drop: DropKind; count: number }
  | { type: 'villain'; villain: VillainId; hp: number };

/**
 * Layout characters:
 * `.` treat · `#` cut-out · `1`/`2` crate · `i`/`I` treat under 1/2 layers of frost ·
 * `t` tangled treat · `d` drop item · `h`/`v`/`b`/`y` ready-made line, line, bomb, Super Yarn
 */
export interface LevelDef {
  id: number;
  name: string;
  chapter: number;
  layout: string[];
  colors: TreatColor[];
  moves: number;
  objectives: ObjectiveDef[];
  /** Score needed for 1, 2 and 3 stars. Finishing a level always earns at least one. */
  stars: [number, number, number];
  tip?: string;
}
