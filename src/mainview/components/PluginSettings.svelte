<script lang="ts">
  import { pluginSettingValues, type Plugin, type PluginChoices } from '../../shared/plugins';
  import {
    changePluginSetting,
    instanceKey,
    pluginChoices,
    pluginProblem,
    pluginStatuses,
    pluginsAvailable,
    turnOffPlugin,
    turnOnPlugin,
  } from '../lib/plugin-host';
  import { activeServer, type ServerConnection } from '../lib/store';
  import { PLUGINS } from '../plugins';

  // The plugins, for the server in use. What a plugin says about itself comes from its manifest, and what it shows from
  // its status, so a plugin needs no screen of its own.

  /** Why a plugin cannot be turned on, by plugin id. Null when it can, and missing while that is being found out. */
  let problems: Record<string, string | null> = {};
  let errors: Record<string, string> = {};
  let busy = false;

  // Asked again for another server, and after a sign-in.
  $: signedInTo = `${$activeServer?.id} ${$activeServer?.apiToken}`;
  $: checkFor(signedInTo);

  function checkFor(_signedInTo: string) {
    problems = {};
    errors = {};
    void check();
  }

  async function check() {
    const server = $activeServer;
    if (!server || !pluginsAvailable()) return;
    for (const { manifest } of PLUGINS) {
      const problem = await pluginProblem(manifest, server);
      // The user may have gone to another server meanwhile.
      if ($activeServer?.id !== server.id) return;
      problems = { ...problems, [manifest.id]: problem };
    }
  }

  const choiceOf = (choices: PluginChoices, plugin: Plugin, server: ServerConnection) => choices[plugin.manifest.id]?.[server.id];

  async function change(plugin: Plugin, action: () => Promise<void>) {
    const { id } = plugin.manifest;
    busy = true;
    errors = { ...errors, [id]: '' };
    try {
      await action();
    } catch (error) {
      errors = { ...errors, [id]: `The change was not made. ${error instanceof Error ? error.message : String(error)}` };
    } finally {
      busy = false;
    }
  }

  function toggle(event: Event, plugin: Plugin, server: ServerConnection) {
    const input = event.currentTarget as HTMLInputElement;
    const enabled = input.checked;
    void change(plugin, () => (enabled ? turnOnPlugin(plugin, server) : turnOffPlugin(plugin.manifest.id, server.id))).then(() => {
      // A change that was refused leaves the choice as it was, and the box has to show that.
      input.checked = choiceOf($pluginChoices, plugin, server)?.enabled === true;
    });
  }
</script>

{#if pluginsAvailable() && $activeServer}
  {@const server = $activeServer}
  <section aria-labelledby="settings-plugins-heading" class="rounded-lg border border-gray-200 bg-white p-4 shadow">
    <h3 id="settings-plugins-heading" tabindex="-1" class="scroll-mt-4 text-lg font-semibold text-gray-900 focus:outline-none">Plugins</h3>
    <p class="mt-1 text-sm text-gray-500">Extra features, each off until you turn it on. These settings are for {server.name}; every server has its own.</p>

    {#each PLUGINS as plugin (plugin.manifest.id)}
      {@const manifest = plugin.manifest}
      {@const choice = choiceOf($pluginChoices, plugin, server)}
      {@const on = choice?.enabled === true}
      {@const problem = problems[manifest.id]}
      {@const status = $pluginStatuses[instanceKey(manifest.id, server.id)]}
      {@const values = pluginSettingValues(manifest, choice)}
      <div class="mt-4 border-t border-gray-100 pt-4 text-sm text-gray-800">
        <label class="flex items-start gap-2">
          <!-- What is on can always be turned off, also when it could not be turned on now. -->
          <input
            type="checkbox"
            checked={on}
            disabled={busy || (!on && problem !== null)}
            aria-describedby="plugin-{manifest.id}-about"
            class="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 disabled:opacity-60"
            on:change={(event) => toggle(event, plugin, server)}
          >
          <span>
            <span class="font-medium">{manifest.name}</span>
            <span id="plugin-{manifest.id}-about" class="block text-gray-500">{manifest.description}</span>
          </span>
        </label>

        <div class="ml-6">
          {#if !on && problem === undefined}
            <p role="status" class="mt-2 text-gray-500">Checking whether {server.name} supports this…</p>
          {:else if !on && problem}
            <p class="mt-2 text-amber-700">{problem}</p>
            <button
              type="button"
              class="mt-2 rounded-md border border-gray-300 bg-white px-3 py-1 text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
              on:click={() => checkFor(signedInTo)}
            >
              Check again
            </button>
          {/if}
          {#if errors[manifest.id]}
            <p role="alert" class="mt-2 text-red-700">{errors[manifest.id]}</p>
          {/if}

          <h4 class="mt-3 font-medium">What it records</h4>
          <ul class="mt-1 list-disc space-y-1 pl-5 text-gray-600">
            {#each manifest.records as sentence}
              <li>{sentence}</li>
            {/each}
            <li>Turning it off stops it at once, and deletes what is kept on this computer, sent or not. What the server has stays there.</li>
          </ul>

          {#each manifest.settings as setting (setting.key)}
            <label class="mt-3 flex flex-wrap items-center gap-2">
              {setting.label}
              <select
                disabled={busy}
                class="rounded border border-gray-300 bg-white px-2 py-1.5 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
                value={values[setting.key]}
                on:change={(event) => {
                  const value = Number(event.currentTarget.value);
                  void change(plugin, () => changePluginSetting(manifest.id, server.id, setting.key, value));
                }}
              >
                {#each setting.options as option (option.value)}
                  <option value={option.value}>{option.label}</option>
                {/each}
              </select>
            </label>
          {/each}

          {#if status}
            <p class="mt-3 {status.state === 'problem' ? 'text-red-700' : 'text-gray-700'}">{status.message}</p>
            {#if status.report && status.report.rows.length > 0}
              <div class="mt-2 max-h-72 overflow-auto rounded border border-gray-200">
                <table class="w-full text-left">
                  <caption class="sr-only">What {manifest.name} recorded, the latest first</caption>
                  <thead class="bg-gray-50 text-gray-600">
                    <tr>{#each status.report.columns as column}<th scope="col" class="px-3 py-1.5 font-medium">{column}</th>{/each}</tr>
                  </thead>
                  <tbody class="divide-y divide-gray-100">
                    {#each status.report.rows as row}
                      <tr>{#each row as cell}<td class="px-3 py-1.5">{cell}</td>{/each}</tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            {/if}
          {/if}
        </div>
      </div>
    {/each}
  </section>
{/if}
