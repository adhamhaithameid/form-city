<script lang="ts">
  import { takeFocus } from '../ui/focus';
  import { num, pct, t, tn } from '../i18n/i18n.svelte';
  import type { Aggregates, Dataset, SavedThemes } from '@form-city/core';
  import type { CitySpec } from '@form-city/city';
  import type { InfoOf } from '../city/dress';
  import { legendLines } from '../i18n/labels';
  import Icon from '../ui/Icon.svelte';
  import { KIND_NAMES } from '../wizard/wizard';
  import { colorsOf } from './colors';
  import { NO_THEMES, THEMES_NOT_SHARED, detailOf, rowsOf, selectBuilding, type Selection } from './explorer';

  let { city, dataset, aggregates, themes = {}, infoOf, onselect, onclose }: { city: CitySpec; dataset: Dataset; aggregates: Aggregates; themes?: Record<number, SavedThemes>; infoOf: InfoOf; onselect: (s: Selection) => void; onclose: () => void } = $props();

  let word = $state('');
  const plain = (s: string) => s.normalize('NFKC').toLocaleLowerCase();
  /** Every question with its rows. A search looks in the titles and in the answers. */
  const parts = $derived(
    city.districts
      .map((d) => ({
        district: d,
        questions: city.buildings
          .filter((b) => b.districtId === d.id)
          .flatMap((b) => {
            const q = detailOf(selectBuilding(b.questionId, city), city, dataset, aggregates, themes);
            return q.level === 'question' ? [{ id: b.questionId, q, rows: rowsOf(q), colors: colorsOf(city, b.questionId, infoOf) }] : [];
          })
          .filter(({ q, rows }) => [q.title, ...rows.map((r) => r.label)].some((s) => plain(s).includes(plain(word.trim()))))
      }))
      .filter((p) => p.questions.length > 0)
  );
  const jump = (id: string) => document.getElementById(`q-${id}`)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
</script>

<!-- The same numbers as the city, as plain tables: for screen readers, keyboards, and print. -->
<section aria-label={t('Results as tables')} data-focus {@attach takeFocus} class="absolute inset-0 z-20 overflow-y-auto bg-[var(--fc-sunken)] text-sm text-[var(--fc-text)] outline-none" data-testid="table-view">
  <header class="fc-view-bar">
    <div class="min-w-0 flex-1">
      <h1 class="truncate text-lg font-semibold" dir="auto">{dataset.title}</h1>
      <p class="fc-muted truncate">{tn('{n} response', '{n} responses', aggregates.responseCount)}. {legendLines(city.legend).join('. ')}</p>
    </div>
    <label class="relative max-sm:order-last max-sm:w-full">
      <span class="sr-only">{t('Find a question or an answer')}</span>
      <span class="pointer-events-none absolute inset-y-0 start-2.5 flex items-center text-[var(--fc-muted)]"><Icon name="search" size={16} /></span>
      <input type="search" class="fc-field w-full ps-9! sm:w-64" placeholder={t('Find a question or an answer')} bind:value={word} data-testid="table-find" />
    </label>
    <button type="button" class="fc-btn fc-btn-secondary fc-btn-sm shrink-0" onclick={onclose}>{t('Back to the city')}</button>
  </header>

  <div class="mx-auto grid max-w-7xl gap-6 p-4 md:p-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
    <nav class="sticky top-24 hidden max-h-[calc(100dvh-7rem)] self-start overflow-y-auto lg:block" aria-label={t('Questions')}>
      {#each parts as p (p.district.id)}
        <p class="fc-muted mt-4 px-2 pb-1 font-semibold first:mt-0" dir="auto">{p.district.title}</p>
        {#each p.questions as { id, q } (id)}<button type="button" class="fc-row w-full" onclick={() => jump(id)}><span class="line-clamp-2 text-start" dir="auto">{q.title}</span></button>{/each}
      {/each}
    </nav>

    <div class="min-w-0">
      {#each parts as p (p.district.id)}
        <h2 class="mt-8 mb-3 text-base font-semibold first:mt-0" dir="auto">{p.district.title}</h2>
        <div class="grid items-start gap-4 xl:grid-cols-2">
          {#each p.questions as { id, q, rows, colors } (id)}
            <article id={`q-${id}`} class="fc-card scroll-mt-24">
              <table class="fc-table w-full text-start" data-testid={q.kind === 'text' ? 'themes-table' : undefined}>
                <caption class="pb-2 text-start">
                  <span class="block text-base leading-snug font-semibold break-words" dir="auto">{q.title}{#if q.kind === 'text'}: {q.grouped ? t('themes') : t('top words')}{/if}</span>
                  <span class="fc-muted block">{t(KIND_NAMES[q.kind])}. {t('{n} of {all} answered.', { n: q.answered, all: q.responses })}</span>
                </caption>
                <thead>
                  <tr><th scope="col">{q.kind !== 'text' ? t('Answer') : q.grouped ? t('Theme|of answers') : t('Word')}</th><th scope="col" class="fc-num">{q.kind === 'text' ? t('Answers') : t('Count|number of answers')}</th><th scope="col" class="fc-num">{t('Share|part of all answers')}</th></tr>
                </thead>
                <tbody>
                  {#each rows as o (o.id)}
                    <tr>
                      <th scope="row" class="w-full font-normal break-words" dir="auto">{o.label}<span class="fc-share-line" style:inline-size="{Math.min(100, o.share * 100)}%" style:background={colors.get(o.id)} aria-hidden="true"></span></th>
                      <td class="fc-num" dir="ltr">{num(o.count)}</td>
                      <td class="fc-num" dir="ltr">{pct(o.share)}</td>
                    </tr>
                  {:else}
                    <tr><td colspan="3" class="fc-muted">{t(q.kind !== 'text' ? 'No answer could be counted.' : q.themes ? NO_THEMES : THEMES_NOT_SHARED)}</td></tr>
                  {/each}
                </tbody>
              </table>
              <button type="button" class="fc-btn fc-btn-quiet fc-btn-sm mt-2 -ms-2" onclick={() => onselect(selectBuilding(id, city))}><Icon name="city" size={16} />{t('Show in the city')}<span class="sr-only">: {q.title}</span></button>
            </article>
          {/each}
        </div>
      {:else}
        <p class="fc-muted py-16 text-center" role="status">{t('Nothing has this text.')}</p>
      {/each}
    </div>
  </div>
</section>
