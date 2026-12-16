import { spawn } from 'node:child_process';
import { browser, expect } from '@wdio/globals';
import { signIn, windowLabels } from '../support/app.ts';
import { appEnvironmentFor } from '../support/env.ts';

/** Starts the app once more, as a user would, and resolves with its exit code. */
function startAgain(): Promise<number | null> {
  return new Promise((done, fail) => {
    const second = spawn(process.env.E2E_APP!, [], { env: appEnvironmentFor('single-instance'), stdio: 'ignore' });
    const timer = setTimeout(() => {
      second.kill();
      fail(new Error('The second start was still running after 20 seconds.'));
    }, 20_000);
    second.once('error', fail);
    second.once('exit', code => {
      clearTimeout(timer);
      done(code);
    });
  });
}

describe('one copy of the app', () => {
  it('ends a second start of the same channel and keeps the first', async () => {
    await signIn();
    expect(await startAgain()).toBe(0);
    // The first copy is still the one being driven, with its one window.
    expect(await windowLabels()).toEqual(['main']);
    expect(await browser.getTitle()).toContain('Gemiredmine');
  });
});
