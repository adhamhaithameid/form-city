<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { crashReport } from '../lib/telemetry/crash';

  const missing = $derived(page.status === 404);
  let report = $state('');
</script>

<svelte:head>
  <title>{missing ? 'Page not found' : 'Something went wrong'} · Form City</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<main id="main" tabindex="-1" data-hydrated="true" data-testid="error-page" class="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 bg-[var(--fc-surface-solid)] p-6 text-[var(--fc-text)]">
  <h1 class="text-2xl font-semibold">{missing ? 'This page does not exist' : 'Something went wrong'}</h1>
  <p>{missing ? 'The address can be wrong, or the page has moved.' : 'Your cities are safe on this device. Load the page again. If this happens again, please tell us.'}</p>
  <p class="flex flex-wrap gap-2">
    <a class="fc-btn fc-btn-primary" href={resolve('/app')} data-sveltekit-reload>Open the app</a>
    {#if !missing}<button type="button" class="fc-btn fc-btn-secondary" onclick={() => (report = crashReport())}>Show a report</button>{/if}
  </p>
  {#if report}
    <label class="block"><span class="font-semibold">What to send us</span>
      <span class="fc-muted block">It has the version, your browser, and the place in our code. It has no text of your survey.</span>
      <textarea class="fc-field mt-2 h-48 w-full font-mono text-xs" readonly data-testid="crash-report">{report}</textarea>
    </label>
    <p><a class="fc-link" href="https://github.com/adhamhaithameid/form-city/issues/new" rel="external noopener noreferrer" target="_blank">Write to us on GitHub</a></p>
  {/if}
</main>
