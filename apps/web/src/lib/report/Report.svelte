<script lang="ts">
  import type { Aggregates, Dataset, SavedThemes } from '@form-city/core';
  import type { CitySpec } from '@form-city/city';
  import { day, num, pct, t, tn } from '../i18n/i18n.svelte';
  import { legendLines } from '../i18n/labels';
  import { NO_THEMES, THEMES_NOT_SHARED, detailOf, leadOf, rowsOf, selectBuilding } from '../explorer/explorer';
  import type { Brand } from '../plans/licence';
  import Icon from '../ui/Icon.svelte';
  import { KIND_NAMES } from '../wizard/wizard';

  /** The results on paper: a picture of the city, and one block for each question. The browser prints it, or saves it as a PDF. */
  let { city, dataset, aggregates, themes = {}, picture, brand, pro, onclose }: { city: CitySpec; dataset: Dataset; aggregates: Aggregates; themes?: Record<number, SavedThemes>; /** A PNG of the city, when this browser has 3D. */ picture: string | null; brand: Brand; pro: boolean; onclose: () => void } = $props();
</script>

<section aria-label={t('Report|to print')} class="fc-report" style:--brand={brand.color} data-testid="report">
  <div class="fc-report-bar">
    <button type="button" class="fc-btn fc-btn-quiet fc-btn-sm" onclick={onclose}><Icon name="left" size={18} />{t('Back to the city')}</button>
    <button type="button" class="fc-btn fc-btn-primary fc-btn-sm" data-testid="report-print" onclick={() => print()}>{t('Print, or save as PDF')}</button>
  </div>
  <article class="fc-paper">
    <header class="flex items-start justify-between gap-6 border-b-2 border-[var(--brand)] pb-4">
      <div class="min-w-0">
        <h1 class="text-2xl leading-tight font-semibold break-words" dir="auto">{dataset.title}</h1>
        <p class="mt-1 text-[var(--fc-paper-muted)]">{tn('{n} response', '{n} responses', aggregates.responseCount)}, {day(Date.now())}</p>
      </div>
      {#if brand.logo}<img src={brand.logo} alt="" class="max-h-16 max-w-44 shrink-0 object-contain" />{/if}
    </header>
    {#if picture}<img src={picture} alt={t('The city of this survey')} class="mt-4 w-full rounded-md" />{/if}
    <p class="mt-2 text-xs text-[var(--fc-paper-muted)]">{legendLines(city.legend).join('. ')}</p>
    {#each city.districts as d (d.id)}
      <h2 class="mt-8 text-lg font-semibold" dir="auto">{d.title}</h2>
      {#each city.buildings.filter((b) => b.districtId === d.id) as b (b.questionId)}
        {@const q = detailOf(selectBuilding(b.questionId, city), city, dataset, aggregates, themes)}
        {#if q.level === 'question'}
          {@const lead = leadOf(q)}
          <section class="fc-paper-question">
            <h3 class="font-semibold break-words" dir="auto">{q.title}</h3>
            <p class="text-xs text-[var(--fc-paper-muted)]">{t(KIND_NAMES[q.kind])}. {t('{n} of {all} answered.', { n: q.answered, all: q.responses })}</p>
            {#if lead}<p class="mt-1">{lead}</p>{/if}
            <table class="mt-2 w-full">
              <thead class="sr-only"><tr><th scope="col">{t('Answer')}</th><th scope="col">{t('Share|part of all answers')}</th><th scope="col">{t('Count|number of answers')}</th></tr></thead>
              <tbody>
                {#each rowsOf(q) as o (o.id)}
                  <tr>
                    <th scope="row" class="w-2/5 py-0.5 pe-3 text-start align-middle font-normal break-words" dir="auto">{o.label}</th>
                    <td class="align-middle"><span class="fc-paper-bar" style:inline-size="{Math.min(100, o.share * 100)}%"></span></td>
                    <td class="w-24 text-end align-middle whitespace-nowrap tabular-nums" dir="ltr">{pct(o.share)} · {num(o.count)}</td>
                  </tr>
                {:else}
                  <tr><td colspan="3" class="text-[var(--fc-paper-muted)]">{t(q.kind === 'text' ? (q.themes ? NO_THEMES : THEMES_NOT_SHARED) : 'No answer could be counted.')}</td></tr>
                {/each}
              </tbody>
            </table>
          </section>
        {/if}
      {/each}
    {/each}
    {#if !pro}<p class="mt-8 border-t border-[#d6d3d1] pt-2 text-xs text-[var(--fc-paper-muted)]">{t('Made with Form City')}</p>{/if}
  </article>
</section>
