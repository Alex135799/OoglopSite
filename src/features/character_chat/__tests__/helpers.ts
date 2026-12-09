import { vi } from 'vitest';
import type {
  Character,
  ChatMessage,
  ChatSettings,
  Conversation,
} from '../domain/types';
import {
  defaultChatSettings,
  type ChatRepository,
} from '../storage/chatRepository';

let counter = 0;

export const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  id: overrides.id ?? `character-${counter += 1}`,
  name: 'Sara',
  description: 'A test character',
  personality: 'Curious and sharp',
  scenario: 'A quiet room',
  firstMessage: 'Hello there',
  alternateGreetings: [],
  exampleMessages: '',
  systemPrompt: '',
  postHistoryInstructions: '',
  creatorNotes: '',
  tags: ['test'],
  talkativeness: 0.5,
  ...overrides,
});

export const makeMessage = (overrides: Partial<ChatMessage> = {}): ChatMessage => ({
  id: overrides.id ?? `message-${counter += 1}`,
  role: 'user',
  text: 'hello',
  createdAt: new Date('2026-01-01T00:00:00Z').toISOString(),
  status: 'complete',
  ...overrides,
});

export const makeConversation = (
  overrides: Partial<Conversation> = {},
): Conversation => ({
  id: overrides.id ?? `conversation-${counter += 1}`,
  kind: 'single',
  title: 'Sara',
  characterIds: ['sara'],
  messages: [],
  createdAt: new Date('2026-01-01T00:00:00Z').toISOString(),
  updatedAt: new Date('2026-01-01T00:00:00Z').toISOString(),
  ...overrides,
});

export interface MemoryRepositoryState {
  conversations: Conversation[];
  settings?: ChatSettings;
  characters: Character[];
}

export interface MemoryRepository {
  repository: ChatRepository;
  state: MemoryRepositoryState;
}

export const makeRepository = ({
  conversations = [],
  settings,
  characters = [],
}: Partial<MemoryRepositoryState> = {}): MemoryRepository => {
  const state: MemoryRepositoryState = {
    conversations: [...conversations],
    settings,
    characters: [...characters],
  };
  const repository: ChatRepository = {
    listConversations: vi.fn(async () => [...state.conversations]),
    getConversation: vi.fn(async (id) =>
      state.conversations.find((conversation) => conversation.id === id),
    ),
    saveConversation: vi.fn(async (conversation) => {
      state.conversations = [
        ...state.conversations.filter((item) => item.id !== conversation.id),
        conversation,
      ];
    }),
    deleteConversation: vi.fn(async (id) => {
      state.conversations = state.conversations.filter(
        (conversation) => conversation.id !== id,
      );
    }),
    loadSettings: vi.fn(async () => state.settings),
    saveSettings: vi.fn(async (next) => {
      state.settings = next;
    }),
    listCharacters: vi.fn(async () => [...state.characters]),
    saveCharacter: vi.fn(async (character) => {
      state.characters = [
        ...state.characters.filter((item) => item.id !== character.id),
        character,
      ];
    }),
    deleteCharacter: vi.fn(async (id) => {
      state.characters = state.characters.filter((character) => character.id !== id);
    }),
    close: vi.fn(async () => undefined),
  };
  return { repository, state };
};

export const defaultSettings = (overrides: Partial<ChatSettings> = {}): ChatSettings => ({
  ...defaultChatSettings,
  ...overrides,
});
