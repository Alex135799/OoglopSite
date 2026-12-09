import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { ChatLayout } from '../ChatLayout';

const renderLayout = () =>
  render(
    <MemoryRouter>
      <ChatLayout>
        <div>chat body</div>
      </ChatLayout>
    </MemoryRouter>,
  );

describe('ChatLayout', () => {
  beforeEach(() => localStorage.clear());

  it('defaults to dark mode and persists the toggle', async () => {
    renderLayout();
    expect(screen.getByText('chat body')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Switch to light mode' }),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));

    expect(
      screen.getByRole('button', { name: 'Switch to dark mode' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem('chat-mode')).toBe('light'));
  });

  it('restores the stored mode', () => {
    localStorage.setItem('chat-mode', 'light');
    renderLayout();
    expect(
      screen.getByRole('button', { name: 'Switch to dark mode' }),
    ).toBeInTheDocument();
  });
});
