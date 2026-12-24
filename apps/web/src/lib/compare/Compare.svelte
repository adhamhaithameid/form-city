<script lang="ts">
  import { onMount } from 'svelte';
  import { clearChanges, type SurveyChanges } from '@form-city/core';
  import { day, pct, t, tn, together } from '../i18n/i18n.svelte';
  import { listCities, type StoredCity } from '../storage/idb';
  import Dialog from '../ui/Dialog.svelte';
  import Icon from '../ui/Icon.svelte';

  /** First pick a city, and then read what changed, the biggest change first. */
  let { currentId, olderName, changes, titleOf, lines, onpick, onopen, onnew, onstop, onclose }: {
    currentId: string | null;
    olderName: string | null;
    changes: SurveyChanges | null;
    titleOf: (questionId: string) => string;
    /** The city shows the lines of the older survey. */
    lines: boolean;
    onpick: (c: StoredCity) => void;
    onopen: (questionId: string) => void;
    onnew: () => void;
    onstop: () => void;
    onclose: () => void;
  } = $props();
  let cities = $state.raw<StoredCity[] | null>(null);
  onMount(async () => {
    cities = (await listCities().catch(() => [])).filter((c) => c.id !== currentId);
  });
  const clear = $derived(changes ? clearChanges(changes) : []);
  const answers = $derived(changes?.questions.reduce((n, q) => n + q.answers.length, 0) ?? 0);
</script>

<Dialog title={changes && olderName ? t('Changes since {name}', { name: olderName }) : t('Compare with another survey')} testid="compare-surveys" {onclose}>
  {#if changes && olderName}
    {#if clear.length}
      <ul class="-mx-3" data-testid="changes">
        {#each clear as c (c.questionId + c.id + c.gone)}
          <li>
            <button type="button" class="fc-row items-start gap-3 py-2" onclick={() => onopen(c.questionId)}>
              <span class={['mt-0.5 shrink-0', c.change === 'lower' && 'rotate-180']}><Icon name="up" size={18} /></span>
              <span class="min-w-0 flex-1 text-start"><span class="block font-medium break-words" dir="auto">{c.label}</span><span class="fc-muted block break-words" dir="auto">{titleOf(c.questionId)}</span></span>
              <span class="shrink-0 tabular-nums">{t('{before} before, {now} now', { before: pct(c.before, 0), now: pct(c.now, 0) })}</span>
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <p data-testid="no-changes">{changes.questions.length ? t('No answer changed clearly.') : t('These two surveys have no question in common. Questions match when their titles are the same.')}</p>
    {/if}
    {#if changes.questions.length}
      <p class="fc-muted mt-3">{tn('{n} answer was compared.', '{n} answers were compared.', answers)} {t('A small difference, or one with few people, can be chance. This list leaves it out.')}</p>
      {#if lines}<p class="fc-muted mt-1">{t('Thin lines in the city show the height that an answer had before.')}</p>{/if}
    {/if}
    {#each [[t('Only in this survey'), changes.onlyNow], [t('Only in the older survey'), changes.onlyBefore]] as [title, list], i (i)}
      {#if list.length}
        <h3 class="mt-4 font-semibold">{title}</h3>
        <ul class="fc-muted mt-1 list-disc ps-5">{#each list as q, n (n)}<li dir="auto">{q}</li>{/each}</ul>
      {/if}
    {/each}
  {:else}
    <p>{t('Choose the older survey, such as the one of last year. Questions match when their titles are the same.')}</p>
    <ul class="-mx-3 mt-2">
      {#each cities ?? [] as c (c.id)}
        <li>
          <button type="button" class="fc-row flex-col !items-start justify-center" data-testid="compare-pick" onclick={() => onpick(c)}>
            <span class="w-full truncate font-medium" dir="auto">{c.saved.name}</span>
            <span class="fc-muted">{together([tn('{n} response', '{n} responses', c.saved.results?.aggregates.responseCount ?? c.saved.table.rows.length), day(c.savedAt)], 'unit')}</span>
          </button>
        </li>
      {/each}
    </ul>
    {#if cities && cities.length === 0}<p class="fc-muted mt-2" data-testid="compare-none">{t('There is no other city yet. Import the other survey first. Both stay in “My cities”.')}</p>{/if}
  {/if}
  {#snippet foot()}
    {#if changes}<button type="button" class="fc-btn fc-btn-secondary fc-btn-sm" data-testid="compare-stop" onclick={onstop}>{t('Stop comparing')}</button>
    {:else}<button type="button" class="fc-btn fc-btn-primary fc-btn-sm" onclick={onnew}>{t('Import data')}</button>{/if}
  {/snippet}
</Dialog>
