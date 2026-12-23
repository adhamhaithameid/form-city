<script lang="ts">
  import { planRun, AiError, themeAnswers, type AiReason } from '@form-city/ai';
  import { ANTHROPIC } from '@form-city/ai/price';
  import { applyEdits, mergeThemes, renameTheme, splitTheme, type SavedThemes } from '@form-city/core';
  import { onMount } from 'svelte';
  import type { Project } from '../wizard/wizard';
  import Dialog from '../ui/Dialog.svelte';
  import Icon from '../ui/Icon.svelte';
  import IconButton from '../ui/IconButton.svelte';
  import { looksLikeKey, readKey, writeKey } from './key';

  /** Groups the written answers of one question. Nothing leaves the device before the owner agrees here. */
  let { project, questionId, onchange, onclose }: { project: Project; questionId: string; onchange: (column: number, set: SavedThemes | null) => Promise<void>; onclose: () => void } = $props();

  // svelte-ignore state_referenced_locally
  const question = project.dataset.questions.find((q) => q.id === questionId)!;
  const column = question.columnIndex;
  const answers = $derived(project.table.rows.map((r) => r[column] ?? ''));
  const plan = $derived(planRun(answers, ANTHROPIC.price));
  // svelte-ignore state_referenced_locally
  let set = $state.raw<SavedThemes | null>(project.themes?.[column] ?? null);
  // svelte-ignore state_referenced_locally
  let step = $state<'ask' | 'busy' | 'edit'>(set ? 'edit' : 'ask');
  let key = $state('');
  let keep = $state(false);
  let agreed = $state(false);
  let done = $state(0);
  let error = $state('');
  let word = $state('');
  let part = $state('');
  let stop: AbortController | null = null;
  onMount(() => {
    ({ key, kept: keep } = readKey());
    return () => stop?.abort(); // a closed dialog sends nothing more
  });

  const WHY: Record<AiReason, string> = {
    key: `${ANTHROPIC.company} did not accept this key. Check it and try again.`,
    credit: 'Your Anthropic account has no credit left. Add credit there, then try again.',
    limit: 'Too many requests at this moment. Wait a minute, then try again.',
    network: 'Could not reach Anthropic. Check your connection.',
    refused: 'Claude did not want to group these answers. The common words stay.',
    invalid: 'The reply could not be used. Try again.',
    stopped: 'Stopped. Nothing changed.',
    service: 'Anthropic could not answer now. Try again later.'
  };
  const cost = $derived(plan.dollars < 0.01 ? 'less than $0.01' : `about $${plan.dollars.toFixed(2)}`);
  const countOf = (id: string) => set?.rows.filter((r) => r.includes(id)).length ?? 0;
  const list = $derived(set ? [...set.themes].sort((a, b) => countOf(b.id) - countOf(a.id)) : []);

  async function run() {
    error = '';
    if (!looksLikeKey(key)) return void (error = 'This is not a Claude API key. It starts with sk-ant-.');
    if (!agreed) return void (error = 'Tick the box first. Without it, nothing is sent.');
    writeKey(key.trim(), keep);
    step = 'busy';
    done = 0;
    stop = new AbortController();
    try {
      const { anthropic } = await import('@form-city/ai/anthropic');
      const fresh = await themeAnswers(anthropic(key.trim()), question.title, answers, { signal: stop.signal, onprogress: (d) => (done = d) });
      await save(set ? applyEdits(fresh, set.edits) : fresh);
      step = 'edit';
    } catch (e) {
      error = WHY[e instanceof AiError ? e.reason : 'service'];
      step = set ? 'edit' : 'ask';
    }
  }
  async function save(next: SavedThemes | null) {
    if (next === set) return;
    set = next;
    await onchange(column, next);
  }
  async function split(e: SubmitEvent) {
    e.preventDefault();
    if (!set || !part) return;
    const next = splitTheme(set, project.table, column, part, word, word);
    error = next === set ? 'Some, but not all, answers of the theme must have this word.' : '';
    if (next !== set) word = '';
    await save(next);
  }
</script>

<Dialog title={step === 'edit' ? 'Themes' : 'Group into themes'} testid="themes-dialog" {onclose}>
  <p class="font-medium break-words" dir="auto">{question.title}</p>
  {#if error}<p class="fc-alert fc-alert-danger mt-3" role="alert" data-testid="themes-error"><Icon name="alert" /><span>{error}</span></p>{/if}

  {#if step === 'ask'}
    <p class="mt-2">Claude reads the answers and makes 3 to 8 themes. Each theme becomes a tower.</p>
    <dl class="fc-facts mt-3">
      <div><dt>What is sent</dt><dd>This question and {plan.texts.length} different answers. Emails, phone numbers, links, and @names are taken out first.</dd></div>
      <div><dt>Where it goes</dt><dd>{ANTHROPIC.company}, at {ANTHROPIC.host}. Form City has no copy.</dd></div>
      <div><dt>What stays here</dt><dd>Every other question, the times, and your file.</dd></div>
      <div><dt>Price</dt><dd>{cost[0]!.toUpperCase() + cost.slice(1)}, paid from your own Anthropic account.</dd></div>
    </dl>
    <details class="mt-2">
      <summary class="fc-link w-fit cursor-pointer py-1">See the text that is sent</summary>
      <ul class="fc-muted mt-1 max-h-40 list-disc overflow-y-auto ps-5" data-testid="themes-sent">
        {#each plan.texts.slice(0, 100) as t, i (i)}<li dir="auto">{t}</li>{/each}
        {#if plan.texts.length > 100}<li>and {plan.texts.length - 100} more</li>{/if}
      </ul>
    </details>
    <label class="mt-3 block">
      <span class="block">Your Claude API key</span>
      <input class="fc-field mt-1 w-full" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" bind:value={key} data-testid="themes-key" />
    </label>
    <label class="fc-choice"><input type="checkbox" bind:checked={keep} data-testid="themes-keep" /><span>Keep the key in this browser</span></label>
    <label class="fc-choice"><input type="checkbox" bind:checked={agreed} data-testid="themes-agree" /><span>I may share these answers with {ANTHROPIC.company}</span></label>
  {:else if step === 'busy'}
    <p class="mt-3" role="status">Reading {plan.texts.length} answers…</p>
    <progress class="mt-2 w-full" max="1" value={done || undefined} aria-label="Progress"></progress>
  {:else if set}
    <ul class="mt-3 space-y-2" data-testid="themes-list">
      {#each list as t (t.id)}
        <li class="flex items-center gap-1">
          <input class="fc-field min-w-0 flex-1" value={t.label} maxlength="80" dir="auto" aria-label={`Name of the theme ${t.label}`} onchange={(e) => save(renameTheme(set!, t.id, e.currentTarget.value))} />
          <span class="w-10 shrink-0 text-end tabular-nums" aria-label={`${countOf(t.id)} answers`}>{countOf(t.id)}</span>
          {#if list.length > 1}
            <select class="fc-field w-24 shrink-0" aria-label={`Merge ${t.label} into another theme`} value="" onchange={(e) => save(mergeThemes(set!, t.id, e.currentTarget.value))}>
              <option value="">Merge…</option>
              {#each list.filter((o) => o.id !== t.id) as o (o.id)}<option value={o.id}>{o.label}</option>{/each}
            </select>
          {/if}
        </li>
      {/each}
    </ul>
    <form class="mt-3 flex items-end gap-1" onsubmit={split}>
      <label class="min-w-0 flex-1"><span class="fc-muted block">Take answers out of</span><select class="fc-field mt-1 w-full" bind:value={part} required>{#each list as t (t.id)}<option value={t.id}>{t.label}</option>{/each}</select></label>
      <label class="min-w-0 flex-1"><span class="fc-muted block">that have the word</span><input class="fc-field mt-1 w-full" bind:value={word} required maxlength="60" dir="auto" data-testid="themes-word" /></label>
      <button type="submit" class="fc-btn fc-btn-secondary fc-btn-sm">Split</button>
    </form>
    <p class="fc-muted mt-3">Made by {set.model} on {set.date}. Your changes stay when you run it again.</p>
  {/if}

  {#snippet foot()}
    {#if step === 'ask'}
      <button type="button" class="fc-btn fc-btn-primary fc-btn-sm" disabled={plan.texts.length === 0} data-testid="themes-run" onclick={run}>Send and group</button>
    {:else if step === 'busy'}
      <button type="button" class="fc-btn fc-btn-secondary fc-btn-sm" onclick={() => stop?.abort()}>Stop</button>
    {:else}
      <IconButton icon="trash" label="Remove the themes, and show common words" tip="top" data-testid="themes-remove" onclick={async () => { await save(null); step = 'ask'; }} />
      <button type="button" class="fc-btn fc-btn-secondary fc-btn-sm ms-auto" onclick={() => { agreed = false; step = 'ask'; }}>Run again</button>
      <button type="button" class="fc-btn fc-btn-primary fc-btn-sm" onclick={onclose}>Done</button>
    {/if}
  {/snippet}
</Dialog>
