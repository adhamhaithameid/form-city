<script lang="ts">
  import { onMount } from 'svelte';
  import type { SnapshotTheme } from '@form-city/core';
  import type { Project } from '../wizard/wizard';
  import { telemetry } from '../telemetry';
  import { ApiError, createApi } from './api';
  import { API_URL } from './config';
  import { prepare, recoveryLink, shareLink, updateCheck } from './publish';
  import { clearCurrentShare, deleteShareKey, saveShareKey } from '../storage/idb';
  import type { ShareKey } from '../storage/share';

  let { project, theme, share, onshare, onclose }: { project: Project; theme: SnapshotTheme; share: ShareKey | null; onshare: (k: ShareKey | null) => void; onclose: () => void } = $props();

  const api = createApi(API_URL);
  let dialog: HTMLDialogElement;
  let keep = $state<number[]>([]); // personal columns the owner chose to publish anyway
  let busy = $state(false);
  let error = $state('');
  let confirming = $state(false);
  let notice = $state(''); // "Updated to version 3", "Taken down"
  let copied = $state('');
  let keyWarning = $state(''); // stays until the dialog closes: it is the only copy of the edit key

  const prepared = $derived(prepare(project, theme, new Set(keep)));
  const report = $derived(prepared.report);
  const origin = location.origin;

  onMount(() => dialog.showModal());

  function toggle(index: number, on: boolean) {
    keep = on ? [...keep, index] : keep.filter((i) => i !== index);
  }

  async function act(work: () => Promise<void>) {
    busy = true;
    error = '';
    notice = '';
    try {
      await work();
    } catch (e) {
      error = e instanceof ApiError ? e.message : 'Something went wrong. Try again in a moment.';
    } finally {
      busy = false;
    }
  }

  const publish = () =>
    act(async () => {
      const made = await api.create(prepared.snapshot);
      const key: ShareKey = { shareId: made.shareId, editToken: made.editToken, version: made.version, responseCount: prepared.snapshot.dataset.responseCount };
      telemetry.track('share_published');
      onshare(key); // show the link first; a storage failure must not hide the only copy of the key
      await saveShareKey(key).catch(() => (keyWarning = 'The link was made, but this device could not keep the edit key. Copy the recovery link now.'));
    });

  const update = () =>
    act(async () => {
      if (!share) return;
      // A key from a recovery link has no count: read it from the published city.
      const published = share.responseCount ?? (await api.get(share.shareId)).dataset.responseCount;
      const next = prepared.snapshot.dataset.responseCount;
      const check = updateCheck(published, next);
      if (!check.ok) {
        error = check.message;
        return;
      }
      const { version } = await api.update(share.shareId, share.editToken, prepared.snapshot);
      const key: ShareKey = { ...share, version, responseCount: next };
      // Save first: the dialog must not show a version that this device does not hold.
      try {
        await saveShareKey(key);
      } catch {
        keyWarning = 'The city was updated, but this device could not save the new version. Copy the recovery link now.';
        return;
      }
      onshare(key);
      notice = `Updated. The link now shows version ${version}.`;
    });

  const takeDown = () =>
    act(async () => {
      if (!share) return;
      await api.remove(share.shareId, share.editToken);
      await deleteShareKey(share.shareId).catch(() => clearCurrentShare().catch(() => undefined));
      onshare(null);
      confirming = false;
      notice = 'The city was taken down. The old link now shows "not found".';
    });

  async function copy(which: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      copied = which;
    } catch {
      copied = '';
      error = 'Could not copy. Select the link and copy it by hand.';
    }
  }
</script>

<dialog bind:this={dialog} {onclose} aria-labelledby="publish-title" class="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl p-0 shadow-2xl backdrop:bg-slate-900/50" data-testid="publish-dialog">
  <div class="flex max-h-[85vh] flex-col text-sm text-slate-800 dark:text-slate-100">
    <header class="border-b border-slate-200 dark:border-slate-700 p-4">
      <h2 id="publish-title" class="text-base font-semibold">{share ? 'Published city' : 'Publish this city'}</h2>
    </header>

    <div class="flex-1 space-y-4 overflow-y-auto p-4">
      <section aria-label="Privacy check" data-testid="privacy-report" class="space-y-2">
        <h3 class="font-semibold">Privacy check</h3>
        <p>Only counts leave this device. Raw responses are never sent.</p>
        {#if prepared.detected.length}
          <p>These columns look personal:</p>
          <ul class="space-y-1">
            {#each prepared.detected as c (c.index)}
              <li>
                <label class="flex items-start gap-2">
                  <input type="checkbox" class="mt-0.5" data-testid="keep-column" checked={!keep.includes(c.index)} onchange={(e) => toggle(c.index, !e.currentTarget.checked)} />
                  <span><span dir="auto" class="font-medium">{c.header}</span>: {c.reason} Leave this column out.</span>
                </label>
              </li>
            {/each}
          </ul>
        {:else}
          <p>No columns look like email addresses, phone numbers, or names.</p>
        {/if}
        <h3 class="pt-2 font-semibold">What people with the link will see</h3>
        <p>They see the same city as every other viewer. It differs from your view in these ways:</p>
        <ul class="list-disc space-y-1 pl-5">
          <li data-testid="report-left-out">
            {#if report.removedColumns.length}{report.removedColumns.length} {report.removedColumns.length === 1 ? 'question is' : 'questions are'} left out: {#each report.removedColumns as c, i (c.index)}{i ? ', ' : ''}<span dir="auto">{c.title}</span>{/each}.{:else}No question is left out.{/if}
          </li>
          <li data-testid="report-hidden">
            {#if report.hiddenOptions}{report.hiddenOptions} answer {report.hiddenOptions === 1 ? 'option was' : 'options were'} chosen by fewer than 3 people and show as "Fewer than 3", in: {#each report.hiddenInQuestions as t, i (i)}{i ? ', ' : ''}<span dir="auto">{t}</span>{/each}.{:else}No answer option was chosen by fewer than 3 people.{/if}
          </li>
          <li data-testid="report-text">
            {#if report.countOnlyQuestions.length}{report.countOnlyQuestions.length === 1 ? 'This text or date question shows' : 'These text or date questions show'} only how many people answered: {#each report.countOnlyQuestions as t, i (i)}{i ? ', ' : ''}<span dir="auto">{t}</span>{/each}. The written answers stay on this device.{:else}This city has no text or date questions.{/if}
          </li>
        </ul>
      </section>

      <p class="rounded bg-amber-50 dark:bg-amber-950 p-2 text-amber-900 dark:text-amber-100" data-testid="unlisted-note">Unlisted is not private: anyone with the link can see it.</p>

      {#if share}
        <section aria-label="Your links" class="space-y-3" data-testid="share-links">
          <div>
            <label for="share-link" class="font-semibold">Link to share</label>
            <div class="mt-1 flex gap-2">
              <input id="share-link" readonly class="min-w-0 flex-1 rounded border border-slate-300 dark:border-slate-600 bg-transparent px-2 py-1.5" value={shareLink(origin, share.shareId)} data-testid="share-link" />
              <button type="button" class="rounded bg-sky-800 px-3 py-1.5 text-white" data-testid="copy-link" onclick={() => copy('link', shareLink(origin, share.shareId))}>{copied === 'link' ? 'Copied' : 'Copy'}</button>
            </div>
          </div>
          <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- absolute link for a new tab -->
          <p><a href={shareLink(origin, share.shareId)} target="_blank" rel="noopener" class="font-medium text-sky-800 dark:text-sky-300 underline" data-testid="open-shared">Open the shared view</a> (opens in a new tab). Check it before you send the link.</p>
          <div>
            <label for="recovery-link" class="font-semibold">Recovery link (keep it private)</label>
            <p class="text-xs text-slate-600 dark:text-slate-300">Open it on another device to keep editing. Anyone with it can change or remove this city. It is saved on this device.</p>
            <div class="mt-1 flex gap-2">
              <input id="recovery-link" readonly class="min-w-0 flex-1 rounded border border-slate-300 dark:border-slate-600 bg-transparent px-2 py-1.5" value={recoveryLink(origin, share.shareId, share.editToken)} data-testid="recovery-link" />
              <button type="button" class="rounded px-3 py-1.5 ring-1 ring-slate-300 dark:ring-slate-600" data-testid="copy-recovery" onclick={() => copy('recovery', recoveryLink(origin, share.shareId, share.editToken))}>{copied === 'recovery' ? 'Copied' : 'Copy'}</button>
            </div>
          </div>
        </section>
      {/if}

      {#if keyWarning}<p role="alert" class="rounded bg-amber-50 dark:bg-amber-950 p-2 text-amber-900 dark:text-amber-100" data-testid="key-warning">{keyWarning}</p>{/if}
      {#if error}<p role="alert" class="text-red-700 dark:text-red-300" data-testid="publish-error">{error}</p>{/if}
      {#if notice}<p role="status" data-testid="publish-notice">{notice}</p>{/if}
      {#if confirming}
        <div role="alertdialog" aria-label="Confirm take down" class="rounded border border-red-300 p-2">
          <p>Take this city down? The link will stop working for everyone.</p>
          <div class="mt-2 flex gap-2">
            <button type="button" class="rounded bg-red-700 px-3 py-1.5 text-white disabled:opacity-40" disabled={busy} data-testid="confirm-takedown" onclick={takeDown}>{busy ? 'Taking down…' : 'Yes, take it down'}</button>
            <button type="button" class="rounded px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" onclick={() => (confirming = false)}>Keep it</button>
          </div>
        </div>
      {/if}
    </div>

    <footer class="flex justify-end gap-2 border-t border-slate-200 dark:border-slate-700 p-3">
      <button type="button" class="rounded px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" onclick={() => dialog.close()}>Close</button>
      {#if share}
        <button type="button" class="rounded px-3 py-1.5 ring-1 ring-red-700 text-red-800 dark:text-red-300 disabled:opacity-40" disabled={busy || confirming} data-testid="takedown" onclick={() => (confirming = true)}>Take down</button>
        <button type="button" class="rounded bg-sky-800 px-3 py-1.5 text-white disabled:opacity-40" disabled={busy} data-testid="update" onclick={update}>{busy && !confirming ? 'Updating…' : 'Update'}</button>
      {:else}
        <button type="button" class="rounded bg-sky-800 px-3 py-1.5 text-white disabled:opacity-40" disabled={busy} data-testid="publish-go" onclick={publish}>{busy ? 'Publishing…' : 'Publish'}</button>
      {/if}
    </footer>
  </div>
</dialog>
