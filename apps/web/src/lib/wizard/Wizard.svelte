<script lang="ts">
  import { msg, t, tn, together } from '../i18n/i18n.svelte';
  import { onMount } from 'svelte';
  import type { QuestionKind, RawTable, SourceKind } from '@form-city/core';
  import { SAMPLES } from '../sample';
  import { createPipeline } from './pipeline';
  import { legendLines } from '../i18n/labels';
  import { KINDS, KIND_NAMES, MAX_BYTES, TOO_LARGE, importReason, type AnalyzeOptions, type Project } from './wizard';
  import { telemetry } from '../telemetry';
  import { fromFile } from '../storage/saved';
  import type { SharedView } from '../storage/view';
  import Icon from '../ui/Icon.svelte';

  let { onclose, onbuilt, initialFile = null }: { onclose: () => void; onbuilt: (p: Project, view?: SharedView) => void; initialFile?: File | null } = $props();

  let dialog: HTMLDialogElement;
  let step = $state<1 | 2 | 3>(1);
  let mode = $state<'file' | 'paste'>('file');
  let pasted = $state('');
  let file = $state<File | null>(null);
  let error = $state('');
  // raw: the table is replaced as a whole and sent to the worker, so it must not be a reactive proxy.
  let table = $state.raw<RawTable | null>(null);
  let preview = $state.raw<Project | null>(null);
  let busy = $state(false);
  // XLSX: the bytes stay here, so the user can pick another sheet. The worker gets a copy each time.
  let xlsxBytes: ArrayBuffer | null = null;
  let sheets = $state<string[]>([]);
  let sheet = $state('');
  let name = $state('');
  let source = $state<SourceKind>('csv');
  let overrides = $state<Record<number, QuestionKind>>({});
  let sectionSize = $state(4);
  let seed = 1;
  let extra: Pick<AnalyzeOptions, 'scaleMode' | 'themes'> = {}; // what a city file adds to the table
  let view: SharedView | undefined; // what the sender of a city file had on the screen
  const steps = $derived([t('Source|of the data'), t('Review columns'), t('Build|the city')]);

  /** The title of a grid question, for its rows. Other sections have a number and no title of their own. */
  const gridOf = (id: string) => preview?.dataset.sections.find((s) => s.questionIds.includes(id) && !/^Section \d+$/.test(s.title))?.title;

  const pipeline = createPipeline();
  let seq = 0;
  onMount(() => {
    dialog.showModal();
    // A file dropped on the page: read it now. A bad file shows the same error as a chosen file.
    if (initialFile) {
      file = initialFile;
      next();
    }
    return () => pipeline.terminate();
  });

  // Only a fixed reason code is sent, never the file name or any cell.
  $effect(() => {
    if (error) telemetry.track('import_failed', { reason: importReason(error) });
  });

  // Re-analyze after every fix in the worker. Nothing is parsed again. Only the newest answer is used.
  $effect(() => {
    if (!table) return;
    const id = ++seq;
    busy = true;
    pipeline
      .analyze(table, { name, source, overrides: $state.snapshot(overrides), sectionSize, seed, ...extra })
      .then((p) => id === seq && (preview = p))
      .catch(() => id === seq && (error = msg('Could not analyze this file.')))
      .finally(() => id === seq && (busy = false));
  });

  const isCity = (f: File | null) => /\.(formcity|json)$/i.test(f?.name ?? '');

  async function next() {
    error = '';
    sheets = [];
    xlsxBytes = null;
    extra = {};
    view = undefined;
    if (mode === 'file' && file && /\.xlsx$/i.test(file.name)) return nextXlsx(file);
    // Paste never reads the file: a stale picked file must not block this mode.
    if (mode !== 'paste' && file && file.size > MAX_BYTES) {
      error = TOO_LARGE;
      return;
    }
    const text = mode === 'paste' ? pasted : ((await file?.text()) ?? '');
    if (text.length > MAX_BYTES) {
      error = TOO_LARGE;
      return;
    }
    if (!text.trim()) {
      error = mode === 'paste' ? msg('Paste your cells first.') : file ? msg('This file is empty.') : msg('Choose a file first.');
      return;
    }
    busy = true;
    if (mode === 'file' && isCity(file)) {
      const opened = fromFile(text);
      if (!opened.ok) {
        error = opened.error;
        busy = false;
        return;
      }
      // A city that someone made is ready. Results alone have no columns to check, so they open at once.
      if (opened.saved.results) {
        const ready = await pipeline.analyze(opened.saved.table, { ...opened.saved }).catch(() => null);
        busy = false;
        if (ready) onbuilt(ready, opened.saved.view);
        else error = msg('Could not analyze this file.');
        return;
      }
      ({ name, source, sectionSize, seed } = opened.saved);
      extra = { ...(opened.saved.scaleMode ? { scaleMode: opened.saved.scaleMode } : {}), ...(opened.saved.themes ? { themes: opened.saved.themes } : {}) };
      view = opened.saved.view;
      overrides = opened.saved.overrides;
      table = opened.saved.table;
      preview = null;
      step = 2;
      return;
    }
    const result = await pipeline.load(text).catch(() => ({ ok: false as const, error: msg('Could not read this file.') }));
    busy = false;
    if (!result.ok) {
      error = result.error;
      return;
    }
    table = result.table;
    name = mode === 'paste' ? t('Pasted data') : (file?.name ?? t('Imported data'));
    seed = 1;
    source = mode === 'paste' ? 'paste' : 'csv';
    overrides = {};
    preview = null;
    step = 2;
  }

  async function nextXlsx(f: File) {
    if (f.size > MAX_BYTES) {
      error = TOO_LARGE;
      return;
    }
    busy = true;
    xlsxBytes = await f.arrayBuffer().catch(() => null);
    const ok = xlsxBytes ? await readSheet() : false;
    busy = false;
    if (!ok) {
      error ||= msg('Could not read this file.');
      return;
    }
    name = f.name;
    source = 'xlsx';
    seed = 1;
    overrides = {};
    preview = null;
    step = 2;
  }

  /** Read one sheet in the worker. Returns false and sets the error when it fails. */
  async function readSheet(chosen?: string) {
    if (!xlsxBytes) return false;
    const result = await pipeline.loadXlsx(xlsxBytes.slice(0), chosen).catch(() => ({ ok: false as const, error: msg('Could not read this file.') }));
    if (!result.ok) {
      error = result.error;
      return false;
    }
    table = result.table;
    sheets = result.sheets;
    sheet = result.sheet;
    return true;
  }

  async function pickSheet(chosen: string) {
    error = '';
    const before = sheet;
    busy = true;
    const ok = await readSheet(chosen);
    busy = false;
    if (ok) {
      overrides = {};
      preview = null;
    } else sheet = before;
  }

  const trySample = (load: () => Promise<Project>) => void load().then((p) => onbuilt(p), () => (error = msg('Could not read this file.')));
  const sample = (columnIndex: number, n = 3) =>
    table ? table.rows.map((r) => r[columnIndex] ?? '').filter(Boolean).slice(0, n) : [];
</script>

<dialog bind:this={dialog} {onclose} aria-labelledby="wizard-title" class="fc-dialog w-[min(42rem,calc(100vw-2rem))]" data-testid="wizard">
  <div class="flex max-h-[85dvh] flex-col text-sm">
    <header class="fc-dialog-head">
      <h2 id="wizard-title" class="text-lg font-semibold">{t('Build your city')}</h2>
      <ol class="fc-muted mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {#each steps as label, i (label)}
          <li aria-current={step === i + 1 ? 'step' : undefined} class={step === i + 1 ? 'border-b-2 border-[var(--fc-accent)] font-semibold text-[var(--fc-text)]' : 'border-b-2 border-transparent'}>{i + 1}. {label}</li>
        {/each}
      </ol>
    </header>

    <div class="overflow-y-auto p-4">
      {#if step === 1}
        <fieldset class="flex flex-wrap gap-x-6">
          <legend class="sr-only">{t('Where is your data?')}</legend>
          <label class="fc-choice"><input type="radio" bind:group={mode} value="file" /> {t('A file')}</label>
          <label class="fc-choice"><input type="radio" bind:group={mode} value="paste" /> {t('Paste cells')}</label>
        </fieldset>
        {#if mode === 'file'}
          <label class="mt-3 block">
            <span class="fc-muted block">{t('CSV from Google Forms or Sheets, an Excel workbook, or a .formcity file that someone sent you (up to 10 MB)')}</span>
            <input type="file" accept=".csv,.tsv,.txt,.xlsx,.formcity,.json,text/csv,text/plain,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="fc-field mt-2 block w-full" data-testid="file" onchange={(e) => (file = e.currentTarget.files?.[0] ?? null)} />
          </label>
        {:else}
          <label class="mt-3 block">
            <span class="fc-muted block">{t('Copy a table from a spreadsheet, including the header row')}</span>
            <textarea bind:value={pasted} rows="8" class="fc-field mt-2 block w-full font-mono" data-testid="paste"></textarea>
          </label>
        {/if}
        <p class="fc-muted mt-3">{t('Your file stays on this device. Nothing is uploaded.')}</p>
        <div class="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--fc-border)] pt-3" role="group" aria-labelledby="samples">
          <span id="samples">{t('No data yet? Try a sample:')}</span>
          {#each SAMPLES as s (s.id)}<button type="button" class="fc-btn fc-btn-secondary fc-btn-sm" data-testid={`sample-${s.id}`} onclick={() => trySample(s.load)}>{t(s.name)}</button>{/each}
        </div>
      {:else if step === 2 && table && !preview}
        <div role="status"><p class="fc-muted">{tn('Analyzing {n} response…', 'Analyzing {n} responses…', table.rows.length)}</p><div class="mt-3 space-y-2" aria-hidden="true">{#each [0, 1, 2, 3] as n (n)}<div class="h-5 rounded bg-[var(--fc-sunken)] motion-safe:animate-pulse" style:width="{92 - n * 14}%"></div>{/each}</div></div>
      {:else if step === 2 && table && preview}
        <p class="fc-muted">{tn('{n} response', '{n} responses', table.rows.length)}. {t('Check the type of each question. Change it if the guess is wrong.')}</p>
        {#if sheets.length > 1}
          <label class="mt-3 flex flex-wrap items-center gap-2">{t('Sheet|of a workbook')}
            <select class="fc-field" data-testid="sheet" value={sheet} disabled={busy} onchange={(e) => pickSheet(e.currentTarget.value)}>
              {#each sheets as s (s)}<option value={s}>{s}</option>{/each}
            </select>
          </label>
        {/if}
        <label class="mt-3 flex flex-wrap items-center gap-2">{t('Questions per district')}
          <input type="number" min="1" max="20" bind:value={sectionSize} class="fc-field w-20 tabular-nums" />
        </label>
        {#if preview.dataset.questions.length === 0}
          <p class="fc-alert fc-alert-warn mt-3" role="alert"><Icon name="warn" /><span>{t('No question has any answers. Check the file.')}</span></p>
        {/if}
        <table class="fc-table mt-3 w-full" data-testid="columns">
          <thead><tr><th scope="col">{t('Question')}</th><th scope="col">{t('Type|kind of question')}</th><th scope="col" class="max-sm:hidden">{t('First answers')}</th></tr></thead>
          <tbody>
            {#each preview.dataset.questions as q (q.id)}
              <tr>
                <td>{#if gridOf(q.id)}<span class="fc-muted block" dir="auto">{gridOf(q.id)}</span>{/if}<span dir="auto">{q.title}</span><span class="fc-muted mt-1 block sm:hidden" dir="auto">{sample(q.columnIndex).join(' · ')}</span></td>
                <td>
                  <select aria-label={t('Type of {name}', { name: q.title })} class="fc-field" value={q.kind} onchange={(e) => (overrides = { ...overrides, [q.columnIndex]: e.currentTarget.value as QuestionKind })}>
                    {#each KINDS as k (k)}<option value={k}>{k === q.kind && q.kindSource === 'detected' ? t('{name} (guess)', { name: t(KIND_NAMES[k]) }) : t(KIND_NAMES[k])}</option>{/each}
                  </select>
                </td>
                <td class="fc-muted max-sm:hidden" dir="auto">{sample(q.columnIndex).join(' · ')}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else if preview}
        <p data-testid="plan">{t('Your city will have:')} <strong>{together([tn('{n} building', '{n} buildings', preview.city.buildings.length), tn('{n} district', '{n} districts', preview.city.districts.length), tn('{n} response', '{n} responses', preview.dataset.responseCount)])}</strong>.</p>
        <p class="fc-muted mt-2">{legendLines(preview.city.legend).join('. ')}</p>
      {/if}

      {#if error}<p class="fc-alert fc-alert-danger mt-3" role="alert" data-testid="wizard-error"><Icon name="alert" /><span>{t(error)}</span></p>{/if}
    </div>

    <footer class="fc-dialog-foot justify-between!">
      <div class="flex gap-2">
        {#if step > 1}<button type="button" class="fc-btn fc-btn-quiet" onclick={() => (step = (step - 1) as 1 | 2)}>{t('Back')}</button>{/if}
      </div>
      <div class="flex gap-2">
        <button type="button" class="fc-btn fc-btn-quiet" onclick={() => dialog.close()}>{t('Cancel')}</button>
        {#if step === 1}
          <button type="button" class="fc-btn fc-btn-primary min-w-24" data-testid="next" disabled={busy} aria-busy={busy} onclick={next}>{busy ? t('Reading…') : t('Next')}</button>
        {:else if step === 2}
          <button type="button" class="fc-btn fc-btn-primary min-w-24" data-testid="next" disabled={!preview || preview.dataset.questions.length === 0} onclick={() => (step = 3)}>{t('Next')}</button>
        {:else if preview}
          {@const ready = preview}
          <button type="button" class="fc-btn fc-btn-primary" data-testid="build" onclick={() => onbuilt(ready, view)}>{t('Build my city')}</button>
        {/if}
      </div>
    </footer>
  </div>
</dialog>
