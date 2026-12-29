#!/usr/bin/env node
// Measures the Blood version and the Tauri version the same way, from the outside. Neither app is changed for it.
//
//   node blood/measure.mjs --blood <executable> --tauri <executable> [--rounds 3] [--shots <folder>]
//
// It starts a mock Redmine and a virtual display (needs Xvfb and xdotool), then in each round starts each app with an empty
// data folder, waits, signs in as alice, and waits again. What it reports, as the median of the rounds:
//   window      from start until something is drawn on the display
//   ready       from start until the first screen is complete (the picture stops changing)
//   data        from sending the sign-in form until the dashboard with its data is complete
//   memory      PSS of the app and the processes it started, so memory they share is counted once
//   cpu         time used while nobody touches the app, as a share of one core
// The display has no GPU, so both apps draw in software.
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';

const { values: args } = parseArgs({
  options: {
    blood: { type: 'string' },
    tauri: { type: 'string' },
    rounds: { type: 'string', default: '3' },
    shots: { type: 'string' },
  },
});

const PORT = 18231;
const DISPLAY = ':97';
const SERVER = `http://127.0.0.1:${PORT}`;
const TICKS_PER_SECOND = 100;
/** A blinking caret changes fewer pixels than this. */
const SAME_PICTURE = 200;

// Where to click in each app's first screen, in a window of 1024 by 768.
const APPS = {
  blood: {
    fields: [[250, 171, 'Mock'], [250, 236, SERVER], [250, 301, 'alice'], [250, 366, 'secret']],
    submit: () => xdotoolSoon('mousemove', 94, 545, 'click', 1),
  },
  tauri: {
    before: [115, 517], // "Continue" on the choice of a layout, which stable builds do not have
    fields: [[500, 362, 'Mock'], [500, 440, SERVER], [400, 586, 'alice'], [600, 586, 'secret']],
    submit: () => xdotoolSoon('key', 'Return'),
  },
};

const work = mkdtempSync(join(tmpdir(), 'gemiredmine-measure-'));
const frame = join(work, 'Xvfb_screen0');
const started = [];

function start(command, argv, env = {}) {
  const child = spawn(command, argv, { detached: true, stdio: 'ignore', env: { ...process.env, ...env } });
  started.push(child);
  return child;
}

/** Ends a program and everything it started. */
async function stop(child) {
  const all = tree(child.pid);
  for (const pid of all) try { process.kill(pid, 'SIGTERM'); } catch {}
  for (let i = 0; i < 40 && all.some(alive); i++) await sleep(50);
  for (const pid of all) if (alive(pid)) try { process.kill(pid, 'SIGKILL'); } catch {}
}

function alive(pid) {
  try { return !/^State:\s+Z/m.test(readFileSync(`/proc/${pid}/status`, 'utf8')); } catch { return false; }
}

/** A process and all of its descendants. */
function tree(root) {
  const children = new Map();
  for (const name of readdirSync('/proc')) {
    if (!/^\d+$/.test(name)) continue;
    const parent = stat(name)?.parent;
    if (parent) children.set(parent, [...(children.get(parent) ?? []), Number(name)]);
  }
  const found = [root];
  for (const pid of found) found.push(...(children.get(pid) ?? []));
  return found;
}

function stat(pid) {
  try {
    // The name is in brackets and can contain spaces.
    const rest = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ').at(-1).split(' ');
    return { parent: Number(rest[1]), ticks: Number(rest[11]) + Number(rest[12]) };
  } catch { return undefined; }
}

function memory(root) {
  let pss = 0;
  const pids = tree(root);
  for (const pid of pids) {
    try { pss += Number(/^Pss:\s+(\d+)/m.exec(readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8'))[1]); } catch {}
  }
  return { mb: pss / 1024, processes: pids.length };
}

async function idleCpu(root, seconds) {
  const ticks = () => tree(root).reduce((sum, pid) => sum + (stat(pid)?.ticks ?? 0), 0);
  const before = ticks();
  await sleep(seconds * 1000);
  return ((ticks() - before) / TICKS_PER_SECOND / seconds) * 100;
}

// Xvfb keeps the picture in a file, so looking at it costs the app nothing.
let frameFile;
function picture() {
  frameFile ??= openSync(frame, 'r');
  const { size } = statSync(frame);
  const bytes = Buffer.allocUnsafeSlow(size - (size % 4));
  readSync(frameFile, bytes, 0, bytes.length, 0);
  return new Uint32Array(bytes.buffer);
}

function difference(a, b) {
  let count = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) count++;
  return count;
}

/** Does something, and watches until the picture has not changed for `quietMs`. Says when it first changed and when it became complete. */
async function watch(action, quietMs = 1500, limitMs = 20000) {
  const frames = [{ at: 0, pixels: picture() }];
  const since = performance.now();
  action();
  let changed = performance.now();
  while (performance.now() - changed < quietMs || frames.length === 1) {
    if (performance.now() - since > limitMs) throw new Error('Nothing was drawn, or the picture never came to rest.');
    await sleep(8);
    const pixels = picture();
    if (difference(pixels, frames.at(-1).pixels) > SAME_PICTURE) {
      changed = performance.now();
      frames.push({ at: changed - since, pixels });
    }
  }
  const last = frames.at(-1).pixels;
  let complete = frames.length - 1;
  while (complete > 0 && difference(frames[complete - 1].pixels, last) <= SAME_PICTURE) complete--;
  return { first: frames[1].at, complete: frames[complete].at };
}

const xdotool = (...argv) => spawnSync('xdotool', argv.map(String), { env: { ...process.env, DISPLAY } });
/** The same without waiting for it, so the watch does not begin late. */
const xdotoolSoon = (...argv) => void spawn('xdotool', argv.map(String), { stdio: 'ignore', env: { ...process.env, DISPLAY } });
const click = ([x, y]) => xdotool('mousemove', x, y, 'click', '1');

function shot(name) {
  if (args.shots) spawnSync('scrot', ['-o', join(resolve(args.shots), `${name}.png`)], { env: { ...process.env, DISPLAY } });
}

async function round(name, executable, number) {
  const data = mkdtempSync(join(work, `${name}-`));
  let app;
  // No session bus: the Tauri version then keeps the API key in memory, as the Blood version always does.
  const env = { DISPLAY, XDG_DATA_HOME: data, GDK_BACKEND: 'x11', WAYLAND_DISPLAY: '', DBUS_SESSION_BUS_ADDRESS: 'unix:path=/nonexistent' };
  try {
    const opened = await watch(() => { app = start(executable, [], env); });
    const empty = memory(app.pid);
    const cpuEmpty = await idleCpu(app.pid, 3);
    shot(`${name}-${number}-start`);
    if (APPS[name].before) {
      click(APPS[name].before);
      await sleep(1000);
    }
    for (const [x, y, text] of APPS[name].fields) {
      click([x, y]);
      await sleep(100);
      xdotool('type', '--delay', '10', '--', text);
      await sleep(100);
    }
    const loaded = await watch(APPS[name].submit);
    const full = memory(app.pid);
    const cpuFull = await idleCpu(app.pid, 3);
    shot(`${name}-${number}-data`);
    return {
      'window (ms)': opened.first,
      'ready (ms)': opened.complete,
      'data (ms)': loaded.complete,
      'memory, first screen (MB)': empty.mb,
      'memory, with data (MB)': full.mb,
      'cpu, first screen (%)': cpuEmpty,
      'cpu, with data (%)': cpuFull,
      processes: full.processes,
    };
  } catch (error) {
    shot(`${name}-${number}-failed`);
    throw error;
  } finally {
    if (app) await stop(app);
    await sleep(300);
  }
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const chosen = Object.keys(APPS).filter((name) => args[name]);
if (chosen.length === 0) {
  console.error('Usage: node blood/measure.mjs --blood <executable> --tauri <executable> [--rounds 3] [--shots <folder>]');
  process.exit(2);
}

try {
  start('Xvfb', [DISPLAY, '-screen', '0', '1024x768x24', '-fbdir', work]);
  start(process.execPath, [resolve(import.meta.dirname, '../scripts/dev/mock-redmine.mjs'), '--port', String(PORT)]);
  await sleep(1000);

  const rounds = Object.fromEntries(chosen.map((name) => [name, []]));
  for (let number = 1; number <= Number(args.rounds); number++) {
    for (const name of chosen) rounds[name].push(await round(name, resolve(args[name]), number));
  }

  const table = {};
  for (const name of chosen) {
    const file = readFileSync(args[name]);
    const row = { 'executable (MB)': [file.length / 1e6], 'executable, gzip (MB)': [gzipSync(file).length / 1e6] };
    for (const key of Object.keys(rounds[name][0])) row[key] = rounds[name].map((r) => r[key]);
    for (const [key, values] of Object.entries(row)) {
      const [low, mid, high] = [Math.min(...values), median(values), Math.max(...values)].map((n) => Number(n.toFixed(n < 100 ? 1 : 0)));
      (table[key] ??= {})[name] = low === high ? `${mid}` : `${mid} (${low} to ${high})`;
    }
  }
  console.table(table);
} finally {
  if (frameFile !== undefined) closeSync(frameFile);
  for (const child of started) await stop(child);
  rmSync(work, { recursive: true, force: true });
}
