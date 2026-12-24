import { spawn, type ChildProcess } from 'node:child_process';
import { connect, createServer } from 'node:net';
import { MOCK_PORT } from './env.ts';

/** Waits until something listens on a local port. */
export function waitForPort(port: number, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((done, fail) => {
    const attempt = () => {
      const socket = connect(port, '127.0.0.1');
      socket.once('connect', () => {
        socket.end();
        done();
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() > deadline) fail(new Error(`Nothing listens on port ${port} after ${timeoutMs} ms.`));
        else setTimeout(attempt, 200);
      });
    };
    attempt();
  });
}

/** Waits until a local port can be listened on, as it can once the process that held it has ended. */
export async function waitForFreePort(port: number, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await canListen(port))) {
    if (Date.now() > deadline) throw new Error(`Port ${port} is still in use after ${timeoutMs} ms.`);
    await new Promise(done => setTimeout(done, 200));
  }
}

function canListen(port: number): Promise<boolean> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once('error', (error: NodeJS.ErrnoException) => (error.code === 'EADDRINUSE' ? done(false) : fail(error)));
    server.listen(port, '127.0.0.1', () => server.close(() => done(true)));
  });
}

export function stop(child: ChildProcess | undefined) {
  if (child && child.exitCode === null) child.kill();
}

/** Starts the mock Redmine. /slow answers after 31 s, after the app has given up at 30 s. */
export async function startMock(): Promise<ChildProcess> {
  const mock = spawn(process.execPath, ['scripts/dev/mock-redmine.mjs', '--port', String(MOCK_PORT), '--delay-ms', '31000'], {
    stdio: 'ignore',
  });
  await waitForPort(MOCK_PORT, 10_000);
  return mock;
}
