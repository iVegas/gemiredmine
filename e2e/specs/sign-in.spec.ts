import { expect } from '@wdio/globals';
import { addServer, expectDashboard, expectWelcome, textOnScreen } from '../support/app.ts';
import { MOCK_URL } from '../support/env.ts';

describe('signing in', () => {
  it('starts at the welcome screen', async () => {
    await expectWelcome();
  });

  it('says where a server that answers 301 has moved', async () => {
    await addServer({ url: `${MOCK_URL}/moved` });
    await expect(textOnScreen('The server moved to https://elsewhere.example')).toBeDisplayed();
  });

  it('gives up on a server that does not answer within 30 seconds', async () => {
    await addServer({ url: `${MOCK_URL}/slow` });
    await expect(textOnScreen('did not answer within 30 seconds')).toBeDisplayed({ wait: 45_000 });
  });

  it('signs in with a user name and password and shows the dashboard', async () => {
    await addServer();
    await expectDashboard();
  });
});
