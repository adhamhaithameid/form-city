<script lang="ts">
  import { t } from '../i18n/i18n.svelte';
  import { crashReport, issueUrl } from '../telemetry/crash';
  import Dialog from '../ui/Dialog.svelte';
  import Icon from '../ui/Icon.svelte';

  /** Words about a problem, for the public list of issues. This page sends nothing: GitHub opens with the text in it. */
  let { onclose }: { onclose: () => void } = $props();
  let words = $state('');
  const report = crashReport();
</script>

<Dialog title={t('Report a problem')} testid="problem" {onclose}>
  <label class="block"><span class="font-semibold">{t('What went wrong?')}</span>
    <textarea class="fc-field mt-1 w-full" rows="4" dir="auto" bind:value={words} data-testid="problem-words"></textarea>
  </label>
  <p class="fc-alert fc-alert-warn mt-3"><Icon name="warn" /><span>{t('Everybody can read the report. Do not write names or answers from your survey.')}</span></p>
  <details class="mt-2">
    <summary class="fc-link w-fit cursor-pointer py-1">{t('See what else is in the report')}</summary>
    <pre class="fc-muted mt-1 max-h-40 overflow-auto text-xs whitespace-pre-wrap" dir="ltr" data-testid="problem-report">{report}</pre>
  </details>
  <p class="fc-muted mt-2">{t('GitHub opens with this text, and you send it there. You need a free GitHub account.')}</p>
  {#snippet foot()}
    <button type="button" class="fc-btn fc-btn-quiet fc-btn-sm" onclick={onclose}>{t('Cancel')}</button>
    <a class="fc-btn fc-btn-primary fc-btn-sm" href={issueUrl(words, report)} target="_blank" rel="external noopener noreferrer" data-testid="problem-go">{t('Continue on GitHub')}</a>
  {/snippet}
</Dialog>
