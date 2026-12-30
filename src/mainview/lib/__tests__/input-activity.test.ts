import { beforeEach, describe, expect, it, vi } from 'vitest';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { hasDesktopBackend } from '../bridge';
import { inputActivityProblem, startInputActivity, stopInputActivity } from '../input-activity';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }));
vi.mock('../bridge', () => ({ hasDesktopBackend: vi.fn(() => true) }));

const START = Date.parse('2026-12-30T10:00:00Z') / 1000;
const commands = () => vi.mocked(invoke).mock.calls.map(([command]) => command);

beforeEach(() => {
  vi.mocked(invoke).mockReset().mockResolvedValue(null);
  vi.mocked(hasDesktopBackend).mockReturnValue(true);
});

describe('measuring input activity', () => {
  it('runs once for everyone who listens, and stops with the last of them', async () => {
    const first = vi.fn();
    const second = vi.fn();
    await startInputActivity(first);
    await startInputActivity(second);
    expect(commands()).toEqual(['input_activity_start']);

    const [event, handler] = vi.mocked(listen).mock.calls[0];
    expect(event).toBe('input-activity-minute');
    handler({ payload: { startedAt: START, trackedSeconds: 60, activeSeconds: 12 } } as never);
    const minute = { startedAt: '2026-12-30T10:00:00.000Z', trackedSeconds: 60, activeSeconds: 12 };
    expect(first).toHaveBeenCalledWith(minute);
    expect(second).toHaveBeenCalledWith(minute);

    expect(await stopInputActivity(first)).toBeNull();
    expect(commands()).toEqual(['input_activity_start']);

    vi.mocked(invoke).mockResolvedValue({ startedAt: START + 60, trackedSeconds: 5, activeSeconds: 1 });
    expect(await stopInputActivity(second)).toEqual({ startedAt: '2026-12-30T10:01:00.000Z', trackedSeconds: 5, activeSeconds: 1 });
    expect(commands()).toEqual(['input_activity_start', 'input_activity_stop']);
    expect(await stopInputActivity(second)).toBeNull();
  });

  it('fails with the reason, and can be tried again', async () => {
    const listener = vi.fn();
    vi.mocked(invoke).mockRejectedValueOnce('This desktop does not tell.');
    await expect(startInputActivity(listener)).rejects.toThrow('This desktop does not tell.');

    await startInputActivity(listener);
    expect(commands()).toEqual(['input_activity_start', 'input_activity_start']);
    await stopInputActivity(listener);
  });

  it('says why a device cannot do it', async () => {
    vi.mocked(invoke).mockResolvedValue('Not here.');
    expect(await inputActivityProblem()).toBe('Not here.');

    vi.mocked(hasDesktopBackend).mockReturnValue(false);
    expect(await inputActivityProblem()).toContain('installed app');
  });
});
