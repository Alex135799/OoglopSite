import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { deleteDB } from 'idb';
import {
  createChatRepository,
  defaultChatSettings,
  normalizeDevEndpoint,
  type ChatRepository,
} from '../storage/chatRepository';
import { makeCharacter, makeConversation, defaultSettings } from './helpers';

let counter = 0;
const openRepositories: { repository: ChatRepository; name: string }[] = [];

const makeRepo = () => {
  const name = `ooglop-chat-test-${counter += 1}`;
  const repository = createChatRepository(name);
  openRepositories.push({ repository, name });
  return repository;
};

afterEach(async () => {
  for (const { repository, name } of openRepositories.splice(0)) {
    await repository.close();
    await deleteDB(name);
  }
});

describe('chat repository', () => {
  it('stores and lists conversations newest first', async () => {
    const repository = makeRepo();
    const older = makeConversation({
      id: 'older',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    const newer = makeConversation({
      id: 'newer',
      updatedAt: '2026-02-01T00:00:00.000Z',
    });
    await repository.saveConversation(older);
    await repository.saveConversation(newer);

    const conversations = await repository.listConversations();
    expect(conversations.map((conversation) => conversation.id)).toEqual(['newer', 'older']);
    expect((await repository.getConversation('older'))?.id).toBe('older');

    await repository.deleteConversation('older');
    expect(await repository.listConversations()).toHaveLength(1);
    expect(await repository.getConversation('older')).toBeUndefined();
  });

  it('stores settings and imported characters', async () => {
    const repository = makeRepo();
    expect(await repository.loadSettings()).toBeUndefined();

    const settings = defaultSettings({
      endpoint: 'http://example.test/v1',
      userName: 'Alex',
    });
    await repository.saveSettings(settings);
    expect(await repository.loadSettings()).toEqual(settings);

    const character = makeCharacter({ id: 'imported', name: 'Imported' });
    await repository.saveCharacter(character);
    expect(await repository.listCharacters()).toEqual([character]);

    await repository.deleteCharacter('imported');
    expect(await repository.listCharacters()).toEqual([]);
  });

  it('has a useful default endpoint', () => {
    expect(defaultChatSettings.endpoint).toContain('/v1');
    expect(defaultChatSettings.stream).toBe(true);
    expect(defaultChatSettings.autoSpeak).toBe(true);
  });

  it('repairs known-bad endpoints only in development', () => {
    expect(normalizeDevEndpoint('http://llm-proxy/v1', true)).toBe('/llm-proxy/v1');
    expect(normalizeDevEndpoint('http://llm-proxy', true)).toBe('/llm-proxy/v1');
    expect(normalizeDevEndpoint('http://llm-proxy.home.ts:8100/v1', true)).toBe(
      '/llm-proxy/v1',
    );
    expect(normalizeDevEndpoint('http://example.test/v1', true)).toBe(
      'http://example.test/v1',
    );
    expect(normalizeDevEndpoint('http://llm-proxy/v1', false)).toBe(
      'http://llm-proxy/v1',
    );
  });
});
