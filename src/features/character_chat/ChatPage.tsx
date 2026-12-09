import { useEffect, useMemo, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { builtInCharacterIds, builtInCharacters } from './characters';
import { completeText, CompletionError } from './api/completion';
import type {
  Character,
  ChatMessage,
  ChatSettings,
  Conversation,
} from './domain/types';
import {
  conversationTitle,
  createConversation,
  createId,
  createMessage,
} from './domain/factory';
import { buildChatMessages, buildPrompt, sanitizeReply } from './domain/prompt';
import { pickGroupSpeaker } from './domain/group';
import { readCharacterCardFile } from './domain/characterCardFile';
import {
  chatRepository,
  defaultChatSettings,
  normalizeDevEndpoint,
  type ChatRepository,
} from './storage/chatRepository';
import { ChatHeader } from './components/ChatHeader';
import { ConversationSidebar } from './components/ConversationSidebar';
import { MessageList } from './components/MessageList';
import { Composer } from './components/Composer';
import { CharacterPickerDialog } from './components/CharacterPickerDialog';
import { GroupDialog } from './components/GroupDialog';
import { SettingsDialog } from './components/SettingsDialog';
import { AddIcon, ChatIcon, GroupIcon } from './components/icons';

export interface ChatPageProps {
  repository?: ChatRepository;
  complete?: typeof completeText;
}

type GroupMode = 'create' | 'edit';

const mergeCharacters = (base: Character[], extra: Character[]): Character[] => {
  const map = new Map(base.map((character) => [character.id, character]));
  for (const character of extra) map.set(character.id, character);
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
};

const appendMessage = (conversation: Conversation, message: ChatMessage): Conversation => ({
  ...conversation,
  messages: [...conversation.messages, message],
  updatedAt: message.createdAt,
  lastSpeakerId:
    message.role === 'character' ? message.characterId : conversation.lastSpeakerId,
});

export const ChatPage = ({
  repository = chatRepository,
  complete = completeText,
}: ChatPageProps) => {
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down('md'));

  const [settings, setSettings] = useState<ChatSettings>(defaultChatSettings);
  const [characters, setCharacters] = useState<Character[]>(builtInCharacters);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [draft, setDraft] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerCreatesNew, setPickerCreatesNew] = useState(true);
  const [importError, setImportError] = useState<string | undefined>();
  const [importing, setImporting] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [groupMode, setGroupMode] = useState<GroupMode>('create');
  const [groupInitialIds, setGroupInitialIds] = useState<string[]>([]);
  const [groupInitialName, setGroupInitialName] = useState('');

  const conversationsRef = useRef<Conversation[]>([]);
  const busyRef = useRef(false);
  const abortRef = useRef<AbortController | undefined>(undefined);
  const loadedRef = useRef(false);
  const lastActiveRef = useRef<string | undefined>(undefined);

  const commitConversations = (next: Conversation[]) => {
    conversationsRef.current = next;
    setConversations(next);
  };

  const patchConversation = (
    id: string,
    updater: (conversation: Conversation) => Conversation,
  ): Conversation | undefined => {
    let updated: Conversation | undefined;
    const next = conversationsRef.current.map((conversation) => {
      if (conversation.id !== id) return conversation;
      updated = updater(conversation);
      return updated;
    });
    if (updated) commitConversations(next);
    return updated;
  };

  const persist = (conversation: Conversation) => {
    void repository.saveConversation(conversation).catch(() => {
      setError('Could not save this chat in the browser.');
    });
  };

  const activeConversation = conversations.find((conversation) => conversation.id === activeId);
  const charactersById = useMemo(
    () => new Map(characters.map((character) => [character.id, character])),
    [characters],
  );
  const participants = useMemo(
    () =>
      (activeConversation?.characterIds ?? [])
        .map((id) => charactersById.get(id))
        .filter((character): character is Character => character !== undefined),
    [activeConversation, charactersById],
  );
  const activeCharacterId =
    activeConversation?.kind === 'single' ? activeConversation.characterIds[0] : undefined;
  const sortedConversations = useMemo(
    () => [...conversations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [conversations],
  );

  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    void (async () => {
      try {
        const [storedSettings, imported, storedConversations] = await Promise.all([
          repository.loadSettings(),
          repository.listCharacters(),
          repository.listConversations(),
        ]);
        const merged = mergeCharacters(builtInCharacters, imported);
        setCharacters(merged);
        const loadedSettings = storedSettings
          ? { ...defaultChatSettings, ...storedSettings }
          : defaultChatSettings;
        const normalizedSettings = {
          ...loadedSettings,
          endpoint: normalizeDevEndpoint(loadedSettings.endpoint, import.meta.env.DEV),
        };
        setSettings(normalizedSettings);
        if (storedSettings && normalizedSettings.endpoint !== storedSettings.endpoint) {
          void repository.saveSettings(normalizedSettings).catch(() => undefined);
        }
        if (storedConversations.length) {
          commitConversations(storedConversations);
          setActiveId(storedConversations[0].id);
        } else if (merged.length) {
          const conversation = createConversation([merged[0]], 'single');
          commitConversations([conversation]);
          setActiveId(conversation.id);
          await repository.saveConversation(conversation);
        }
      } catch (cause) {
        setError(
          `Could not load saved chats. ${cause instanceof Error ? cause.message : ''}`.trim(),
        );
      } finally {
        setLoading(false);
      }
    })();
  }, [repository]);

  useEffect(() => {
    if (lastActiveRef.current && lastActiveRef.current !== activeId) {
      abortRef.current?.abort();
    }
    lastActiveRef.current = activeId;
  }, [activeId]);

  const activateConversation = (id: string) => {
    setActiveId(id);
    setDraft('');
    setError(undefined);
    if (mobile) setSidebarOpen(false);
  };

  const startSingleChat = (character: Character, forceNew: boolean) => {
    const existing = conversationsRef.current.find(
      (conversation) =>
        conversation.kind === 'single' && conversation.characterIds[0] === character.id,
    );
    if (!forceNew && existing) {
      activateConversation(existing.id);
    } else {
      const conversation = createConversation([character], 'single');
      commitConversations([conversation, ...conversationsRef.current]);
      setActiveId(conversation.id);
      setDraft('');
      setError(undefined);
      persist(conversation);
    }
    setPickerOpen(false);
    setSidebarOpen(false);
  };

  const openNewChat = () => {
    setPickerCreatesNew(true);
    setImportError(undefined);
    setPickerOpen(true);
    if (mobile) setSidebarOpen(false);
  };

  const openCharacterPicker = () => {
    setPickerCreatesNew(false);
    setImportError(undefined);
    setPickerOpen(true);
  };

  const openNewGroup = () => {
    setGroupMode('create');
    setGroupInitialIds([]);
    setGroupInitialName('');
    setGroupOpen(true);
    if (mobile) setSidebarOpen(false);
  };

  const openGroupSettings = () => {
    if (activeConversation?.kind === 'group') {
      setGroupMode('edit');
      setGroupInitialIds(activeConversation.characterIds);
      setGroupInitialName(activeConversation.title);
    } else {
      setGroupMode('create');
      setGroupInitialIds(activeConversation?.characterIds ?? []);
      setGroupInitialName('');
    }
    setGroupOpen(true);
  };

  const finishGroup = (characterIds: string[], name: string) => {
    const selected = characterIds
      .map((id) => charactersById.get(id))
      .filter((character): character is Character => character !== undefined);
    if (selected.length < 2) return;

    if (groupMode === 'edit' && activeConversation?.kind === 'group') {
      const lastSpeakerId =
        activeConversation.lastSpeakerId &&
        selected.some((character) => character.id === activeConversation.lastSpeakerId)
          ? activeConversation.lastSpeakerId
          : undefined;
      const next: Conversation = {
        ...activeConversation,
        characterIds: selected.map((character) => character.id),
        title: name.trim() || conversationTitle(selected, 'group'),
        updatedAt: new Date().toISOString(),
        lastSpeakerId,
      };
      patchConversation(activeConversation.id, () => next);
      persist(next);
    } else {
      const conversation = createConversation(selected, 'group', name);
      commitConversations([conversation, ...conversationsRef.current]);
      setActiveId(conversation.id);
      setDraft('');
      setError(undefined);
      persist(conversation);
    }
    setGroupOpen(false);
    if (mobile) setSidebarOpen(false);
  };

  const deleteConversation = (id: string) => {
    const remaining = conversationsRef.current.filter((conversation) => conversation.id !== id);
    commitConversations(remaining);
    void repository.deleteConversation(id).catch(() => setError('Could not delete this chat.'));
    if (activeId === id) {
      const next = [...remaining].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      setActiveId(next?.id);
      setDraft('');
      setError(undefined);
    }
  };

  const saveSettings = (next: ChatSettings) => {
    setSettings(next);
    setSettingsOpen(false);
    void repository.saveSettings(next).catch(() => setError('Could not save settings.'));
  };

  const toggleAutoSpeak = (value: boolean) => {
    const next = { ...settings, autoSpeak: value };
    setSettings(next);
    void repository.saveSettings(next).catch(() => undefined);
  };

  const handleImport = async (file: File) => {
    setImporting(true);
    setImportError(undefined);
    try {
      const parsed = await readCharacterCardFile(file);
      const saved = builtInCharacterIds.has(parsed.id)
        ? { ...parsed, id: `${parsed.id}-${Date.now()}` }
        : parsed;
      await repository.saveCharacter(saved);
      setCharacters((current) => mergeCharacters(current, [saved]));
    } catch (cause) {
      setImportError(cause instanceof Error ? cause.message : 'Could not import that card.');
    } finally {
      setImporting(false);
    }
  };

  const finalizeMessage = (
    conversationId: string,
    messageId: string,
    text: string,
    status: 'complete' | 'error',
    errorMessage?: string,
  ) => {
    const next = patchConversation(conversationId, (conversation) => ({
      ...conversation,
      messages: conversation.messages.map((message) =>
        message.id === messageId
          ? { ...message, text: text || message.text, status, error: errorMessage }
          : message,
      ),
      updatedAt: new Date().toISOString(),
    }));
    if (next) persist(next);
    return next;
  };

  const removeMessage = (conversationId: string, messageId: string) => {
    const next = patchConversation(conversationId, (conversation) => ({
      ...conversation,
      messages: conversation.messages.filter((message) => message.id !== messageId),
      updatedAt: new Date().toISOString(),
    }));
    if (next) persist(next);
    return next;
  };

  const generateReply = async (speaker: Character, base: Conversation) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(undefined);
    const controller = new AbortController();
    abortRef.current = controller;
    const placeholderId = createId('msg');
    const placeholder: ChatMessage = {
      id: placeholderId,
      role: 'character',
      characterId: speaker.id,
      characterName: speaker.name,
      text: '',
      createdAt: new Date().toISOString(),
      status: 'streaming',
    };
    commitConversations(
      conversationsRef.current.map((conversation) =>
        conversation.id === base.id ? appendMessage(base, placeholder) : conversation,
      ),
    );

    try {
      const promptOptions = {
        character: speaker,
        participants: base.characterIds
          .map((id) => charactersById.get(id))
          .filter((character): character is Character => character !== undefined),
        messages: base.messages,
        userName: settings.userName,
        group: base.kind === 'group',
      };
      const prompt =
        settings.apiMode === 'text' ? buildPrompt(promptOptions) : undefined;
      const messages =
        settings.apiMode === 'chat' ? buildChatMessages(promptOptions) : undefined;
      const stop = [
        `\n${settings.userName}:`,
        ...(base.kind === 'group'
          ? base.characterIds
              .map((id) => charactersById.get(id))
              .filter(
                (character): character is Character =>
                  character !== undefined && character.id !== speaker.id,
              )
              .map((character) => `\n${character.name}:`)
          : []),
      ];
      const result = await complete({
        endpoint: settings.endpoint,
        apiKey: settings.apiKey,
        model: settings.model,
        mode: settings.apiMode,
        prompt,
        messages,
        temperature: settings.temperature,
        maxTokens: settings.maxTokens,
        stop,
        stream: settings.stream,
        signal: controller.signal,
        onToken: settings.stream
          ? (token) => {
              patchConversation(base.id, (conversation) => ({
                ...conversation,
                messages: conversation.messages.map((message) =>
                  message.id === placeholderId
                    ? { ...message, text: message.text + token }
                    : message,
                ),
                updatedAt: new Date().toISOString(),
              }));
            }
          : undefined,
      });
      const currentText =
        conversationsRef.current
          .find((conversation) => conversation.id === base.id)
          ?.messages.find((message) => message.id === placeholderId)?.text ?? '';
      const raw = result.trim() ? result : currentText;
      const text = sanitizeReply(raw, speaker.name, settings.userName);
      if (!text.trim()) throw new Error('The model returned an empty reply.');
      finalizeMessage(base.id, placeholderId, text, 'complete');
    } catch (cause) {
      const aborted = cause instanceof CompletionError && cause.code === 'ABORTED';
      if (aborted) {
        const partial =
          conversationsRef.current
            .find((conversation) => conversation.id === base.id)
            ?.messages.find((message) => message.id === placeholderId)?.text ?? '';
        if (partial.trim()) {
          finalizeMessage(base.id, placeholderId, '', 'complete');
        } else {
          removeMessage(base.id, placeholderId);
        }
      } else {
        const message =
          cause instanceof Error ? cause.message : 'Could not generate a reply.';
        finalizeMessage(base.id, placeholderId, '', 'error', message);
        setError(message);
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = undefined;
      busyRef.current = false;
      setBusy(false);
    }
  };

  const sendMessage = async () => {
    const conversation = activeConversation;
    const text = draft.trim();
    if (!conversation || !text || busyRef.current) return;
    const userMessage = createMessage({ role: 'user', text });
    const withUser = appendMessage(conversation, userMessage);
    setDraft('');
    setError(undefined);
    commitConversations(
      conversationsRef.current.map((item) =>
        item.id === withUser.id ? withUser : item,
      ),
    );
    void repository.saveConversation(withUser).catch(() => setError('Could not save this chat.'));

    if (conversation.kind === 'single') {
      const speaker = participants[0];
      if (speaker) await generateReply(speaker, withUser);
    } else if (settings.autoSpeak) {
      const speaker = pickGroupSpeaker(participants, withUser.lastSpeakerId);
      if (speaker) await generateReply(speaker, withUser);
    }
  };

  const speak = async (character: Character) => {
    if (!activeConversation || busyRef.current) return;
    await generateReply(character, activeConversation);
  };

  const retryMessage = async (message: ChatMessage) => {
    if (!activeConversation || busyRef.current) return;
    const speaker = message.characterId
      ? charactersById.get(message.characterId)
      : undefined;
    if (!speaker) return;
    const base: Conversation = {
      ...activeConversation,
      messages: activeConversation.messages.filter((item) => item.id !== message.id),
    };
    commitConversations(
      conversationsRef.current.map((conversation) =>
        conversation.id === base.id ? base : conversation,
      ),
    );
    persist(base);
    await generateReply(speaker, base);
  };

  if (loading) {
    return (
      <Box sx={{ height: '100%', display: 'grid', placeItems: 'center' }}>
        <CircularProgress aria-label="Loading chats" />
      </Box>
    );
  }

  return (
    <Box
      sx={{
        display: 'flex',
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
        textAlign: 'left',
      }}
    >
      <ConversationSidebar
        open={sidebarOpen}
        mobile={mobile}
        characters={characters}
        conversations={sortedConversations}
        activeId={activeId}
        activeCharacterId={activeCharacterId}
        onClose={() => setSidebarOpen(false)}
        onSelectConversation={activateConversation}
        onSelectCharacter={(character) => startSingleChat(character, false)}
        onNewChat={openNewChat}
        onNewGroup={openNewGroup}
        onDeleteConversation={deleteConversation}
        onOpenSettings={() => {
          setSettingsOpen(true);
          if (mobile) setSidebarOpen(false);
        }}
      />

      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          bgcolor: 'background.default',
        }}
      >
        {activeConversation ? (
          <>
            <ChatHeader
              conversation={activeConversation}
              participants={participants}
              busy={busy}
              autoSpeak={settings.autoSpeak}
              onOpenSidebar={() => setSidebarOpen(true)}
              onOpenCharacters={openCharacterPicker}
              onOpenGroup={openGroupSettings}
              onOpenSettings={() => setSettingsOpen(true)}
              onNewChat={openNewChat}
              onSpeak={(character) => void speak(character)}
              onToggleAutoSpeak={toggleAutoSpeak}
            />
            {error && (
              <Alert
                severity="error"
                onClose={() => setError(undefined)}
                sx={{ borderRadius: 0 }}
              >
                {error}
              </Alert>
            )}
            <MessageList
              conversationId={activeConversation.id}
              messages={activeConversation.messages}
              charactersById={charactersById}
              showNames={activeConversation.kind === 'group'}
              onRetry={(message) => void retryMessage(message)}
            />
            <Composer
              value={draft}
              onChange={setDraft}
              onSend={() => void sendMessage()}
              onStop={() => abortRef.current?.abort()}
              busy={busy}
              disabled={participants.length === 0}
              placeholder={
                participants.length === 0
                  ? 'Add a character to start chatting'
                  : `Message ${activeConversation.kind === 'group' ? 'the group' : participants[0]?.name ?? 'the character'}…`
              }
            />
          </>
        ) : (
          <Box sx={{ flex: 1, display: 'grid', placeItems: 'center', p: 3 }}>
            <Stack spacing={2} sx={{ alignItems: 'center', textAlign: 'center', maxWidth: 460 }}>
              <ChatIcon sx={{ fontSize: 64, color: 'primary.main' }} />
              <Typography variant="h5" component="h2" sx={{ fontWeight: 800 }}>
                Start a conversation
              </Typography>
              <Typography color="text.secondary">
                Pick a character for a one-on-one chat, or put a few of them in a group and
                let them bounce off each other.
              </Typography>
              <Stack direction="row" spacing={1}>
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={openNewChat}
                >
                  New chat
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<GroupIcon />}
                  onClick={openNewGroup}
                >
                  New group
                </Button>
              </Stack>
            </Stack>
          </Box>
        )}
      </Box>

      <CharacterPickerDialog
        open={pickerOpen}
        characters={characters}
        onClose={() => setPickerOpen(false)}
        onStartChat={(character) => startSingleChat(character, pickerCreatesNew)}
        onImport={(file) => void handleImport(file)}
        importError={importError}
        importing={importing}
      />
      <GroupDialog
        open={groupOpen}
        characters={characters}
        initialSelectedIds={groupInitialIds}
        initialName={groupInitialName}
        mode={groupMode}
        onClose={() => setGroupOpen(false)}
        onSubmit={finishGroup}
      />
      <SettingsDialog
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={saveSettings}
      />
    </Box>
  );
};
