import type { Character } from './types';

/**
 * Pick the next group speaker. Talkativeness is a 0..1 card field; the previous
 * speaker is skipped when possible so one character does not monopolize a run.
 */
export const pickGroupSpeaker = (
  characters: Character[],
  lastSpeakerId: string | undefined,
  random: () => number = Math.random,
): Character | undefined => {
  if (!characters.length) return undefined;
  if (characters.length === 1) return characters[0];

  const withoutLast = lastSpeakerId
    ? characters.filter((character) => character.id !== lastSpeakerId)
    : characters;
  const pool = withoutLast.length ? withoutLast : characters;
  const weights = pool.map(
    (character) => 0.1 + Math.min(1, Math.max(0, character.talkativeness)),
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = random() * total;
  for (let index = 0; index < pool.length; index += 1) {
    roll -= weights[index];
    if (roll <= 0) return pool[index];
  }
  return pool[pool.length - 1];
};
