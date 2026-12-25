import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/svelte';
import App from '../App.svelte';
import { activeServerId, servers } from '../lib/store';
import { themeId } from '../lib/theme';
import { openView, resetViews } from '../lib/views';
import { THEMES } from '../themes';

vi.mock('../../shared/build-info.generated', async (original) => {
  const { buildInfo } = await original<typeof import('../../shared/build-info.generated')>();
  return { buildInfo: { ...buildInfo, channel: 'stable' } };
});

// The stable version has one layout while the others are previews, so it has nothing to ask or tell about them.
describe('the stable version', () => {
  afterEach(() => {
    servers.set([]);
    activeServerId.set(null);
    resetViews();
  });

  it('welcomes a new user without a question about the layout', () => {
    expect(THEMES.map(({ id }) => id)).toEqual(['plain']);
    themeId.set(null);
    const view = render(App);
    expect(view.getByRole('heading', { name: 'Welcome to Gemiredmine' })).toBeInTheDocument();
    expect(view.queryByRole('heading', { name: 'Choose a layout' })).not.toBeInTheDocument();
  });

  it('has no note about layouts, and no section for them in Settings', async () => {
    themeId.set(null);
    servers.set([{ id: '1', name: 'Dev', url: 'https://dev.local' }]);
    activeServerId.set('1');
    const view = render(App);
    openView('settings');
    expect(await view.findByRole('heading', { name: 'Servers' })).toBeInTheDocument();
    expect(view.queryByRole('region', { name: 'New layout' })).not.toBeInTheDocument();
    expect(view.queryByRole('heading', { name: 'Layout' })).not.toBeInTheDocument();
  });
});
