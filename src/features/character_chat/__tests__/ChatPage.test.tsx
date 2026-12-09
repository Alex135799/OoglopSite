import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ChatPage } from '../ChatPage';
import type { completeText } from '../api/completion';
import type { ChatSettings } from '../domain/types';
import { defaultSettings, makeRepository } from './helpers';

const makeComplete = () =>
  vi.fn(async (_options: Parameters<typeof completeText>[0]) => 'Reply from the bot');

const renderPage = async (completeMock = makeComplete(), settings?: ChatSettings) => {
  const { repository, state } = makeRepository({ settings });
  render(
    <ChatPage
      repository={repository}
      complete={completeMock as unknown as typeof completeText}
    />,
  );
  await screen.findByRole('heading', { name: 'Sara' });
  return { repository, state, completeMock };
};

describe('ChatPage', () => {
  it('creates an initial chat and sends a message', async () => {
    const { completeMock, state } = await renderPage();

    expect(state.conversations).toHaveLength(1);
    expect(screen.getAllByText('Sara').length).toBeGreaterThan(0);

    await userEvent.type(screen.getByLabelText('Message'), 'hello bot');
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect((await screen.findAllByText('Reply from the bot')).length).toBeGreaterThan(0);
    expect(screen.getByText('hello bot')).toBeInTheDocument();
    expect(completeMock).toHaveBeenCalledTimes(1);

    const options = completeMock.mock.calls[0][0];
    const prompt = options.prompt ?? '';
    expect(prompt).toContain('You: hello bot');
    expect(prompt.trimEnd().endsWith('Sara:')).toBe(true);
    expect(options.stream).toBe(true);
    expect(options.mode).toBe('text');
  });

  it('sends chat-completion messages when chat mode is selected', async () => {
    const { completeMock } = await renderPage(
      undefined,
      defaultSettings({ apiMode: 'chat' }),
    );

    await userEvent.type(screen.getByLabelText('Message'), 'hello chat');
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect((await screen.findAllByText('Reply from the bot')).length).toBeGreaterThan(0);
    const options = completeMock.mock.calls[0][0];
    expect(options.mode).toBe('chat');
    expect(options.prompt).toBeUndefined();
    expect(options.messages?.[0]).toMatchObject({ role: 'system' });
    expect(options.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ role: 'user', content: 'hello chat' }),
      ]),
    );
  });

  it('switches to another character and reuses the existing chat', async () => {
    const { state } = await renderPage();

    await userEvent.click(screen.getAllByText('Seraphina')[0]);
    await screen.findByRole('heading', { name: 'Seraphina' });
    await waitFor(() => expect(state.conversations).toHaveLength(2));

    await userEvent.click(screen.getAllByText('Sara')[0]);
    await screen.findByRole('heading', { name: 'Sara' });
    expect(state.conversations).toHaveLength(2);
  });

  it('creates a group chat and generates a group reply', async () => {
    const { completeMock, state } = await renderPage();

    await userEvent.click(screen.getByRole('button', { name: 'Group' }));
    await userEvent.click(screen.getByLabelText('Include Sara'));
    await userEvent.click(screen.getByLabelText('Include Seraphina'));
    await userEvent.click(screen.getByRole('button', { name: 'Create group (2)' }));

    await screen.findByRole('heading', { name: 'Sara & Seraphina' });
    expect(state.conversations).toHaveLength(2);

    await userEvent.type(screen.getByLabelText('Message'), 'hi group');
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect((await screen.findAllByText('Reply from the bot')).length).toBeGreaterThan(0);
    const options = completeMock.mock.calls[0][0];
    const prompt = options.prompt ?? '';
    expect(prompt).toContain('### Group chat rules');
    expect(prompt).toContain('Other participants:');
  });

  it('shows a failed reply and retries it', async () => {
    const completeMock = makeComplete();
    completeMock.mockRejectedValueOnce(new Error('boom'));
    await renderPage(completeMock);

    await userEvent.type(screen.getByLabelText('Message'), 'try again');
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect((await screen.findAllByText('boom')).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect((await screen.findAllByText('Reply from the bot')).length).toBeGreaterThan(0);
    expect(completeMock).toHaveBeenCalledTimes(2);
  });

  it('saves a new endpoint from settings', async () => {
    const { repository } = await renderPage();

    await userEvent.click(screen.getByRole('button', { name: 'Chat settings' }));
    const endpoint = screen.getByLabelText('Completion endpoint');
    await userEvent.clear(endpoint);
    await userEvent.type(endpoint, 'http://example.test:8100/v1');
    await userEvent.click(screen.getByRole('button', { name: 'Chat completions' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(repository.saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          endpoint: 'http://example.test:8100/v1',
          apiMode: 'chat',
        }),
      ),
    );
  });
});
