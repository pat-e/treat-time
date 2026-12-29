import { describe, expect, it } from 'vitest';
import { Rng, hashSeed } from '../client/engine/rng';

describe('Rng', () => {
  it('is deterministic and resumable from its state', () => {
    const a = new Rng(42);
    const first = Array.from({ length: 5 }, () => a.next());
    const b = new Rng(42);
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(first);
    const resumed = new Rng(a.state);
    expect(resumed.next()).toBe(a.next());
  });

  it('stays in range and covers it', () => {
    const rng = new Rng(7);
    const seen = new Set(Array.from({ length: 500 }, () => rng.int(2, 6)));
    expect([...seen].sort()).toEqual([2, 3, 4, 5, 6]);
  });

  it('shuffles without losing items or touching the input', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = new Rng(3).shuffle(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(out.slice().sort()).toEqual(input);
    expect(out).not.toEqual(input);
  });

  it('refuses to pick from nothing', () => {
    expect(() => new Rng(1).pick([])).toThrow();
  });

  it('hashes neighbouring seeds apart', () => {
    const seeds = new Set(Array.from({ length: 1000 }, (_, i) => hashSeed(i, 1)));
    expect(seeds.size).toBe(1000);
  });
});
