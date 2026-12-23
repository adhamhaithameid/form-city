<script lang="ts">
  import { t } from '../i18n/i18n.svelte';
  import { onMount } from 'svelte';
  import IconButton from '../ui/IconButton.svelte';

  /** Three short hints for a first visit. Each one leaves when you have done it. */
  let { turned, entered, searched }: { turned: boolean; entered: boolean; searched: boolean } = $props();
  const KEY = 'formcity.hints';
  let done = $state(true);
  onMount(() => {
    try {
      done = localStorage.getItem(KEY) === '1';
    } catch {
      done = true;
    }
  });
  const hint = $derived(!turned ? t('Drag to turn the city.') : !entered ? t('Click a building to open it.') : !searched ? t('Search finds any question or answer.') : null);
  function finish() {
    done = true;
    try {
      localStorage.setItem(KEY, '1');
    } catch { /* it shows again next time */ }
  }
  $effect(() => {
    if (!done && !hint) finish();
  });
</script>

{#if !done && hint}
  <p class="fc-panel pointer-events-auto flex items-center gap-1 py-0.5 pe-0.5" role="status" data-testid="hint">{hint}<IconButton icon="close" label={t('Hide hints')} tip="top" onclick={finish} /></p>
{/if}
