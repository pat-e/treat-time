import { describe, expect, it } from 'vitest';
import { hasAvailableMove } from '../client/engine/board';
import { simulateLevel } from '../client/engine/bot';
import { createCampaignGame } from '../client/engine/game';
import {
  HANDMADE_COUNT,
  generateLevel,
  getChapter,
  getLevel,
  isBossLevel,
  starsForScore,
} from '../client/engine/levels';
import type { LevelDef } from '../client/engine/types';

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

function checkLevel(def: LevelDef): void {
  const game = createCampaignGame(def);
  const has = (chars: string): boolean => def.layout.some((r) => [...r].some((c) => chars.includes(c)));
  expect(def.objectives.length).toBeGreaterThan(0);
  expect(game.objectives.every((o) => o.target > 0)).toBe(true);
  expect(hasAvailableMove(game.board)).toBe(true);
  expect(def.moves).toBeGreaterThanOrEqual(8);
  expect(def.moves).toBeLessThanOrEqual(45);
  expect(def.stars[0]).toBeLessThan(def.stars[1]);
  expect(def.stars[1]).toBeLessThan(def.stars[2]);
  // Drop items without a goal could never leave the board.
  if (has('d')) expect(def.objectives.some((o) => o.type === 'drops')).toBe(true);
  for (const o of def.objectives) {
    if (o.type === 'collect') expect(def.colors).toContain(o.color);
  }
  expect(def.objectives.some((o) => o.type === 'villain')).toBe(isBossLevel(def.id));
}

describe('handmade levels', () => {
  it('has 25 of them in five chapters', () => {
    expect(HANDMADE_COUNT).toBe(25);
    expect(range(1, 5).map((c) => getChapter(c).name)).toEqual([
      'Cozy Kitchen',
      'Sunny Patio',
      'Garden Patch',
      'Pondside Picnic',
      'Midnight Rooftop',
    ]);
    expect(new Set(range(1, 5).map((c) => getChapter(c).villain)).size).toBe(5);
  });

  it.each(range(1, 25))('level %i is well-formed and winnable', (level) => {
    const def = getLevel(level);
    checkLevel(def);
    const wins = range(100, 107).filter((a) => simulateLevel(def, a).status === 'won').length;
    expect(wins).toBeGreaterThanOrEqual(6);
  });
});

describe('endless campaign', () => {
  it('is deterministic', () => {
    for (const level of [26, 30, 77, 1234]) {
      expect(generateLevel(level)).toEqual(generateLevel(level));
    }
    expect(generateLevel(26).layout).not.toEqual(generateLevel(27).layout);
  });

  it.each(range(26, 65))('level %i is well-formed and has been beaten by the bot', (level) => {
    const def = getLevel(level);
    checkLevel(def);
    expect(simulateLevel(def, 0).status).toBe('won');
  });

  it.each([100, 250, 999, 1000, 5000, 100_000])('still works at level %i', (level) => {
    const def = getLevel(level);
    checkLevel(def);
    expect(simulateLevel(def, 0).status).toBe('won');
  });

  it('cycles themes and villains with a boss every fifth level', () => {
    const villainOf = (level: number): string | undefined => {
      const o = getLevel(level).objectives.find((x) => x.type === 'villain');
      return o?.type === 'villain' ? o.villain : undefined;
    };
    expect([30, 35, 40, 45, 50, 55].map(villainOf)).toEqual([
      'squirrel',
      'hedgehog',
      'crow',
      'frog',
      'raccoon',
      'squirrel',
    ]);
    expect(getChapter(6)).toMatchObject({ theme: 0, name: 'Cozy Kitchen 2' });
  });

  it('rejects nonsense level numbers', () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) expect(() => getLevel(bad)).toThrow();
  });
});

describe('stars', () => {
  it('always awards at least one', () => {
    const def = { stars: [100, 200, 300] as [number, number, number] };
    expect([0, 199, 200, 299, 300].map((s) => starsForScore(def, s))).toEqual([1, 1, 2, 2, 3]);
  });
});
