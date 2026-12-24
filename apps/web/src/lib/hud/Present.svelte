<script lang="ts">
  import { takeFocus } from '../ui/focus';
  import { num, pct, t, together } from '../i18n/i18n.svelte';
  import { onMount } from 'svelte';
  import type { QuestionAggregate } from '@form-city/core';
  import Dialog from '../ui/Dialog.svelte';
  import IconButton from '../ui/IconButton.svelte';

  /** A guided tour for a talk: one question at a time, with its top answer. */
  let { stops, onshow, onclose }: { stops: { id: string; title: string; agg: QuestionAggregate }[]; onshow: (questionId: string | null) => void; onclose: () => void } = $props();
  let chosen = $state<string[]>([]);
  let at = $state(-1); // -1 is the list
  onMount(() => { chosen = stops.map((s) => s.id); return () => { if (document.fullscreenElement) void document.exitFullscreen(); }; });
  const tour = $derived(stops.filter((s) => chosen.includes(s.id)));
  const now = $derived(tour[at]);
  const top = $derived(now && [...(now.agg.options.length ? now.agg.options : (now.agg.themes ?? []))].sort((a, b) => b.count - a.count)[0]);

  function go(i: number) {
    if (i < 0 || i >= tour.length) return;
    at = i;
    onshow(tour[i]!.id);
  }
  function start() {
    // Full screen is a bonus: a browser can refuse it.
    document.documentElement.requestFullscreen?.().catch(() => {});
    go(0);
  }
  function onkeydown(e: KeyboardEvent) {
    if (at < 0) return;
    if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) go(at + 1);
    else if (['ArrowLeft', 'PageUp'].includes(e.key)) go(at - 1);
    else if (e.key === 'Escape') onclose();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }
</script>

<svelte:window onkeydowncapture={onkeydown} />
<!-- In full screen, the browser takes Escape for itself: the page gets no key, only this event. -->
<svelte:document onfullscreenchange={() => { if (at >= 0 && !document.fullscreenElement) onclose(); }} />

{#if at < 0}
  <Dialog title={t('Present the results')} testid="present" {onclose}>
    <p class="fc-muted">{t('Choose the questions to show. Then use the arrow keys.')}</p>
    <ul class="mt-2">
      {#each stops as s (s.id)}
        <li><label class="fc-choice"><input type="checkbox" value={s.id} bind:group={chosen} /><span dir="auto">{s.title}</span></label></li>
      {/each}
    </ul>
    {#snippet foot()}<button type="button" class="fc-btn fc-btn-primary" disabled={tour.length === 0} data-testid="present-start" onclick={start}>{t('Start|the presentation')}</button>{/snippet}
  </Dialog>
{:else if now}
  <section data-focus {@attach takeFocus} class="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-4 outline-none" aria-label={t('Presentation')} data-testid="presenting">
    <div class="fc-panel pointer-events-auto flex w-full max-w-3xl items-center gap-3 p-4">
      <IconButton icon="left" label={t('Previous')} tip="top" disabled={at === 0} onclick={() => go(at - 1)} />
      <div class="min-w-0 flex-1 text-center" aria-live="polite">
        <p class="fc-muted" dir="auto">{now.title}</p>
        {#if top}<p class="mt-1 text-2xl font-semibold text-balance" dir="auto">{together([top.label, pct(top.share, 0)], 'unit')}</p>{/if}
      </div>
      <span class="fc-muted tabular-nums">{num(at + 1)}/{num(tour.length)}</span>
      <IconButton icon="right" label={t('Next')} tip="top" disabled={at === tour.length - 1} onclick={() => go(at + 1)} />
      <IconButton icon="close" label={t('End|the presentation')} tip="top" onclick={onclose} />
    </div>
  </section>
{/if}
