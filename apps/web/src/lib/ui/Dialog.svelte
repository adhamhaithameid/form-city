<script lang="ts">
  import { t } from '../i18n/i18n.svelte';
  import { onMount, type Snippet } from 'svelte';
  import IconButton from './IconButton.svelte';

  let { title, testid, onclose, children, foot, wide = false }: { title: string; testid: string; onclose: () => void; children: Snippet; foot?: Snippet; wide?: boolean } = $props();
  let dialog: HTMLDialogElement;
  let body: HTMLElement;
  onMount(() => {
    dialog.showModal();
    // A long text with no button in it: the keyboard must reach it, or it cannot scroll.
    if (body.scrollHeight > body.clientHeight && !body.querySelector('button, a, input, select, textarea')) body.tabIndex = 0;
  });
</script>

<!-- A click on the backdrop closes it, as Escape does. -->
<dialog bind:this={dialog} {onclose} onclick={(e) => e.target === dialog && dialog.close()} aria-labelledby={`${testid}-title`} class={['fc-dialog', wide ? 'w-[min(56rem,calc(100vw-2rem))]' : 'w-[min(28rem,calc(100vw-2rem))]']} data-testid={testid}>
  <div class="flex max-h-[85dvh] flex-col text-sm">
    <header class="flex items-center justify-between gap-2 py-2 ps-4 pe-2">
      <h2 id={`${testid}-title`} class="text-base font-semibold">{title}</h2>
      <IconButton icon="close" label={t('Close')} onclick={() => dialog.close()} />
    </header>
    <div class="flex-1 overflow-y-auto px-4 pb-4" bind:this={body}>{@render children()}</div>
    {#if foot}<footer class="fc-dialog-foot">{@render foot()}</footer>{/if}
  </div>
</dialog>
