import { describe, it, expect } from 'vitest';
import { render, fireEvent } from '@testing-library/svelte';
import ThirdPartyLicenses from '../components/ThirdPartyLicenses.svelte';
import licenses from '../third-party-licenses.json';

describe('ThirdPartyLicenses', () => {
  it('lists every package once the user asks, and hides the list again', async () => {
    const { getByRole, findByTestId, queryByTestId } = render(ThirdPartyLicenses);
    expect(queryByTestId('third-party-list')).not.toBeInTheDocument();

    await fireEvent.click(getByRole('button', { name: 'Show licences' }));
    const list = await findByTestId('third-party-list');
    expect(list.children).toHaveLength(licenses.packages.length);

    await fireEvent.click(getByRole('button', { name: 'Hide licences' }));
    expect(queryByTestId('third-party-list')).not.toBeInTheDocument();
  });

  it('shows the full licence text of the package that is opened, and of no other', async () => {
    const { getByRole, findByText, container } = render(ThirdPartyLicenses);
    await fireEvent.click(getByRole('button', { name: 'Show licences' }));

    const details = (await findByText(/^svelte \d/)).closest('details')!;
    expect(container.querySelectorAll('pre')).toHaveLength(0);
    details.open = true;
    await fireEvent(details, new Event('toggle'));

    const svelte = licenses.packages.find(p => p.name === 'svelte')!;
    expect([...container.querySelectorAll('pre')].map(pre => pre.textContent)).toEqual(svelte.texts.map(i => licenses.texts[i]));
  });
});
