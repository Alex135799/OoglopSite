#!/usr/bin/env node
// Copy and normalize SillyTavern character cards from the sibling
// mediaserver-dockerized package into the character_chat feature.
//
// Usage:
//   npm run sync:characters
//   ST_CARDS_DIR=/path/to/.st-cards npm run sync:characters
//
// The output files are committed so the site builds without the sibling repo.
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultCardsDir = path.resolve(repoRoot, '..', 'mediaserver-dockerized', '.st-cards');
const cardsDir = path.resolve(process.env.ST_CARDS_DIR ?? defaultCardsDir);
const outDir = path.join(repoRoot, 'src', 'features', 'character_chat', 'characters');

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const asRecord = (value) => (isRecord(value) ? value : undefined);
const asString = (value) => (typeof value === 'string' ? value : '');
const asStringArray = (value) =>
  Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
const asNumber = (value, fallback) => {
  const number = typeof value === 'number' ? value : Number.parseFloat(asString(value));
  return Number.isFinite(number) ? number : fallback;
};
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const slugify = (value) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'character';

const normalizeDepth = (value) => {
  const depth = asRecord(value);
  if (!depth) return undefined;
  const prompt = asString(depth.prompt).trim();
  if (!prompt) return undefined;
  const role = asString(depth.role) || 'system';
  return {
    prompt,
    depth: clamp(Math.round(asNumber(depth.depth, 4)), 0, 50),
    role: role === 'user' || role === 'assistant' ? role : 'system',
  };
};

const normalizeBook = (value) => {
  const book = asRecord(value);
  if (!book) return undefined;
  const entries = Array.isArray(book.entries) ? book.entries : [];
  const normalized = entries
    .map((entry) => {
      const raw = asRecord(entry);
      if (!raw) return undefined;
      const content = asString(raw.content).trim();
      if (!content) return undefined;
      return {
        keys: asStringArray(raw.keys ?? raw.key).map((key) => key.trim()).filter(Boolean),
        secondaryKeys: asStringArray(raw.secondary_keys ?? raw.secondaryKeys)
          .map((key) => key.trim())
          .filter(Boolean),
        content,
        comment: asString(raw.comment) || undefined,
        enabled: raw.enabled !== false,
        constant: raw.constant === true,
        selective: raw.selective !== false,
        insertionOrder: asNumber(raw.insertion_order ?? raw.insertionOrder, 100),
        caseSensitive:
          asRecord(raw.extensions)?.case_sensitive === true ||
          raw.case_sensitive === true ||
          raw.caseSensitive === true,
      };
    })
    .filter(Boolean);
  if (!normalized.length) return undefined;
  return {
    name: asString(book.name) || undefined,
    entries: normalized,
  };
};

const normalize = (raw, file) => {
  if (!isRecord(raw)) throw new Error('card JSON must be an object');
  const data = asRecord(raw.data) ?? raw;
  const extensions = asRecord(data.extensions) ?? asRecord(raw.extensions) ?? {};
  const name = asString(data.name) || asString(raw.name);
  if (!name) throw new Error('card is missing a name');
  const id = asString(raw.id) || slugify(name);
  const avatar = asString(data.avatar) || asString(raw.avatar);
  return {
    id,
    name,
    description: asString(data.description),
    personality: asString(data.personality),
    scenario: asString(data.scenario),
    firstMessage: asString(data.first_mes ?? data.firstMessage ?? raw.first_mes),
    alternateGreetings: asStringArray(
      data.alternate_greetings ?? data.alternateGreetings ?? raw.alternate_greetings,
    ),
    exampleMessages: asString(data.mes_example ?? data.exampleMessages ?? raw.mes_example),
    systemPrompt: asString(data.system_prompt ?? data.systemPrompt ?? raw.system_prompt),
    postHistoryInstructions: asString(
      data.post_history_instructions ?? data.postHistoryInstructions ?? raw.post_history_instructions,
    ),
    creatorNotes: asString(
      data.creator_notes ?? data.creatorNotes ?? data.creatorcomment ?? raw.creatorcomment,
    ),
    tags: asStringArray(data.tags ?? raw.tags),
    talkativeness: clamp(
      asNumber(extensions.talkativeness ?? data.talkativeness ?? raw.talkativeness, 0.5),
      0,
      1,
    ),
    depthPrompt: normalizeDepth(
      extensions.depth_prompt ?? extensions.depthPrompt ?? data.depth_prompt,
    ),
    characterBook: normalizeBook(data.character_book ?? data.characterBook ?? raw.character_book),
    avatar: avatar && avatar !== 'none' ? avatar : undefined,
    sourceFile: path.basename(file),
  };
};

const main = async () => {
  if (!existsSync(cardsDir)) {
    throw new Error(
      `character card directory not found: ${cardsDir}\n` +
        'Pass ST_CARDS_DIR or check out mediaserver-dockerized next to this repository.',
    );
  }
  await mkdir(outDir, { recursive: true });
  const files = (await readdir(cardsDir))
    .filter((file) => file.toLowerCase().endsWith('.json'))
    .sort();
  if (!files.length) throw new Error(`no .json character cards in ${cardsDir}`);

  const written = [];
  for (const file of files) {
    const raw = JSON.parse(await readFile(path.join(cardsDir, file), 'utf8'));
    const card = normalize(raw, file);
    const target = path.join(outDir, `${card.id}.json`);
    await writeFile(target, `${JSON.stringify(card, null, 2)}\n`, 'utf8');
    written.push(`${card.name} -> ${path.relative(repoRoot, target)}`);
  }
  console.log(`Synced ${written.length} character card(s) from ${cardsDir}`);
  for (const line of written) console.log(`  ${line}`);
};

main().catch((error) => {
  console.error(`sync-st-cards: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
