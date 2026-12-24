<script lang="ts">
  import { takeFocus } from '../ui/focus';
  import { num, pct, t, tn } from '../i18n/i18n.svelte';
  import type { Aggregates, Dataset, SavedThemes } from '@form-city/core';
  import type { CitySpec } from '@form-city/city';
  import { legendLines } from '../i18n/labels';
  import { KIND_NAMES } from '../wizard/wizard';
  import { NO_THEMES, THEMES_NOT_SHARED, detailOf, selectBuilding, type Selection } from './explorer';

  let {
    city,
    dataset,
    aggregates,
    themes = {},
    onselect,
    onclose
  }: { city: CitySpec; dataset: Dataset; aggregates: Aggregates; themes?: Record<number, SavedThemes>; onselect: (s: Selection) => void; onclose: () => void } = $props();
</script>

<!-- The same numbers as the city, as plain tables: for screen readers, keyboards, and print. -->
<section aria-label={t('Results as tables')} data-focus {@attach takeFocus} class="outline-none absolute inset-0 z-20 overflow-y-auto bg-[var(--fc-surface-solid)] p-4 text-sm text-[var(--fc-text)] md:p-8" data-testid="table-view">
  <div class="mx-auto max-w-3xl pb-8">
    <div class="flex items-center justify-between gap-4">
      <h1 class="text-2xl font-semibold" dir="auto">{dataset.title}</h1>
      <button type="button" class="fc-btn fc-btn-secondary shrink-0" onclick={onclose}>{t('Back to the city')}</button>
    </div>
    <p class="fc-muted mt-2">{tn('{n} response', '{n} responses', aggregates.responseCount)}. {legendLines(city.legend).join('. ')}</p>

    {#each city.districts as district (district.id)}
      <h2 class="mt-10 text-lg font-semibold" dir="auto">{district.title}</h2>
      {#each city.buildings.filter((b) => b.districtId === district.id) as b (b.questionId)}
        {@const d = detailOf(selectBuilding(b.questionId, city), city, dataset, aggregates, themes)}
        {#if d.level === 'question'}
          {#if d.kind !== 'text'}
            <table class="fc-table mt-4 w-full text-start">
              <caption class="pb-2 text-start font-medium" dir="auto">
                {d.title}
                <span class="fc-muted font-normal">({t(KIND_NAMES[d.kind])}. {t('{n} of {all} answered.', { n: d.answered, all: d.responses })})</span>
              </caption>
              <thead>
                <tr><th scope="col">{t('Answer')}</th><th scope="col" class="fc-num">{t('Count|number of answers')}</th><th scope="col" class="fc-num">{t('Share|part of all answers')}</th></tr>
              </thead>
              <tbody>
                {#each d.options as o (o.id)}
                  <tr>
                    <th scope="row" class="font-normal" dir="auto">{o.label}</th>
                    <td class="fc-num" dir="ltr">{num(o.count)}</td>
                    <td class="fc-num" dir="ltr">{pct(o.share)}</td>
                  </tr>
                {:else}
                  <tr><td colspan="3" class="fc-muted">{t('No answer could be counted.')}</td></tr>
                {/each}
              </tbody>
            </table>
          {:else}
            <table class="fc-table mt-4 w-full text-start" data-testid="themes-table">
              <caption class="pb-2 text-start font-medium" dir="auto">
                {d.title}: {d.grouped ? t('themes') : t('top words')}
                <span class="fc-muted font-normal">({t(KIND_NAMES[d.kind])}. {t('{n} of {all} answered.', { n: d.answered, all: d.responses })})</span>
              </caption>
              <thead>
                <tr><th scope="col">{d.grouped ? t('Theme|of answers') : t('Word')}</th><th scope="col" class="fc-num">{t('Answers')}</th><th scope="col" class="fc-num">{t('Share|part of all answers')}</th></tr>
              </thead>
              <tbody>
                {#each d.themes ?? [] as w (w.id)}
                  <tr>
                    <th scope="row" class="font-normal" dir="auto">{w.label}</th>
                    <td class="fc-num" dir="ltr">{num(w.count)}</td>
                    <td class="fc-num" dir="ltr">{pct(w.share)}</td>
                  </tr>
                {:else}
                  <tr><td colspan="3" class="fc-muted">{t(d.themes ? NO_THEMES : THEMES_NOT_SHARED)}</td></tr>
                {/each}
              </tbody>
            </table>
          {/if}
          <button type="button" class="fc-link mt-1 inline-flex min-h-8 items-center max-sm:min-h-11" onclick={() => onselect(selectBuilding(b.questionId, city))}>{t('Show “{name}” in the city', { name: d.title })}</button>
        {/if}
      {/each}
    {/each}
  </div>
</section>
