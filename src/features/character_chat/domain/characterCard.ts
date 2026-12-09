import type {
  Character,
  CharacterBook,
  CharacterBookEntry,
  CharacterDepthPrompt,
} from './types';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  isRecord(value) ? value : undefined;

const pickString = (record: Record<string, unknown>, ...keys: string[]): string => {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string') return value;
  }
  return '';
};

const pickStringArray = (record: Record<string, unknown>, ...keys: string[]): string[] => {
  for (const key of keys) {
    const value = record[key];
    if (Array.isArray(value)) {
      return value.filter((item): item is string => typeof item === 'string');
    }
  }
  return [];
};

const pickNumber = (
  record: Record<string, unknown>,
  fallback: number,
  ...keys: string[]
): number => {
  for (const key of keys) {
    const value = record[key];
    const number = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
    if (Number.isFinite(number)) return number;
  }
  return fallback;
};

const pickRecord = (
  record: Record<string, unknown>,
  ...keys: string[]
): Record<string, unknown> | undefined => {
  for (const key of keys) {
    const value = asRecord(record[key]);
    if (value) return value;
  }
  return undefined;
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'character';

const normalizeDepthPrompt = (value: unknown): CharacterDepthPrompt | undefined => {
  const depth = asRecord(value);
  if (!depth) return undefined;
  const prompt = pickString(depth, 'prompt').trim();
  if (!prompt) return undefined;
  const role = pickString(depth, 'role');
  return {
    prompt,
    depth: clamp(Math.round(pickNumber(depth, 4, 'depth')), 0, 50),
    role: role === 'user' || role === 'assistant' ? role : 'system',
  };
};

const normalizeBookEntry = (value: unknown): CharacterBookEntry | undefined => {
  const entry = asRecord(value);
  if (!entry) return undefined;
  const content = pickString(entry, 'content').trim();
  if (!content) return undefined;
  const extensions = asRecord(entry.extensions);
  return {
    keys: pickStringArray(entry, 'keys', 'key')
      .map((key) => key.trim())
      .filter(Boolean),
    secondaryKeys: pickStringArray(entry, 'secondaryKeys', 'secondary_keys')
      .map((key) => key.trim())
      .filter(Boolean),
    content,
    comment: pickString(entry, 'comment') || undefined,
    enabled: entry.enabled !== false,
    constant: entry.constant === true,
    selective: entry.selective !== false,
    insertionOrder: pickNumber(entry, 100, 'insertionOrder', 'insertion_order'),
    caseSensitive:
      extensions?.case_sensitive === true ||
      entry.case_sensitive === true ||
      entry.caseSensitive === true,
  };
};

const normalizeCharacterBook = (value: unknown): CharacterBook | undefined => {
  const book = asRecord(value);
  if (!book) return undefined;
  const entries = Array.isArray(book.entries) ? book.entries : [];
  const normalized = entries
    .map(normalizeBookEntry)
    .filter((entry): entry is CharacterBookEntry => entry !== undefined);
  if (!normalized.length) return undefined;
  return {
    name: pickString(book, 'name') || undefined,
    entries: normalized.sort((a, b) => a.insertionOrder - b.insertionOrder),
  };
};

/**
 * Normalize a SillyTavern character card (V2/V3 JSON, or one of the
 * pre-flattened files produced by scripts/sync-st-cards.mjs).
 */
export const normalizeCharacter = (raw: unknown, fallbackId?: string): Character => {
  const root = asRecord(raw);
  if (!root) throw new Error('Character card must be a JSON object');

  const data = asRecord(root.data) ?? root;
  const extensions = asRecord(data.extensions) ?? asRecord(root.extensions) ?? {};
  const name = pickString(data, 'name') || pickString(root, 'name');
  if (!name.trim()) throw new Error('Character card is missing a name');

  const rawAvatar = pickString(data, 'avatar') || pickString(root, 'avatar');
  const avatar =
    rawAvatar && rawAvatar !== 'none' && rawAvatar.trim() ? rawAvatar.trim() : undefined;

  return {
    id:
      pickString(root, 'id') ||
      (fallbackId ? slugify(fallbackId.replace(/\.json$/i, '')) : slugify(name)),
    name: name.trim(),
    description: pickString(data, 'description'),
    personality: pickString(data, 'personality'),
    scenario: pickString(data, 'scenario'),
    firstMessage:
      pickString(data, 'firstMessage', 'first_mes') ||
      pickString(root, 'firstMessage', 'first_mes'),
    alternateGreetings: pickStringArray(
      data,
      'alternateGreetings',
      'alternate_greetings',
    ).length
      ? pickStringArray(data, 'alternateGreetings', 'alternate_greetings')
      : pickStringArray(root, 'alternateGreetings', 'alternate_greetings'),
    exampleMessages:
      pickString(data, 'exampleMessages', 'mes_example') ||
      pickString(root, 'exampleMessages', 'mes_example'),
    systemPrompt:
      pickString(data, 'systemPrompt', 'system_prompt') ||
      pickString(root, 'systemPrompt', 'system_prompt'),
    postHistoryInstructions:
      pickString(data, 'postHistoryInstructions', 'post_history_instructions') ||
      pickString(root, 'postHistoryInstructions', 'post_history_instructions'),
    creatorNotes:
      pickString(data, 'creatorNotes', 'creator_notes', 'creatorcomment') ||
      pickString(root, 'creatorNotes', 'creator_notes', 'creatorcomment'),
    tags: pickStringArray(data, 'tags').length
      ? pickStringArray(data, 'tags')
      : pickStringArray(root, 'tags'),
    talkativeness: clamp(
      pickNumber(extensions, pickNumber(data, pickNumber(root, 0.5, 'talkativeness'), 'talkativeness'), 'talkativeness'),
      0,
      1,
    ),
    depthPrompt: normalizeDepthPrompt(
      pickRecord(extensions, 'depthPrompt', 'depth_prompt') ??
        pickRecord(data, 'depthPrompt', 'depth_prompt') ??
        pickRecord(root, 'depthPrompt', 'depth_prompt'),
    ),
    characterBook: normalizeCharacterBook(
      pickRecord(data, 'characterBook', 'character_book') ??
        pickRecord(root, 'characterBook', 'character_book'),
    ),
    avatar,
    sourceFile: pickString(root, 'sourceFile') || undefined,
  };
};

export const characterCardId = (raw: unknown): string | undefined => {
  try {
    return normalizeCharacter(raw).id;
  } catch {
    return undefined;
  }
};
