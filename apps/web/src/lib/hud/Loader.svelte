<script lang="ts">
  import { t } from '../i18n/i18n.svelte';

  /**
   * Covers the page until the whole city is there. CSS shows the number: a small script in app.html counts the files before
   * this page runs, and `progress.ts` goes on from there. Clicks and keys go through, so nothing waits for it.
   */
  let { done }: { done: boolean } = $props();
</script>

<div class="fc-loader" class:fc-loader-done={done} role="status" data-testid="loader" data-done={done}>
  {#if !done}
    <div class="fc-loader-ring" aria-hidden="true"></div>
    <p class="mt-4 font-medium">{t('Loading the city…')}</p>
    <p class="fc-loader-left fc-muted" aria-hidden="true"></p>
  {/if}
</div>
