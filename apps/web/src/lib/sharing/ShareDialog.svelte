<script lang="ts">
  import { t, tn, together } from '../i18n/i18n.svelte';
  import { resolve } from '$app/paths';
  import Dialog from '../ui/Dialog.svelte';
  import Icon from '../ui/Icon.svelte';
  import { resultsOf, savedOf, type SavedProject } from '../storage/saved';
  import { canSend } from '../hud/give';
  import type { Project } from '../wizard/wizard';

  let { project, ondownload, onclose }: { project: Project; ondownload: (s: SavedProject) => void; onclose: () => void } = $props();
  let what = $state<'results' | 'all'>('results');
  const sends = canSend();
  const results = $derived(resultsOf(project));
  const names = (list: string[]) => together([...list.slice(0, 3).map((name) => `“${name}”`), ...(list.length > 3 ? [tn('{n} more', '{n} more', list.length - 3)] : [])]);
  const save = () => (what === 'all' ? ondownload(savedOf(project)) : results.ok && ondownload(results.saved));
</script>

<Dialog title={t('Share this city')} testid="share-dialog" {onclose}>
  <ol class="list-decimal space-y-1 ps-5">
    {#if !sends}<li>{t('Download the file.')}</li>{/if}
    <li>{t('Send it by email or chat.')}</li>
    <li>{t('They open {site}, choose “{action}” in the menu, and pick the file.', { site: location.host + resolve('/app'), action: t('Import data') })}</li>
  </ol>
  <p class="fc-muted mt-2">{t('The city opens for them as you see it now: the same open question, the same side, day or night.')}</p>
  <fieldset class="mt-3">
    <legend class="font-semibold">{t('What is in the file')}</legend>
    <label class="fc-choice"><input type="radio" bind:group={what} value="results" data-testid="share-results" /><span>{t('Only the results: counts and shares')}</span></label>
    {#if !project.results}<label class="fc-choice"><input type="radio" bind:group={what} value="all" data-testid="share-all" /><span>{t('Every response, so that you can change the city later')}</span></label>{/if}
  </fieldset>
  {#if what === 'all'}
    <p class="fc-alert fc-alert-warn mt-2" data-testid="share-warning"><Icon name="warn" /><span>{t('The file holds every response, including names or emails if your data has them. Send it only to people you trust.')}</span></p>
  {:else if !results.ok}
    <p class="fc-alert fc-alert-danger mt-2" role="alert"><Icon name="alert" /><span>{t(results.error)}</span></p>
  {:else if !project.results}
    <ul class="fc-muted mt-2 list-disc space-y-1 ps-5" data-testid="share-report" dir="auto">
      {#if results.report.removedColumns.length}<li>{t('Left out, because they look personal: {list}.', { list: names(results.report.removedColumns.map((c) => c.title)) })}</li>{/if}
      {#if results.report.countOnlyQuestions.length}<li>{t('Only the number of answers: {list}.', { list: names(results.report.countOnlyQuestions) })}</li>{/if}
      {#if results.report.hiddenOptions}<li>{tn('Hidden, because very few people gave it: {n} answer.', 'Hidden, because very few people gave them: {n} answers.', results.report.hiddenOptions)}</li>{/if}
      <li>{t('No row of your table is in the file.')}</li>
      <li>{t('Share again only after many new responses. The difference between two files can show what a new person answered.')}</li>
    </ul>
  {/if}
  {#snippet foot()}
    <button type="button" class="fc-btn fc-btn-quiet fc-btn-sm" data-testid="share-cancel" onclick={onclose}>{t('Cancel')}</button>
    <button type="button" class="fc-btn fc-btn-primary fc-btn-sm" data-testid="share-download" disabled={what === 'results' && !results.ok} onclick={save}>{sends ? t('Send the file') : t('Download .formcity file')}</button>
  {/snippet}
</Dialog>
