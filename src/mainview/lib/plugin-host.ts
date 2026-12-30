import { derived, get, readonly, writable } from 'svelte/store';
import {
  PLUGIN_API_VERSION,
  pluginSettingValues,
  type ActivityMinute,
  type Plugin,
  type PluginChoice,
  type PluginChoices,
  type PluginContext,
  type PluginManifest,
  type PluginStatus,
  type PluginTimer,
  type RunningPlugin,
} from '../../shared/plugins';
import type { ServerFeatures } from '../../shared/server-features';
import { PLUGINS } from '../plugins';
import { redmineApi } from './api';
import { hasDesktopBackend } from './bridge';
import { inputActivityProblem, startInputActivity, stopInputActivity } from './input-activity';
import { servers, type ServerConnection } from './store';
import { timers } from './timers';
import { MAIN_LABEL, currentLabel } from './window-transport';

// Runs the plugins the user turned on, in the main window only. A plugin is on for a server, not for the app: what it
// records for one Redmine is of no concern to another. It runs once for each of those servers while the user is signed
// in there, and gets a context that knows that server alone. The rules for plugins are in docs/plugins.md.

/** What a server said about its features, or that it could not be asked. */
export type FeatureAnswer = { features: ServerFeatures } | { problem: string };

const choicesStore = writable<PluginChoices>({});
/** Which plugins are on, and for which server. */
export const pluginChoices = readonly(choicesStore);

const answersStore = writable<Record<string, FeatureAnswer>>({});
/** By server id. A server is asked when a plugin needs to know, so one without an entry has not been asked. */
export const featureAnswers = readonly(answersStore);

const statusesStore = writable<Record<string, PluginStatus>>({});
/** What the running plugins show, by `instanceKey`. */
export const pluginStatuses = readonly(statusesStore);

export const instanceKey = (pluginId: string, serverId: string) => `${pluginId}/${serverId}`;

/** Whether this window runs the plugins: the app's main window. */
export const pluginsAvailable = (): boolean => hasDesktopBackend() && currentLabel() === MAIN_LABEL;

/** The plugins that record now, and those that are on and cannot, for the lines above the user's work. */
export const pluginNotices = derived([statusesStore, servers], ([$statuses, $servers]) =>
  PLUGINS.flatMap(({ manifest }) =>
    $servers.flatMap((server) => {
      const status = $statuses[instanceKey(manifest.id, server.id)];
      return status && status.state !== 'waiting' ? [{ key: instanceKey(manifest.id, server.id), manifest, server, status }] : [];
    })
  )
);

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Asks a server what it offers, and keeps the answer. */
export async function askServerFeatures(server: ServerConnection): Promise<FeatureAnswer> {
  let answer: FeatureAnswer;
  if (!server.apiToken) answer = { problem: `Sign in to ${server.name} first.` };
  else {
    try {
      answer = { features: await redmineApi.getServerFeatures({ baseUrl: server.url, apiKey: server.apiToken }) };
    } catch (error) {
      answer = { problem: `${server.name} could not be asked whether it supports this. ${messageOf(error)}` };
    }
  }
  answersStore.update((answers) => ({ ...answers, [server.id]: answer }));
  return answer;
}

/** Why the server keeps a plugin from running, in words for the user, or null when it does not. */
export function serverProblem(manifest: PluginManifest, serverName: string, answer: FeatureAnswer): string | null {
  const needed = manifest.serverFeature;
  if (!needed) return null;
  if ('problem' in answer) return answer.problem;
  const feature = answer.features[needed.name];
  if (!feature) return `${serverName} does not support this. The people who run it have to add it to the server first.`;
  if (!feature.available) return feature.reason ?? `${serverName} supports this, but not for your account.`;
  if (feature.version < needed.minVersion) return `${serverName} has an older version of this than the app needs.`;
  return null;
}

/** Why a plugin cannot run on this device or for this server, or null when it can. Asks both. */
export async function pluginProblem(manifest: PluginManifest, server: ServerConnection): Promise<string | null> {
  if (manifest.apiVersion !== PLUGIN_API_VERSION) return 'This plugin was made for another version of the app.';
  if (manifest.permissions.includes('input-activity')) {
    const problem = await inputActivityProblem();
    if (problem) return problem;
  }
  return manifest.serverFeature ? serverProblem(manifest, server.name, await askServerFeatures(server)) : null;
}

/** The timer that runs on a task of this server, as plugins see it. */
function subscribeToTimer(serverId: string, listener: (timer: PluginTimer | null) => void): () => void {
  let last: string | undefined;
  return timers.subscribe((list) => {
    const running = list.find((timer) => timer.running && timer.serverId === serverId);
    const timer = running ? { taskId: running.taskId, startedAt: new Date(running.startedAt).toISOString() } : null;
    // The store speaks up on every change of any timer.
    const key = JSON.stringify(timer);
    if (key === last) return;
    last = key;
    listener(timer);
  });
}

/** What a plugin gets for a server: its own data, and only those parts of the app that its manifest names. */
function contextFor(manifest: PluginManifest, serverId: string, choice: PluginChoice): PluginContext {
  const context: PluginContext = {
    settings: pluginSettingValues(manifest, choice),
    storage: {
      load: () => redmineApi.loadPluginData(manifest.id, serverId),
      save: (value) => redmineApi.savePluginData(manifest.id, serverId, value),
    },
    show: (status) => statusesStore.update((statuses) => ({ ...statuses, [instanceKey(manifest.id, serverId)]: status })),
  };
  if (manifest.permissions.includes('timer')) {
    context.timer = { subscribe: (listener) => subscribeToTimer(serverId, listener) };
  }
  if (manifest.permissions.includes('input-activity')) {
    let current: ((minute: ActivityMinute) => void) | null = null;
    context.inputActivity = {
      async start(listener) {
        const receive = (minute: ActivityMinute) => listener(minute);
        await startInputActivity(receive);
        current = receive;
      },
      async stop() {
        const receive = current;
        current = null;
        return receive ? stopInputActivity(receive) : null;
      },
    };
  }
  const feature = manifest.serverFeature?.name;
  if (feature) {
    context.server = {
      async post(resource, body) {
        // The key is looked up for every request, so that a sign-in or sign-out in between counts.
        const server = get(servers).find(({ id }) => id === serverId);
        if (!server?.apiToken) throw new Error('You are not signed in to this server.');
        try {
          return await redmineApi.postToServerFeature({ baseUrl: server.url, apiKey: server.apiToken }, feature, resource, body);
        } catch (error) {
          // The server took the feature away meanwhile, such as when an administrator switched it off. It says why where it lists its features.
          if ((error as { status?: unknown } | null)?.status !== 403) throw error;
          const reason = serverProblem(manifest, server.name, await askServerFeatures(server));
          throw reason ? new Error(reason) : error;
        }
      },
    };
  }
  return context;
}

interface Instance {
  /** What it was started with. Another value means that it has to be started again. */
  startedWith: string;
  running: RunningPlugin | null;
}

const instances = new Map<string, Instance>();

/** How often a plugin that is on but could not be started is tried again, such as when the server was out of reach. */
const RETRY_MS = 5 * 60_000;

function hideStatus(key: string) {
  statusesStore.update(({ [key]: _gone, ...others }) => others);
}

async function startInstance(plugin: Plugin, server: ServerConnection, choice: PluginChoice, startedWith: string) {
  const { manifest } = plugin;
  const key = instanceKey(manifest.id, server.id);
  const instance: Instance = { startedWith, running: null };
  instances.set(key, instance);
  const context = contextFor(manifest, server.id, choice);
  try {
    const problem = await pluginProblem(manifest, server);
    if (problem) context.show({ state: 'problem', message: problem });
    else instance.running = await plugin.start(context);
  } catch (error) {
    context.show({ state: 'problem', message: `${manifest.name} could not be started. ${messageOf(error)}` });
    await redmineApi.recordDiagnostic('error', `plugin:${manifest.id}`, messageOf(error)).catch(() => undefined);
  }
}

async function stopInstance(key: string) {
  const instance = instances.get(key);
  instances.delete(key);
  try {
    await instance?.running?.stop();
  } catch (error) {
    await redmineApi.recordDiagnostic('error', `plugin:${key}`, messageOf(error)).catch(() => undefined);
  }
  hideStatus(key);
}

/** Starts and stops plugins until those that run are the ones the user turned on, for the servers they are signed in to. */
async function settle(plugins: readonly Plugin[]) {
  const wanted = new Map<string, () => Promise<void>>();
  const startedWith = new Map<string, string>();
  for (const plugin of plugins) {
    for (const server of get(servers)) {
      const choice = get(choicesStore)[plugin.manifest.id]?.[server.id];
      if (!choice?.enabled || !server.apiToken) continue;
      const key = instanceKey(plugin.manifest.id, server.id);
      const using = JSON.stringify([server.url, server.user?.id, pluginSettingValues(plugin.manifest, choice)]);
      startedWith.set(key, using);
      wanted.set(key, () => startInstance(plugin, server, choice, using));
    }
  }
  for (const [key, instance] of [...instances]) {
    if (startedWith.get(key) !== instance.startedWith) await stopInstance(key);
  }
  for (const [key, startIt] of wanted) if (!instances.has(key)) await startIt();
}

// One change after another, so that a plugin is never started while it still stops.
let queue: Promise<void> = Promise.resolve();
const inOrder = (task: () => Promise<void>): Promise<void> => {
  const done = queue.then(task);
  queue = done.catch(() => undefined);
  return done;
};

let hosted: readonly Plugin[] = PLUGINS;

async function choose(pluginId: string, serverId: string, choice: PluginChoice | null) {
  const { [serverId]: _old, ...others } = get(choicesStore)[pluginId] ?? {};
  const next = { ...get(choicesStore), [pluginId]: choice ? { ...others, [serverId]: choice } : others };
  // What cannot be saved is not done either: a plugin must not come back at the next start after it was turned off.
  await redmineApi.savePluginChoices(next);
  choicesStore.set(next);
}

/** Turns a plugin on for a server. Rejects with the reason when it cannot run there. */
export async function turnOnPlugin(plugin: Plugin, server: ServerConnection): Promise<void> {
  const problem = await pluginProblem(plugin.manifest, server);
  if (problem) throw new Error(problem);
  await inOrder(async () => {
    const settings = get(choicesStore)[plugin.manifest.id]?.[server.id]?.settings ?? {};
    await choose(plugin.manifest.id, server.id, { enabled: true, settings });
    await settle(hosted);
  });
}

/** Turns a plugin off for a server, and deletes what it kept on this computer. */
export function turnOffPlugin(pluginId: string, serverId: string): Promise<void> {
  return inOrder(async () => {
    // Recording ends first, whatever happens to the rest.
    await stopInstance(instanceKey(pluginId, serverId));
    const settings = get(choicesStore)[pluginId]?.[serverId]?.settings ?? {};
    await choose(pluginId, serverId, { enabled: false, settings });
    await redmineApi.deletePluginData(pluginId, serverId);
  });
}

export function changePluginSetting(pluginId: string, serverId: string, key: string, value: number): Promise<void> {
  return inOrder(async () => {
    const current = get(choicesStore)[pluginId]?.[serverId] ?? { enabled: false, settings: {} };
    await choose(pluginId, serverId, { ...current, settings: { ...current.settings, [key]: value } });
    await settle(hosted);
  });
}

/** Forgets the choices and the data of servers that the user removed. */
async function forgetRemovedServers(serverIds: ReadonlySet<string>) {
  for (const [pluginId, byServer] of Object.entries(get(choicesStore))) {
    for (const serverId of Object.keys(byServer)) {
      if (serverIds.has(serverId)) continue;
      await stopInstance(instanceKey(pluginId, serverId));
      await choose(pluginId, serverId, null);
      await redmineApi.deletePluginData(pluginId, serverId);
    }
  }
}

/**
 * Main window: starts the plugins that are on, and follows what the user changes. Call it once the saved servers are
 * loaded: a server that is missing counts as removed. Returns a function that stops.
 */
export function startPluginHost(plugins: readonly Plugin[] = PLUGINS): () => void {
  if (!pluginsAvailable()) return () => {};
  hosted = plugins;
  let stopped = false;
  let unsubscribe = () => {};
  const report = (error: unknown) => {
    void redmineApi.recordDiagnostic('error', 'plugins', messageOf(error)).catch(() => undefined);
  };
  void inOrder(async () => {
    choicesStore.set(await redmineApi.getPluginChoices());
    if (stopped) return;
    unsubscribe = servers.subscribe(() => {
      inOrder(async () => {
        if (stopped) return;
        await forgetRemovedServers(new Set(get(servers).map(({ id }) => id)));
        await settle(plugins);
      }).catch(report);
    });
  }).catch(report);

  const retry = setInterval(() => {
    inOrder(async () => {
      for (const [key, instance] of [...instances]) if (!instance.running) instances.delete(key);
      await settle(plugins);
    }).catch(report);
  }, RETRY_MS);

  return () => {
    stopped = true;
    clearInterval(retry);
    unsubscribe();
    void inOrder(async () => {
      for (const key of [...instances.keys()]) await stopInstance(key);
    });
  };
}

