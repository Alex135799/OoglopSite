import { normalizeCharacter } from '../domain/characterCard';
import type { Character } from '../domain/types';

const cardModules = import.meta.glob('./*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

export const builtInCharacters: Character[] = Object.entries(cardModules)
  .map(([path, raw]) => normalizeCharacter(raw, path.split('/').pop() ?? path))
  .sort((a, b) => a.name.localeCompare(b.name));

export const builtInCharacterIds = new Set(builtInCharacters.map((character) => character.id));
