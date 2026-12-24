<script lang="ts">
  import ServerLogin from './ServerLogin.svelte';
  import { credentialsRestoring } from './lib/credentials';
  import type { ServerConnection } from './lib/store';

  // Shows what is inside only for a server the user is signed in to, and the sign-in form otherwise.

  export let server: ServerConnection | null;
  /** Whether this part is on show. One sign-in form is shown at a time, so that its fields have unique ids. */
  export let active = true;
</script>

{#if !server}
  <p class="text-gray-600">Choose a server from the user menu to see its data.</p>
{:else if server.apiToken}
  <slot />
{:else if active}
  {#if $credentialsRestoring}
    <!-- The saved sign-ins are being read, so the form would only flash up. -->
    <p role="status" class="text-gray-600">Reading your saved sign-ins…</p>
  {:else}
    <!-- Another server gets a fresh form, so one server's user name is not offered to the next. -->
    {#key server.id}
      <ServerLogin {server} />
    {/key}
  {/if}
{/if}
