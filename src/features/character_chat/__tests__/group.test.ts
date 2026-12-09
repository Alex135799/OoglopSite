import { describe, expect, it } from 'vitest';
import { pickGroupSpeaker } from '../domain/group';
import {
  conversationTitle,
  createConversation,
  createMessage,
} from '../domain/factory';
import { makeCharacter } from './helpers';

describe('pickGroupSpeaker', () => {
  const quiet = makeCharacter({ id: 'quiet', name: 'Quiet', talkativeness: 0 });
  const loud = makeCharacter({ id: 'loud', name: 'Loud', talkativeness: 1 });

  it('handles empty and single-character groups', () => {
    expect(pickGroupSpeaker([], undefined, () => 0)).toBeUndefined();
    expect(pickGroupSpeaker([quiet], undefined, () => 0.9)).toBe(quiet);
  });

  it('does not pick the previous speaker when there is another option', () => {
    expect(pickGroupSpeaker([quiet, loud], 'quiet', () => 0)).toBe(loud);
    expect(pickGroupSpeaker([quiet, loud], 'loud', () => 0)).toBe(quiet);
  });

  it('weights talkativeness', () => {
    expect(pickGroupSpeaker([quiet, loud], undefined, () => 0)).toBe(quiet);
    expect(pickGroupSpeaker([quiet, loud], undefined, () => 0.99)).toBe(loud);
  });
});

describe('conversation factory', () => {
  it('creates a single conversation with the greeting', () => {
    const character = makeCharacter({
      id: 'sara',
      name: 'Sara',
      firstMessage: 'Hello!',
    });
    const conversation = createConversation([character], 'single', undefined, () => 0);
    expect(conversation.kind).toBe('single');
    expect(conversation.title).toBe('Sara');
    expect(conversation.characterIds).toEqual(['sara']);
    expect(conversation.messages).toHaveLength(1);
    expect(conversation.messages[0].text).toBe('Hello!');
    expect(conversation.messages[0].characterId).toBe('sara');
    expect(conversation.lastSpeakerId).toBe('sara');
  });

  it('creates group titles and greetings', () => {
    const sara = makeCharacter({ id: 'sara', name: 'Sara', firstMessage: 'Hi' });
    const sera = makeCharacter({ id: 'seraphina', name: 'Seraphina' });
    const third = makeCharacter({ id: 'third', name: 'Third' });
    expect(conversationTitle([sara, sera], 'group')).toBe('Sara & Seraphina');
    expect(conversationTitle([sara, sera, third], 'group')).toBe('Sara + 2 others');
    const conversation = createConversation([sara, sera, third], 'group', '  My group  ', () => 0);
    expect(conversation.title).toBe('My group');
    expect(conversation.kind).toBe('group');
    expect(conversation.messages).toHaveLength(1);
    expect(conversation.messages[0].text).toBe('Hi');
  });

  it('creates user messages without a character', () => {
    const message = createMessage({ role: 'user', text: 'hey' });
    expect(message.role).toBe('user');
    expect(message.characterId).toBeUndefined();
    expect(message.status).toBe('complete');
  });
});
