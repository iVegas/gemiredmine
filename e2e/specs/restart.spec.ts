import { browser, $, expect } from '@wdio/globals';
import { expectDashboard, signIn } from '../support/app.ts';

// A restart is a new WebDriver session: tauri-driver ends the app and starts it again, with the same data folder and
// the same D-Bus session, so the database and the keyring are those of the first start.
describe('after a restart', () => {
  it('keeps the server and signs in again with the key the keyring kept', async () => {
    await signIn();
    await browser.reloadSession();
    // No sign-in form: the server comes from the database and its key from the Secret Service.
    await expectDashboard();
    await expect($('#login-password')).not.toBeExisting();
  });
});
