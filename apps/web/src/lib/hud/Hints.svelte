<script lang="ts">
  import { t } from '../i18n/i18n.svelte';
  import { onMount } from 'svelte';
  import IconButton from '../ui/IconButton.svelte';

  /**
   * The first visit. A card says what the city is, and then three short hints follow. Each one leaves when you have done it.
   * `sample` is true while the city is our sample. A person who made a city knows what it is.
   */
  let { turned, entered, searched, sample, onimport }: { turned: boolean; entered: boolean; searched: boolean; sample: boolean; onimport: () => void } = $props();
  const KEY = 'formcity.hints';
  const MET = 'formcity.welcome';
  let done = $state(true);
  let met = $state(true);
  onMount(() => {
    try {
      done = localStorage.getItem(KEY) === '1';
      met = done || localStorage.getItem(MET) === '1';
    } catch {
      done = true;
    }
  });
  const hint = $derived(!turned ? t('Drag to turn the city.') : !entered ? t('Click a building to open it.') : !searched ? t('Search finds any question or answer.') : null);
  const keep = (key: string) => {
    try {
      localStorage.setItem(key, '1');
    } catch { /* it shows again next time */ }
  };
  function finish() {
    done = true;
    keep(KEY);
  }
  function meet() {
    met = true;
    keep(MET);
  }
  $effect(() => {
    if (!done && !hint) finish();
  });
  $effect(() => {
    if (!met && (turned || entered || searched)) meet(); // you look around already
  });
</script>

{#if !met && sample}
  <section class="fc-panel pointer-events-auto max-w-[min(23rem,calc(100vw-1.5rem))] p-4" aria-labelledby="welcome-title" data-testid="welcome">
    <h2 id="welcome-title" class="text-base font-semibold">{t('This city is a survey')}</h2>
    <p class="mt-1">{t('Each building is one question. Each answer has floors: more floors mean more people.')}</p>
    <p class="fc-muted mt-1">{t('You see a sample from a cafe. Your own survey stays on this device.')}</p>
    <div class="mt-3 flex flex-wrap gap-2">
      <button type="button" class="fc-btn fc-btn-primary fc-btn-sm" data-testid="welcome-look" onclick={meet}>{t('Look around')}</button>
      <button type="button" class="fc-btn fc-btn-secondary fc-btn-sm" data-testid="welcome-import" onclick={() => { meet(); onimport(); }}>{t('Use my survey')}</button>
    </div>
  </section>
{:else if !done && hint}
  <p class="fc-panel pointer-events-auto flex items-center gap-1 py-0.5 pe-0.5" role="status" data-testid="hint">{hint}<IconButton icon="close" label={t('Hide hints')} tip="top" onclick={finish} /></p>
{/if}
