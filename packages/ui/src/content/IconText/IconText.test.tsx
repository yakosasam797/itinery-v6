import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IconText } from './IconText';

describe('IconText', () => {
  it('preserves complete metadata and native attributes without announcing its decorative icon', () => {
    const party = '4 adults · 3 children · 1 infant · 4 rooms';
    const { container } = render(<IconText icon="users" aria-label={`Travellers: ${party}`}>{party}</IconText>);
    expect(screen.getByLabelText(`Travellers: ${party}`)).toHaveTextContent(party);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('wraps complete labels rather than silently truncating long party or location text', async () => {
    const fs: { readFileSync: (path: string, encoding: 'utf8') => string } = await import(/* @vite-ignore */ 'node:fs' as string);
    const css = fs.readFileSync('src/content/IconText/IconText.css', 'utf8');
    expect(css).toMatch(/white-space:\s*normal/);
    expect(css).toMatch(/overflow-wrap:\s*anywhere/);
    expect(css).not.toMatch(/text-overflow:\s*ellipsis/);
  });
});
