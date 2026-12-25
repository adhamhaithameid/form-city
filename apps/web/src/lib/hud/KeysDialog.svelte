<script lang="ts">
  import { t } from '../i18n/i18n.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import { MOVES, downKey } from './keys';

  let { onclose }: { onclose: () => void } = $props();
  /** The texts of the buttons name their key at the end. Here the key has its own column. */
  const bare = (s: string) => s.replace(/\s*[(（][A-Z][)）]\s*$/, '');
  const rows = $derived<[keys: string[], text: string][]>([
    [['←', '→'], t('Next or previous question')],
    [['Esc'], t('One step back')],
    [[`${downKey()} K`], t('Search')],
    [['+', '−'], t('Zoom')],
    [[',', '.'], t('Turn the city')],
    [['W', 'A', 'S', 'D'], t('Travel over the city')],
    [[t('Space|key')], t('Up|fly')],
    [[downKey()], t('Down|fly')],
    [['Shift'], t('Faster')],
    [['0'], t('The whole city again')],
    [['M'], bare(t('View from above (M)'))],
    [['?'], t('This list of keys')]
  ]);
  const moving = $derived<[keys: string[], text: string][]>([
    [['Enter'], t('Go inside')],
    [['Page Up', 'Page Down'], t('Floors')],
    [['G'], `${t('Get in')} / ${t('Get out')}`],
    [['H'], `${bare(t('Sound the horn (H)'))} / ${bare(t('Call like a gull (H)'))}`],
    [['V'], bare(t('Change view (V)'))],
    [['Esc'], t('Leave|back to the whole city')]
  ]);
</script>

{#snippet list(items: [string[], string][])}
  <dl class="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2">
    {#each items as [keys, text] (text)}
      <dt class="flex gap-1" dir="ltr">{#each keys as k (k)}<kbd class="fc-kbd">{k}</kbd>{/each}</dt>
      <dd>{text}</dd>
    {/each}
  </dl>
{/snippet}

<Dialog title={t('Keys|of the keyboard')} testid="keys" {onclose}>
  {@render list(rows)}
  <h3 class="fc-group">{t('Walking and flying')}</h3>
  <ul class="mt-1 list-disc space-y-1 ps-5">{#each Object.entries(MOVES) as [id, text] (id)}<li>{t(text, { down: downKey() })}</li>{/each}</ul>
  {@render list(moving)}
</Dialog>
