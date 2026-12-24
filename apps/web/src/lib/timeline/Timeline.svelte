<script lang="ts">
  import { takeFocus } from '../ui/focus';
  import { num, t, tn } from '../i18n/i18n.svelte';
  import { onMount, untrack } from 'svelte';
  import type { Timeline } from '@form-city/core';
  import { advance, stepLabel } from './replay';

  import IconButton from '../ui/IconButton.svelte';

  let { timeline, step, onstep, onclose }: { timeline: Timeline; step: number; onstep: (step: number) => void; onclose: () => void } = $props();

  const total = $derived(timeline.times.length);
  let playing = $state(false);
  let speed = $state(1);
  /** Responses in 48 equal parts of the time, each 0 to 1. */
  const shape = $derived.by(() => {
    const bins = Array.from({ length: 48 }, () => 0);
    const [t0, t1] = [timeline.times[0] ?? 0, timeline.times[total - 1] ?? 0];
    // The slider moves by response, so the shape shows how close in time the responses are.
    for (let i = 1; i < total; i++) bins[Math.min(47, Math.floor((i / total) * 48))]! += 1 / (1 + (48 * (timeline.times[i]! - timeline.times[i - 1]!)) / Math.max(1, t1 - t0));
    const most = Math.max(...bins, 1e-9);
    return bins.map((b) => b / most);
  });
  let reduceMotion = $state(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  onMount(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    reduceMotion = query.matches; // the page is prerendered, so the first value can differ
    const follow = (e: MediaQueryListEvent) => ((reduceMotion = e.matches), e.matches && (playing = false));
    query.addEventListener('change', follow);
    return () => query.removeEventListener('change', follow);
  });

  // The loop runs only while playing, so a paused timeline costs no frames.
  $effect(() => {
    if (!playing) return;
    let at = untrack(() => (step >= total ? 0 : step));
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      at = advance(at, total, ((now - last) / 1000) * untrack(() => speed));
      last = now;
      const next = Math.floor(at);
      if (next !== untrack(() => step)) onstep(next);
      if (at >= total) playing = false;
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  const label = $derived(t(stepLabel(timeline, step)));
</script>

<section data-focus {@attach takeFocus} class="fc-panel pointer-events-auto w-full max-w-lg py-1 ps-1 pe-1" aria-label={t('Replay of the responses')} data-testid="timeline">
  {#if total > 0}
    <div class="flex items-center gap-1">
      {#if !reduceMotion}
        <IconButton icon={playing ? 'pause' : 'play'} label={playing ? t('Pause') : t('Play')} tip="top" aria-pressed={playing} data-testid="timeline-play" onclick={() => (playing = !playing)} />
      {/if}
      <div class="relative min-w-0 flex-1">
        <!-- How many responses came in at each time: the shape behind the slider. -->
        <svg class="absolute inset-x-2 bottom-1/2 h-3 w-[calc(100%-1rem)] text-[var(--fc-control)] opacity-50" viewBox={`0 0 ${shape.length} 1`} preserveAspectRatio="none" aria-hidden="true">{#each shape as h, i (i)}<rect x={i} y={1 - h} width="0.8" height={h} fill="currentColor" />{/each}</svg>
        <input
          type="range"
          class="relative w-full"
          min="0"
          max={total}
          step="1"
          value={step}
          aria-label={t('Responses shown')}
          aria-valuetext={`${t('{n} of {all} responses', { n: step, all: total })}. ${label}`}
          data-testid="timeline-slider"
          oninput={(e) => {
            playing = false;
            onstep(Number(e.currentTarget.value));
          }}
        />
      </div>
      <p class="px-1 text-end tabular-nums" data-testid="timeline-label" title={t('Times are UTC. A time with no zone counts as UTC.')}>
        <span class="block"><span aria-hidden="true">{num(step)}/{num(total)}</span><span class="sr-only">{t('{n} of {all} responses', { n: step, all: total })}</span></span>
        <span class="fc-muted block text-xs whitespace-nowrap">{label}</span>
      </p>
      {#if !reduceMotion}<button type="button" class="fc-icon text-xs font-semibold tabular-nums" aria-label={t('Speed {n}x. Change', { n: speed })} data-tip={t('Speed')} onclick={() => (speed = speed === 1 ? 2 : speed === 2 ? 4 : 1)}>{speed}×</button>{/if}
      <IconButton icon="close" label={t('Close the replay')} tip="top" data-testid="timeline-close" onclick={onclose} />
    </div>
  {/if}
  {#if timeline.unparsed > 0}
    <p class="flex items-start gap-1 px-3 py-1 text-pretty" data-testid="timeline-unparsed">
      <span class="flex-1">{tn('{n} response has no readable time and is left out of the replay.', '{n} responses have no readable time and are left out of the replay.', timeline.unparsed)}
      {t('Readable times: 2026/03/01 10:00:00 AM GMT+2, 2026-03-01 10:00, 28.02.2026 10:00, and Excel date numbers.')}</span>
      {#if total === 0}<IconButton icon="close" label={t('Close the replay')} tip="top" onclick={onclose} />{/if}
    </p>
  {/if}
</section>
