import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MessageText } from '../components/MessageText';

describe('MessageText', () => {
  it('renders basic markdown formatting', () => {
    render(
      <MessageText
        messageId="m1"
        text="Hello **bold** and *italic* and `code`."
      />,
    );
    expect(screen.getByText('bold').tagName).toBe('STRONG');
    expect(screen.getByText('italic').tagName).toBe('EM');
    expect(screen.getByText('code').tagName).toBe('CODE');
  });

  it('renders links and generated images', () => {
    render(
      <MessageText
        messageId="m2"
        text={'A [link](https://example.com) and ![alt text](https://example.com/a.png)'}
      />,
    );
    expect(screen.getByRole('link', { name: 'link' })).toHaveAttribute(
      'href',
      'https://example.com',
    );
    expect(screen.getByRole('img', { name: 'alt text' })).toHaveAttribute(
      'src',
      'https://example.com/a.png',
    );
  });

  it('does not render unsafe links as anchors', () => {
    render(<MessageText messageId="m3" text="[bad](javascript:alert(1))" />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('hides raw SillyTavern image sentinels in greetings', () => {
    render(
      <MessageText
        messageId="m4"
        text={'before <img>{"prompt":"a secret prompt"}</img> after'}
      />,
    );
    expect(screen.queryByText(/secret prompt/)).not.toBeInTheDocument();
    expect(screen.getByText(/before\s+after/)).toBeInTheDocument();
  });
});
