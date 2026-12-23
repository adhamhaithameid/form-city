<script lang="ts">
  import Dialog from '../ui/Dialog.svelte';
  import Icon from '../ui/Icon.svelte';
  import { resultsOf, savedOf, type SavedProject } from '../storage/saved';
  import type { Project } from '../wizard/wizard';

  let { project, ondownload, onclose }: { project: Project; ondownload: (s: SavedProject) => void; onclose: () => void } = $props();
  let what = $state<'results' | 'all'>('results');
  const results = $derived(resultsOf(project));
  const names = (list: string[]) => list.slice(0, 3).map((t) => `“${t}”`).join(', ') + (list.length > 3 ? `, and ${list.length - 3} more` : '');
  const save = () => (what === 'all' ? ondownload(savedOf(project)) : results.ok && ondownload(results.saved));
</script>

<Dialog title="Share this city" testid="share-dialog" {onclose}>
  <ol class="list-decimal space-y-1 ps-5">
    <li>Download the file.</li>
    <li>Send it by email or chat.</li>
    <li>They open Form City and drop the file on the page.</li>
  </ol>
  <fieldset class="mt-3">
    <legend class="font-semibold">What is in the file</legend>
    <label class="fc-choice"><input type="radio" bind:group={what} value="results" data-testid="share-results" /><span>Only the results: counts and shares</span></label>
    {#if !project.results}<label class="fc-choice"><input type="radio" bind:group={what} value="all" data-testid="share-all" /><span>Every response, so that you can change the city later</span></label>{/if}
  </fieldset>
  {#if what === 'all'}
    <p class="fc-alert fc-alert-warn mt-2" data-testid="share-warning"><Icon name="warn" /><span>The file holds every response, including names or emails if your data has them. Send it only to people you trust.</span></p>
  {:else if !results.ok}
    <p class="fc-alert fc-alert-danger mt-2" role="alert"><Icon name="alert" /><span>{results.error}</span></p>
  {:else if !project.results}
    <ul class="fc-muted mt-2 list-disc space-y-1 ps-5" data-testid="share-report" dir="auto">
      {#if results.report.removedColumns.length}<li>Left out, because they look personal: {names(results.report.removedColumns.map((c) => c.title))}.</li>{/if}
      {#if results.report.countOnlyQuestions.length}<li>Only the number of answers: {names(results.report.countOnlyQuestions)}.</li>{/if}
      {#if results.report.hiddenOptions}<li>Hidden, because very few people gave them: {results.report.hiddenOptions} {results.report.hiddenOptions === 1 ? 'answer' : 'answers'}.</li>{/if}
      <li>No row of your table is in the file.</li>
    </ul>
  {/if}
  {#snippet foot()}
    <button type="button" class="fc-btn fc-btn-primary fc-btn-sm" data-testid="share-download" disabled={what === 'results' && !results.ok} onclick={save}>Download .formcity file</button>
  {/snippet}
</Dialog>
