import { describe, expect, it } from 'vitest';
import sara from '../characters/sara.json';
import { normalizeCharacter } from '../domain/characterCard';

describe('normalizeCharacter', () => {
  it('normalizes a synced card file', () => {
    const character = normalizeCharacter(sara);
    expect(character.id).toBe('sara');
    expect(character.name).toBe('Sara');
    expect(character.talkativeness).toBeCloseTo(0.2);
    expect(character.depthPrompt?.prompt).toContain('Image Sending Rules');
    expect(character.depthPrompt?.depth).toBe(4);
    expect(character.firstMessage).toContain('Sara');
    expect(character.tags).toContain('female');
  });

  it('normalizes a raw V3 card with nested data and snake_case fields', () => {
    const character = normalizeCharacter({
      spec: 'chara_card_v3',
      data: {
        name: 'Test Bot',
        description: 'A test description',
        personality: 'Curious',
        scenario: 'A lab',
        first_mes: 'Hello there',
        alternate_greetings: ['Hi again'],
        mes_example: '<START>\n{{user}}: hi\n{{char}}: hello',
        system_prompt: 'Stay in character',
        post_history_instructions: 'Be brief',
        creator_notes: 'Notes',
        tags: ['test', 42, 'bot'],
        extensions: {
          talkativeness: '0.8',
          depth_prompt: { prompt: 'Deep instruction', depth: '2', role: 'assistant' },
        },
        character_book: {
          name: 'Lore',
          entries: [
            {
              keys: ['eldoria'],
              secondary_keys: [],
              content: 'A magic forest',
              enabled: true,
              constant: false,
              insertion_order: 30,
            },
            {
              keys: ['ignored'],
              content: 'Disabled entry',
              enabled: false,
            },
          ],
        },
      },
    });

    expect(character.id).toBe('test-bot');
    expect(character.name).toBe('Test Bot');
    expect(character.firstMessage).toBe('Hello there');
    expect(character.alternateGreetings).toEqual(['Hi again']);
    expect(character.exampleMessages).toContain('{{char}}');
    expect(character.tags).toEqual(['test', 'bot']);
    expect(character.talkativeness).toBeCloseTo(0.8);
    expect(character.depthPrompt).toEqual({
      prompt: 'Deep instruction',
      depth: 2,
      role: 'assistant',
    });
    expect(character.characterBook?.entries).toHaveLength(2);
    expect(character.characterBook?.entries[0].keys).toEqual(['eldoria']);
    expect(character.characterBook?.entries[1].enabled).toBe(false);
  });

  it('clamps talkativeness and ignores a "none" avatar', () => {
    const character = normalizeCharacter({
      name: 'Clamp',
      talkativeness: 4,
      avatar: 'none',
    });
    expect(character.talkativeness).toBe(1);
    expect(character.avatar).toBeUndefined();
  });

  it('rejects cards without a name', () => {
    expect(() => normalizeCharacter({ description: 'no name' })).toThrow(/missing a name/);
    expect(() => normalizeCharacter('not a card')).toThrow(/JSON object/);
  });
});
