import { describe, expect, it } from 'vitest';
import {
  buildChatMessages,
  buildPrompt,
  collectLoreEntries,
  pickGreeting,
  sanitizeReply,
} from '../domain/prompt';
import { makeCharacter, makeMessage } from './helpers';

describe('buildPrompt', () => {
  const character = makeCharacter({
    id: 'sara',
    name: 'Sara',
    description: 'She likes {{user}}.',
    personality: 'Tricksy',
    scenario: 'A dorm room',
    firstMessage: 'Hi {{user}}',
    systemPrompt: 'You are {{char}}.',
    exampleMessages: '<START>\n{{user}}: hi\n{{char}}: hey',
    postHistoryInstructions: 'Be nice to {{user}}.',
    depthPrompt: { prompt: 'Depth note for {{char}}', depth: 1, role: 'system' },
  });

  it('builds a single-character prompt with card fields and history', () => {
    const prompt = buildPrompt({
      character,
      messages: [
        makeMessage({ role: 'user', text: 'hello' }),
        makeMessage({ role: 'character', text: 'hi back', characterName: 'Sara' }),
      ],
      userName: 'Alex',
    });

    expect(prompt).toContain('You are Sara.');
    expect(prompt).toContain('She likes Alex.');
    expect(prompt).toContain('### Example dialogue');
    expect(prompt).toContain('Alex: hello');
    expect(prompt).toContain('Sara: hi back');
    expect(prompt).toContain('Depth note for Sara');
    expect(prompt).toContain('Be nice to Alex.');
    expect(prompt).not.toContain('{{char}}');
    expect(prompt).not.toContain('{{user}}');
    expect(prompt.trimEnd().endsWith('Sara:')).toBe(true);

    const depthIndex = prompt.indexOf('Depth note for Sara');
    const lastHistoryIndex = prompt.lastIndexOf('Sara: hi back');
    expect(depthIndex).toBeLessThan(lastHistoryIndex);
  });

  it('adds group rules and the other participants', () => {
    const other = makeCharacter({
      id: 'seraphina',
      name: 'Seraphina',
      description: 'A forest guardian',
      personality: 'Kind',
    });
    const prompt = buildPrompt({
      character,
      participants: [character, other],
      messages: [makeMessage({ role: 'user', text: 'hello everyone' })],
      userName: 'Alex',
      group: true,
    });

    expect(prompt).toContain('### Group chat rules');
    expect(prompt).toContain('Other participants: Seraphina');
    expect(prompt).toContain('### Other people in the group chat');
    expect(prompt).toContain('Seraphina');
    expect(prompt).toContain('Never write dialogue');
    expect(prompt.trimEnd().endsWith('Sara:')).toBe(true);
  });
});

describe('buildChatMessages', () => {
  it('creates a system message and maps single-chat history to roles', () => {
    const character = makeCharacter({
      id: 'sara',
      name: 'Sara',
      description: 'A test character',
      systemPrompt: 'You are {{char}}.',
      postHistoryInstructions: 'Be nice to {{user}}.',
      depthPrompt: { prompt: 'Depth note for {{char}}', depth: 1, role: 'system' },
    });
    const messages = buildChatMessages({
      character,
      messages: [
        makeMessage({
          role: 'character',
          text: 'Hi there',
          characterId: 'sara',
          characterName: 'Sara',
        }),
        makeMessage({ role: 'user', text: 'hello' }),
      ],
      userName: 'Alex',
    });

    expect(messages[0].role).toBe('system');
    expect(messages[0].content).toContain('You are Sara.');
    expect(messages[0].content).toContain('Depth note for Sara');
    expect(messages[0].content).toContain('Be nice to Alex.');
    expect(messages[0].content).toContain('### Response rules');
    expect(messages.slice(1)).toEqual([
      { role: 'assistant', content: 'Hi there' },
      { role: 'user', content: 'hello' },
    ]);
  });

  it('maps other group speakers to named user messages', () => {
    const sara = makeCharacter({ id: 'sara', name: 'Sara' });
    const seraphina = makeCharacter({ id: 'seraphina', name: 'Seraphina' });
    const messages = buildChatMessages({
      character: sara,
      participants: [sara, seraphina],
      messages: [
        makeMessage({
          role: 'character',
          text: 'Hi from Sara',
          characterId: 'sara',
          characterName: 'Sara',
        }),
        makeMessage({
          role: 'character',
          text: 'Hi from Seraphina',
          characterId: 'seraphina',
          characterName: 'Seraphina',
        }),
        makeMessage({ role: 'user', text: 'hello everyone' }),
      ],
      userName: 'Alex',
      group: true,
    });

    expect(messages[0].content).toContain('### Group chat rules');
    expect(messages[0].content).toContain('Other participants: Seraphina');
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ role: 'assistant', content: 'Hi from Sara' }),
        expect.objectContaining({
          role: 'user',
          content: 'Seraphina: Hi from Seraphina',
        }),
        expect.objectContaining({ role: 'user', content: 'Alex: hello everyone' }),
      ]),
    );
  });

  it('adds a starter user message when the history is empty', () => {
    const character = makeCharacter({ id: 'sara', name: 'Sara', firstMessage: '' });
    const messages = buildChatMessages({
      character,
      messages: [],
      userName: 'Alex',
    });
    expect(messages).toHaveLength(2);
    expect(messages[1]).toEqual({
      role: 'user',
      content: 'Start the conversation as Sara.',
    });
  });
});

describe('collectLoreEntries', () => {
  const character = makeCharacter({
    characterBook: {
      name: 'Test lore',
      entries: [
        {
          keys: ['dragon'],
          secondaryKeys: [],
          content: 'Dragons live here',
          enabled: true,
          constant: false,
          selective: true,
          insertionOrder: 1,
          caseSensitive: false,
        },
        {
          keys: [],
          secondaryKeys: [],
          content: 'Always active',
          enabled: true,
          constant: true,
          selective: false,
          insertionOrder: 2,
          caseSensitive: false,
        },
        {
          keys: ['hidden'],
          secondaryKeys: [],
          content: 'Disabled lore',
          enabled: false,
          constant: false,
          selective: true,
          insertionOrder: 3,
          caseSensitive: false,
        },
        {
          keys: ['Eldoria'],
          secondaryKeys: [],
          content: 'Case sensitive lore',
          enabled: true,
          constant: false,
          selective: true,
          insertionOrder: 4,
          caseSensitive: true,
        },
      ],
    },
  });

  it('returns constant and keyword-triggered enabled entries', () => {
    const entries = collectLoreEntries(character, [
      makeMessage({ role: 'user', text: 'I saw a dragon near eldoria' }),
    ]);
    expect(entries.map((entry) => entry.content)).toEqual([
      'Dragons live here',
      'Always active',
    ]);
  });

  it('respects case sensitivity', () => {
    const entries = collectLoreEntries(character, [
      makeMessage({ role: 'user', text: 'Eldoria is beautiful' }),
    ]);
    expect(entries.some((entry) => entry.content === 'Case sensitive lore')).toBe(true);
  });
});

describe('sanitizeReply', () => {
  it('strips speaker prefixes and replaces card tokens', () => {
    expect(sanitizeReply('Sara: hello {{user}} and {{char}} <START>', 'Sara', 'Alex')).toBe(
      'hello Alex and Sara',
    );
    expect(sanitizeReply('<START>\nSara: Hi', 'Sara')).toBe('Hi');
    expect(sanitizeReply('  plain reply  ', 'Sara')).toBe('plain reply');
  });
});

describe('pickGreeting', () => {
  it('picks the first message or an alternate greeting', () => {
    const character = makeCharacter({ firstMessage: 'first', alternateGreetings: ['second'] });
    expect(pickGreeting(character, () => 0)).toBe('first');
    expect(pickGreeting(character, () => 0.99)).toBe('second');
  });

  it('returns an empty string when there are no greetings', () => {
    expect(pickGreeting(makeCharacter({ firstMessage: '', alternateGreetings: [] }))).toBe('');
  });
});
