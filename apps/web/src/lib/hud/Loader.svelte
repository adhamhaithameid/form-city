<script lang="ts">
  import { t } from '../i18n/i18n.svelte';

  /**
   * Covers the page until the whole city is there. CSS shows the number: a small script in app.html counts the files before
   * this page runs, and `progress.ts` goes on from there. Clicks and keys go through, so nothing waits for it. Only the
   * button for low graphics takes a click: for a computer on which the city is slow.
   */
  let { done, low, onlow }: { done: boolean; low: boolean; /** Not set until the page can answer a click. */ onlow?: (on: boolean) => void } = $props();
</script>

<div class="fc-loader" class:fc-loader-done={done} role="status" data-testid="loader" data-done={done}>
  {#if !done}
    <div class="fc-loader-ring" aria-hidden="true"></div>
    <p class="mt-4 font-medium">{t('Loading the city…')}</p>
    <p class="fc-loader-left fc-muted" aria-hidden="true"></p>
    <!-- The browser needs a third of a second to find a font for these signs. It does that now, and not when you begin to walk. -->
    <span class="sr-only" aria-hidden="true">⌘ ↵ ← → − ≈</span>
    {#if onlow}
      <button type="button" class="fc-btn fc-btn-secondary pointer-events-auto mt-6" aria-pressed={low} data-testid="low-graphics" onclick={() => onlow(!low)}>{low ? t('Low graphics are on. Use the best') : t('Use low graphics: faster')}</button>
    {/if}
  {/if}
</div>
