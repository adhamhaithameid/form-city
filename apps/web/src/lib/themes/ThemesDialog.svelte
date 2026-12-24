<script lang="ts">
  import { msg, t, tn } from '../i18n/i18n.svelte';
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
    key: msg('Anthropic did not accept this key. Check it and try again.'),
    credit: msg('Your Anthropic account has no credit left. Add credit there, then try again.'),
    limit: msg('Too many requests at this moment. Wait a minute, then try again.'),
    network: msg('Could not reach Anthropic. Check your connection.'),
    refused: msg('Claude did not want to group these answers. The common words stay.'),
    invalid: msg('The reply could not be used. Try again.'),
    stopped: msg('Stopped. Nothing changed.'),
    service: msg('Anthropic could not answer now. Try again later.')
  };
  const cost = $derived(plan.dollars < 0.01 ? t('Less than {price}, paid from your own Anthropic account.', { price: '$0.01' }) : t('About {price}, paid from your own Anthropic account.', { price: `$${plan.dollars.toFixed(2)}` }));
  const countOf = (id: string) => set?.rows.filter((r) => r.includes(id)).length ?? 0;
  const list = $derived(set ? [...set.themes].sort((a, b) => countOf(b.id) - countOf(a.id)) : []);

  async function run() {
    error = '';
    if (!looksLikeKey(key)) return void (error = msg('This is not a Claude API key. It starts with sk-ant-.'));
    if (!agreed) return void (error = msg('Tick the box first. Without it, nothing is sent.'));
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
    error = next === set ? msg('Some, but not all, answers of the theme must have this word.') : '';
    if (next !== set) word = '';
    await save(next);
  }
</script>

<Dialog title={step === 'edit' ? t('Themes|of answers') : `${t('Group into themes')} (${t('Beta|a new function that is not finished')})`} testid="themes-dialog" {onclose}>
  <p class="font-medium break-words" dir="auto">{question.title}</p>
  {#if error}<p class="fc-alert fc-alert-danger mt-3" role="alert" data-testid="themes-error"><Icon name="alert" /><span>{t(error)}</span></p>{/if}

  {#if step === 'ask'}
    <p class="mt-2">{t('Claude reads the answers and makes 3 to 8 themes. Each theme becomes a tower.')}</p>
    <dl class="fc-facts mt-3">
      <div><dt>{t('What is sent')}</dt><dd>{tn('This question and {n} answer.', 'This question and {n} different answers.', plan.texts.length)} {t('Emails, phone numbers, links, and @names are taken out first.')}</dd></div>
      <div><dt>{t('Where it goes')}</dt><dd>{t('{company}, at {host}. Form City has no copy.', { company: ANTHROPIC.company, host: ANTHROPIC.host })}</dd></div>
      <div><dt>{t('What stays here')}</dt><dd>{t('Every other question, the times, and your file.')}</dd></div>
      <div><dt>{t('Price')}</dt><dd>{cost}</dd></div>
    </dl>
    <details class="mt-2">
      <summary class="fc-link w-fit cursor-pointer py-1">{t('See the text that is sent')}</summary>
      <ul class="fc-muted mt-1 max-h-40 list-disc overflow-y-auto ps-5" data-testid="themes-sent">
        {#each plan.texts.slice(0, 100) as text, i (i)}<li dir="auto">{text}</li>{/each}
        {#if plan.texts.length > 100}<li>{tn('And {n} more.', 'And {n} more.', plan.texts.length - 100)}</li>{/if}
      </ul>
    </details>
    <label class="mt-3 block">
      <span class="block">{t('Your Claude API key')}</span>
      <input class="fc-field mt-1 w-full" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" bind:value={key} data-testid="themes-key" />
    </label>
    <label class="fc-choice"><input type="checkbox" bind:checked={keep} onchange={() => keep || writeKey(key.trim(), false)} data-testid="themes-keep" /><span>{t('Keep the key in this browser')}</span></label>
    <label class="fc-choice"><input type="checkbox" bind:checked={agreed} data-testid="themes-agree" /><span>{t('I may share these answers with {company}', { company: ANTHROPIC.company })}</span></label>
  {:else if step === 'busy'}
    <p class="mt-3" role="status">{tn('Reading {n} answer…', 'Reading {n} answers…', plan.texts.length)}</p>
    <progress class="mt-2 w-full" max="1" value={done || undefined} aria-label={t('Progress')}></progress>
  {:else if set}
    <ul class="mt-3 space-y-2" data-testid="themes-list">
      {#each list as th (th.id)}
        <li class="flex items-center gap-1">
          <input class="fc-field min-w-0 flex-1" value={th.label} maxlength="80" dir="auto" aria-label={t('Name of the theme {name}', { name: th.label })} onchange={(e) => save(renameTheme(set!, th.id, e.currentTarget.value))} />
          <span class="w-10 shrink-0 text-end tabular-nums" aria-label={tn('{n} answer', '{n} answers', countOf(th.id))}>{countOf(th.id)}</span>
          {#if list.length > 1}
            <select class="fc-field w-24 shrink-0" aria-label={t('Merge {name} into another theme', { name: th.label })} value="" onchange={(e) => save(mergeThemes(set!, th.id, e.currentTarget.value))}>
              <option value="">{t('Merge…')}</option>
              {#each list.filter((o) => o.id !== th.id) as o (o.id)}<option value={o.id}>{o.label}</option>{/each}
            </select>
          {/if}
        </li>
      {/each}
    </ul>
    <form class="mt-3 flex items-end gap-1" onsubmit={split}>
      <label class="min-w-0 flex-1"><span class="fc-muted block">{t('Take answers out of')}</span><select class="fc-field mt-1 w-full" bind:value={part} required>{#each list as th (th.id)}<option value={th.id}>{th.label}</option>{/each}</select></label>
      <label class="min-w-0 flex-1"><span class="fc-muted block">{t('that have the word')}</span><input class="fc-field mt-1 w-full" bind:value={word} required maxlength="60" dir="auto" data-testid="themes-word" /></label>
      <button type="submit" class="fc-btn fc-btn-secondary fc-btn-sm">{t('Split|a theme in two')}</button>
    </form>
    <p class="fc-muted mt-3">{t('Made by {model} on {date}.', { model: set.model, date: set.date })} {t('Your changes stay when you run it again.')}</p>
  {/if}

  {#snippet foot()}
    {#if step === 'ask'}
      <button type="button" class="fc-btn fc-btn-primary fc-btn-sm" disabled={plan.texts.length === 0} data-testid="themes-run" onclick={run}>{t('Send and group')}</button>
    {:else if step === 'busy'}
      <button type="button" class="fc-btn fc-btn-secondary fc-btn-sm" onclick={() => stop?.abort()}>{t('Stop|the work')}</button>
    {:else}
      <IconButton icon="trash" label={t('Remove the themes, and show common words')} tip="top" data-testid="themes-remove" onclick={async () => { await save(null); step = 'ask'; }} />
      <button type="button" class="fc-btn fc-btn-secondary fc-btn-sm ms-auto" onclick={() => { agreed = false; step = 'ask'; }}>{t('Run again')}</button>
      <button type="button" class="fc-btn fc-btn-primary fc-btn-sm" onclick={onclose}>{t('Done')}</button>
    {/if}
  {/snippet}
</Dialog>
