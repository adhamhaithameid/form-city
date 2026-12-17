<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { Timeline } from '@form-city/core';
  import { advance, stepLabel } from './replay';

  let { timeline, step, onstep }: { timeline: Timeline; step: number; onstep: (step: number) => void } = $props();

  const total = $derived(timeline.times.length);
  let playing = $state(false);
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
      at = advance(at, total, (now - last) / 1000);
      last = now;
      const next = Math.floor(at);
      if (next !== untrack(() => step)) onstep(next);
      if (at >= total) playing = false;
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  const label = $derived(stepLabel(timeline, step));
</script>

<section class="fc-panel pointer-events-auto flex w-full max-w-xl flex-col gap-1" aria-label="Timeline replay" data-testid="timeline">
  {#if total > 0}
    <div class="flex items-center gap-3">
      {#if !reduceMotion}
        <button
          type="button"
          class="fc-btn fc-btn-primary min-w-20"
          aria-pressed={playing}
          data-testid="timeline-play"
          onclick={() => (playing = !playing)}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
      {/if}
      <input
        type="range"
        class="min-w-0 flex-1"
        min="0"
        max={total}
        step="1"
        value={step}
        aria-label="Responses shown"
        aria-valuetext={`${step} of ${total} responses. ${label}`}
        data-testid="timeline-slider"
        oninput={(e) => {
          playing = false;
          onstep(Number(e.currentTarget.value));
        }}
      />
    </div>
    <p class="flex flex-wrap justify-between gap-x-3 tabular-nums" data-testid="timeline-label">
      <span>{step} of {total} responses</span>
      <span>{label}</span>
    </p>
    <p class="fc-muted">Times are UTC. A time with no zone counts as UTC.</p>
  {/if}
  {#if timeline.unparsed > 0}
    <p class="text-pretty" data-testid="timeline-unparsed">
      {timeline.unparsed} {timeline.unparsed === 1 ? 'response has' : 'responses have'} no readable time and {timeline.unparsed === 1 ? 'is' : 'are'} left out of the replay.
      Readable times: Google Forms (2026/03/01 10:00:00 AM GMT+2), ISO 8601 (2026-03-01 10:00), and Excel date numbers.
    </p>
  {/if}
</section>
