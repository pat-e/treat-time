/**
 * Prints the TUNING table for client/engine/levels.ts. Run it after editing a handmade level:
 *   npm run calibrate
 */
import { HANDMADE_COUNT, balanceLevel, handmadeDraft } from '../client/engine/levels';

for (let level = 1; level <= HANDMADE_COUNT; level++) {
  const def = handmadeDraft(level);
  // Early levels are more generous.
  const slack = level <= 5 ? 1.7 : level <= 10 ? 1.55 : 1.45;
  const balance = balanceLevel(def, { attempts: 24, slack, extra: level <= 5 ? 6 : 3, cap: 80 });
  if (!balance) throw new Error(`Level ${level} (${def.name}) is not reliably winnable`);
  console.log(`  [${balance.moves}, ${balance.stars[1]}, ${balance.stars[2]}], // ${level} ${def.name}`);
}
