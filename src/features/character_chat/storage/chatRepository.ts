import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Character, ChatSettings, Conversation } from '../domain/types';

export const CHAT_DB_NAME = 'ooglop-chat';
const CHAT_DB_VERSION = 1;

interface StoredSettings {
  id: 'settings';
  settings: ChatSettings;
}

interface ChatDBSchema extends DBSchema {
  conversations: {
    key: string;
    value: Conversation;
    indexes: { 'by-updated': string };
  };
  settings: {
    key: string;
    value: StoredSettings;
  };
  characters: {
    key: string;
    value: Character;
  };
}

const devProxyEndpoint = '/llm-proxy/v1';
const productionEndpoint = 'http://llm-proxy.home.ts:8100/v1';

const defaultEndpoint = import.meta.env.DEV ? devProxyEndpoint : productionEndpoint;

const brokenDevEndpoints = new Set([
  'http://llm-proxy',
  'http://llm-proxy/v1',
  'http://llm-proxy/v1/completions',
  'https://llm-proxy',
  'https://llm-proxy/v1',
  'https://llm-proxy/v1/completions',
  'llm-proxy',
  'llm-proxy/v1',
  'llm-proxy/v1/completions',
  'http://llm-proxy.home.ts:8100',
  'http://llm-proxy.home.ts:8100/v1',
  'http://llm-proxy.home.ts:8100/v1/completions',
]);

/**
 * In development the browser must call the Vite proxy by path. A saved
 * absolute endpoint (and the common "http://llm-proxy/v1" typo) bypasses it
 * and is blocked by CORS or cannot resolve, so point those at /llm-proxy/v1.
 */
export const normalizeDevEndpoint = (
  endpoint: string,
  isDev: boolean,
): string => {
  if (!isDev) return endpoint;
  const trimmed = endpoint.trim().replace(/\/+$/, '');
  return brokenDevEndpoints.has(trimmed) ? devProxyEndpoint : endpoint;
};

export const defaultChatSettings: ChatSettings = {
  endpoint: defaultEndpoint,
  apiMode: 'text',
  apiKey: '',
  model: 'sillytavern',
  userName: 'You',
  stream: true,
  temperature: 0.9,
  maxTokens: 400,
  autoSpeak: true,
};

export interface ChatRepository {
  listConversations(): Promise<Conversation[]>;
  getConversation(id: string): Promise<Conversation | undefined>;
  saveConversation(conversation: Conversation): Promise<void>;
  deleteConversation(id: string): Promise<void>;
  loadSettings(): Promise<ChatSettings | undefined>;
  saveSettings(settings: ChatSettings): Promise<void>;
  listCharacters(): Promise<Character[]>;
  saveCharacter(character: Character): Promise<void>;
  deleteCharacter(id: string): Promise<void>;
  close(): Promise<void>;
}

export const createChatRepository = (dbName = CHAT_DB_NAME): ChatRepository => {
  let dbPromise: Promise<IDBPDatabase<ChatDBSchema>> | undefined;

  const db = (): Promise<IDBPDatabase<ChatDBSchema>> => {
    if (!dbPromise) {
      dbPromise = openDB<ChatDBSchema>(dbName, CHAT_DB_VERSION, {
        upgrade(database) {
          if (!database.objectStoreNames.contains('conversations')) {
            const conversations = database.createObjectStore('conversations', {
              keyPath: 'id',
            });
            conversations.createIndex('by-updated', 'updatedAt');
          }
          if (!database.objectStoreNames.contains('settings')) {
            database.createObjectStore('settings', { keyPath: 'id' });
          }
          if (!database.objectStoreNames.contains('characters')) {
            database.createObjectStore('characters', { keyPath: 'id' });
          }
        },
      });
    }
    return dbPromise;
  };

  return {
    async listConversations() {
      const database = await db();
      const conversations = await database.getAll('conversations');
      return conversations.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async getConversation(id) {
      return (await db()).get('conversations', id);
    },
    async saveConversation(conversation) {
      await (await db()).put('conversations', conversation);
    },
    async deleteConversation(id) {
      await (await db()).delete('conversations', id);
    },
    async loadSettings() {
      const stored = await (await db()).get('settings', 'settings');
      return stored?.settings;
    },
    async saveSettings(settings) {
      await (await db()).put('settings', { id: 'settings', settings });
    },
    async listCharacters() {
      return (await db()).getAll('characters');
    },
    async saveCharacter(character) {
      await (await db()).put('characters', character);
    },
    async deleteCharacter(id) {
      await (await db()).delete('characters', id);
    },
    async close() {
      const database = await dbPromise;
      database?.close();
      dbPromise = undefined;
    },
  };
};

export const chatRepository = createChatRepository();
