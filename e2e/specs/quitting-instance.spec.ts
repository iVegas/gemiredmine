import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { browser, expect } from '@wdio/globals';
import { appEnvironmentFor, dataHomeFor } from '../support/env.ts';

// The copies here are not the one that WebDriver drives: they run on a D-Bus session of their own, where they find only
// each other. The race is one of D-Bus, so there is nothing to test on Windows.
describe('a start while the last copy is quitting', () => {
  const processes: ChildProcess[] = [];
  let bus = '';

  before(async function () {
    if (process.platform !== 'linux') return this.skip();
    const daemon = start('dbus-daemon', ['--session', '--nofork', '--print-address=1'], process.env);
    bus = (await output(daemon, /^unix:.*$/m)).trim();
  });

  after(() => {
    for (const child of processes) child.kill('SIGKILL');
  });

  function start(command: string, args: string[], env: NodeJS.ProcessEnv): ChildProcess {
    const child = spawn(command, args, { env, stdio: ['ignore', 'pipe', 'inherit'] });
    processes.push(child);
    return child;
  }

  /** Waits for a line on a process's output. */
  function output(child: ChildProcess, line: RegExp): Promise<string> {
    return new Promise((done, fail) => {
      let text = '';
      child.stdout!.on('data', chunk => {
        text += chunk;
        const match = line.exec(text);
        if (match) done(match[0]);
      });
      child.once('error', fail);
      child.once('exit', code => fail(new Error(`Ended with ${code} before it wrote ${line}: ${text}`)));
    });
  }

  /** Starts a copy with an empty data folder of its own. Its webview makes the database there once it runs. */
  function startCopy(name: string) {
    const home = join(dataHomeFor('quitting-instance'), name);
    rmSync(home, { recursive: true, force: true });
    mkdirSync(home, { recursive: true });
    const child = start(process.env.E2E_APP!, [], {
      ...appEnvironmentFor('quitting-instance'),
      XDG_DATA_HOME: home,
      GEMIREDMINE_DATA_DIR: home,
      DBUS_SESSION_BUS_ADDRESS: bus,
    });
    const ended = () => child.exitCode !== null || child.signalCode !== null;
    const opened = async () => {
      await browser.waitUntil(() => ended() || existsSync(join(home, 'gemiredmine.db')), {
        timeout: 30_000,
        timeoutMsg: `The ${name} copy did not open.`,
      });
      expect({ code: child.exitCode, signal: child.signalCode }).toEqual({ code: null, signal: null });
    };
    return { child, opened };
  }

  it('opens the app when the last copy ends without an answer', async () => {
    const last = startCopy('last');
    await last.opened();

    // A stopped process still owns its name on the bus, so the next start hands over to it and waits.
    last.child.kill('SIGSTOP');
    const monitor = start('dbus-monitor', ['--address', bus, "member='ExecuteCallback'"], process.env);
    await output(monitor, /NameLost/);
    const next = startCopy('next');
    await output(monitor, /member=ExecuteCallback/);
    last.child.kill('SIGKILL');

    await next.opened();
  });
});
