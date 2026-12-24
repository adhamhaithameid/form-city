<script lang="ts">
  import { day, msg, t, tn, together } from '../i18n/i18n.svelte';
  import { onMount } from 'svelte';
  import { deleteCity, listCities, putCity, type StoredCity } from '../storage/idb';
  import Dialog from '../ui/Dialog.svelte';
  import IconButton from '../ui/IconButton.svelte';

  /** Every city that this device keeps. */
  let { currentId, onopen, onrename, ondeleted, onrestored, onnew, onclose }: { currentId: string | null; onopen: (c: StoredCity) => void; onrename: (id: string, name: string) => void; ondeleted: (id: string) => void; onrestored: (c: StoredCity) => void; onnew: () => void; onclose: () => void } = $props();
  let cities = $state.raw<StoredCity[] | null>(null);
  let removed = $state.raw<StoredCity | null>(null);
  let renaming = $state<string | null>(null);
  let error = $state('');
  const load = async () => {
    try {
      cities = await listCities();
    } catch {
      cities = [];
      error = msg('This browser does not let the app read its saved cities.');
    }
  };
  onMount(load);

  async function remove(c: StoredCity) {
    await deleteCity(c.id);
    ondeleted(c.id);
    removed = c;
    await load();
  }
  async function undo() {
    if (!removed) return;
    await putCity(removed);
    onrestored(removed);
    removed = null;
    await load();
  }
  async function duplicate(c: StoredCity) {
    await putCity({ ...c, id: crypto.randomUUID(), savedAt: Date.now(), saved: { ...c.saved, name: t('{name} copy', { name: c.saved.name.slice(0, 180) }).replace(/[\u2068\u2069]/g, '').slice(0, 200) } });
    await load();
  }
  async function rename(c: StoredCity, name: string) {
    renaming = null;
    const clean = name.trim().slice(0, 200);
    if (!clean || clean === c.saved.name) return;
    await putCity({ ...c, saved: { ...c.saved, name: clean } });
    onrename(c.id, clean);
    await load();
  }
</script>

<Dialog title={t('My cities')} testid="library" {onclose}>
  {#if error}<p class="fc-alert fc-alert-warn">{t(error)}</p>{/if}
  {#if cities && cities.length === 0 && !error}
    <p class="fc-muted">{t('No saved cities yet. Import a survey to make the first one.')}</p>
  {/if}
  <ul>
    {#each cities ?? [] as c (c.id)}
      <li class="flex items-center gap-1" data-testid="library-item">
        {#if renaming === c.id}
          <!-- svelte-ignore a11y_autofocus -->
          <input class="fc-field min-w-0 flex-1" aria-label={t('New name')} value={c.saved.name} maxlength="200" autofocus onkeydown={(e) => { if (e.key === 'Enter') void rename(c, e.currentTarget.value); if (e.key === 'Escape') { e.preventDefault(); renaming = null; } }} onblur={(e) => rename(c, e.currentTarget.value)} />
        {:else}
          <button type="button" class="fc-row min-w-0 flex-1 flex-col !items-start justify-center" aria-current={c.id === currentId ? 'true' : undefined} onclick={() => onopen(c)}>
            <span class="w-full truncate font-medium" dir="auto">{c.saved.name}</span>
            <span class="fc-muted">{together([tn('{n} response', '{n} responses', c.saved.results?.aggregates.responseCount ?? c.saved.table.rows.length), day(c.savedAt)], 'unit')}</span>
          </button>
          <IconButton icon="edit" label={t('Rename')} onclick={() => (renaming = c.id)} />
          <IconButton icon="copy" label={t('Duplicate')} onclick={() => duplicate(c)} />
          <IconButton icon="trash" label={t('Delete')} onclick={() => remove(c)} />
        {/if}
      </li>
    {/each}
  </ul>
  {#snippet foot()}
    {#if removed}<p class="me-auto flex min-w-0 items-center gap-2" role="status"><span class="truncate">{t('Deleted {name}.', { name: removed.saved.name })}</span><button type="button" class="fc-link" onclick={undo}>{t('Undo')}</button></p>{/if}
    <button type="button" class="fc-btn fc-btn-primary fc-btn-sm" onclick={onnew}>{t('Import data')}</button>
  {/snippet}
</Dialog>
