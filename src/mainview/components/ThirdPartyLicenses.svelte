<script lang="ts">
  // The licence texts of the code built into the app. The list is generated (scripts/release/third-party.mjs) and is
  // large, so it is loaded only when the user asks for it, and each text is put on the page only when it is opened.
  type Package = { name: string; version: string | null; license: string; url: string | null; texts: number[] };
  type Licenses = { packages: Package[]; texts: string[] };

  let licenses: Licenses | null = null;
  let state: 'closed' | 'loading' | 'open' | 'failed' = 'closed';
  let opened: Record<number, boolean> = {};

  async function toggle() {
    if (state === 'open') {
      state = 'closed';
      return;
    }
    state = 'loading';
    try {
      licenses ??= (await import('../third-party-licenses.json')).default as Licenses;
      state = 'open';
    } catch {
      state = 'failed';
    }
  }
</script>

<section aria-labelledby="third-party-heading" class="bg-white rounded-lg shadow border border-gray-200 p-6 space-y-3">
  <h2 id="third-party-heading" class="text-lg font-semibold text-gray-900">Third-party licences</h2>
  <p class="text-sm text-gray-700">Gemiredmine is built with open-source software. These are the packages in it and their licences.</p>
  <button
    type="button"
    class="py-2 px-4 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
    aria-expanded={state === 'open'}
    disabled={state === 'loading'}
    on:click={toggle}
  >
    {state === 'open' ? 'Hide licences' : 'Show licences'}
  </button>

  {#if state === 'failed'}
    <p role="alert" class="text-sm text-red-700">The licences could not be loaded. Try again.</p>
  {:else if state === 'open' && licenses}
    <ul class="divide-y divide-gray-200 border-t border-gray-200" data-testid="third-party-list">
      {#each licenses.packages as item, index}
        <li>
          <details on:toggle={(event) => (opened[index] = event.currentTarget.open)}>
            <summary class="cursor-pointer py-2 text-sm text-gray-900 break-words">
              {item.name}{item.version ? ` ${item.version}` : ''} <span class="text-gray-500">{item.license}</span>
            </summary>
            {#if opened[index]}
              <div class="pb-3 space-y-3">
                {#if item.url?.startsWith('https://')}
                  <a href={item.url} target="_blank" rel="noopener noreferrer" class="text-xs text-blue-700 underline break-all">{item.url}</a>
                {/if}
                {#each item.texts as text}
                  <pre class="text-xs text-gray-700 whitespace-pre-wrap break-words bg-gray-50 rounded p-3">{licenses.texts[text]}</pre>
                {/each}
              </div>
            {/if}
          </details>
        </li>
      {/each}
    </ul>
  {/if}
</section>
