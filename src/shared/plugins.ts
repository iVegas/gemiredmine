// What a plugin and the app agree on. A plugin imports nothing of the app but this file, and everything that passes
// between them is plain data or a promise of it. That is on purpose: a plugin from outside the app will have to run in
// a sandbox of its own, and there the same calls travel as messages (docs/plugins.md).

/** The version of this contract. A plugin made for another one is not started. */
export const PLUGIN_API_VERSION = 1;

/**
 * What a plugin may use beyond its own data and its feature of the Redmine server. Each one is shown to the user before
 * the plugin is turned on, and only what the manifest names is handed to the plugin.
 *
 * - `timer`: which task the user's timer is running on.
 * - `input-activity`: in how many seconds of a minute the keyboard or mouse was used. Never which key, or where.
 */
export type PluginPermission = 'timer' | 'input-activity';

/** A choice the user makes about a plugin. The app draws it in Settings, so a plugin brings no controls of its own. */
export interface PluginSetting {
  key: string;
  label: string;
  options: readonly { value: number; label: string }[];
  /** The value of one of the options */
  default: number;
}

export interface PluginManifest {
  /** Lower-case letters, digits and hyphens. It names the plugin's saved data, so it never changes. */
  id: string;
  name: string;
  version: string;
  apiVersion: number;
  /** One or two sentences: what the plugin does for the user. */
  description: string;
  /** What the plugin records and where it goes, one sentence each. Shown before the user turns it on. */
  records: readonly string[];
  permissions: readonly PluginPermission[];
  /** The feature of the Redmine server the plugin cannot work without, and the lowest version of it that will do. */
  serverFeature?: { name: string; minVersion: number };
  settings: readonly PluginSetting[];
}

/** The task a timer runs on. */
export interface PluginTimer {
  taskId: number;
  /** When it was started, as an ISO 8601 time in UTC. With the task, this tells one run of the timer from another. */
  startedAt: string;
}

/** The input activity of one minute by the clock, or of the part of it that was measured. */
export interface ActivityMinute {
  /** The start of the minute, as an ISO 8601 time in UTC */
  startedAt: string;
  /** Seconds that were measured, up to 60 */
  trackedSeconds: number;
  /** Those of them in which the keyboard or mouse was used */
  activeSeconds: number;
}

/** What the app shows for a plugin. */
export interface PluginStatus {
  /** `recording` puts a line above the user's work in every layout for as long as it lasts. */
  state: 'recording' | 'waiting' | 'problem';
  message: string;
  /** What the plugin has recorded, as a table */
  report?: { columns: readonly string[]; rows: readonly (readonly string[])[] };
}

/** What the app hands to a running plugin. One plugin runs once for each server it is on for, and sees only that server. */
export interface PluginContext {
  /** By the key of the setting. The plugin is started again when the user changes one. */
  settings: Readonly<Record<string, number>>;
  /** One JSON document, kept on this computer for this plugin and server. It is deleted when the plugin is turned off. */
  storage: { load(): Promise<unknown>; save(value: unknown): Promise<void> };
  show(status: PluginStatus): void;
  /** With the permission `timer`. Calls back at once with the timer as it is, and again on every change. */
  timer?: { subscribe(listener: (timer: PluginTimer | null) => void): () => void };
  /**
   * With the permission `input-activity`. `start` measures until `stop`, which gives the minute that had not ended yet,
   * or null.
   */
  inputActivity?: {
    start(listener: (minute: ActivityMinute) => void): Promise<void>;
    stop(): Promise<ActivityMinute | null>;
  };
  /**
   * With a `serverFeature`: sends JSON to that feature of the server and gives its answer. The app adds the user's API
   * key, which the plugin never sees, and lets it reach nothing else in Redmine.
   */
  server?: { post(resource: string, body: unknown): Promise<unknown> };
}

export interface RunningPlugin {
  /** Stops the plugin. When the promise settles, it has nothing left to do or to save. */
  stop(): Promise<void>;
}

export interface Plugin {
  manifest: PluginManifest;
  start(context: PluginContext): Promise<RunningPlugin>;
}

/** What the user decided about one plugin on one server. */
export interface PluginChoice {
  enabled: boolean;
  settings: Record<string, number>;
}

/** By plugin id, then by server id. What is missing is off. */
export type PluginChoices = Record<string, Record<string, PluginChoice>>;

/** The setting's key in the app's storage. */
export const PLUGIN_CHOICES_KEY = 'plugins';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The choices as they were stored. Whatever cannot be read is left out, so that plugin is off. */
export function pluginChoicesFrom(value: unknown): PluginChoices {
  const choices: PluginChoices = {};
  for (const [pluginId, servers] of Object.entries(isRecord(value) ? value : {})) {
    for (const [serverId, choice] of Object.entries(isRecord(servers) ? servers : {})) {
      if (!isRecord(choice)) continue;
      const settings = Object.entries(isRecord(choice.settings) ? choice.settings : {}).filter(
        (entry): entry is [string, number] => typeof entry[1] === 'number'
      );
      (choices[pluginId] ??= {})[serverId] = { enabled: choice.enabled === true, settings: Object.fromEntries(settings) };
    }
  }
  return choices;
}

/** The values a plugin starts with: what the user chose where that is one of the options, and the default otherwise. */
export function pluginSettingValues(manifest: PluginManifest, choice: PluginChoice | undefined): Record<string, number> {
  return Object.fromEntries(
    manifest.settings.map((setting) => {
      const chosen = choice?.settings[setting.key];
      return [setting.key, setting.options.some(({ value }) => value === chosen) ? (chosen as number) : setting.default];
    })
  );
}
