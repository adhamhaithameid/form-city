<script lang="ts">
  import { msg, t, tn } from '../i18n/i18n.svelte';
  import IconButton from '../ui/IconButton.svelte';
  import Icon from '../ui/Icon.svelte';
  import { composePhoto } from './photo';

  import { brand, isPro } from '../plans/pro.svelte';
  import { FILM_SECONDS, LONG_FILM, filmName, filmType, record } from './film';

  let { shoot, film, title, legend, night, ontheme, onclose }: { shoot: () => HTMLCanvasElement; /** Flies round the city, and gives the canvas while it flies. */ film: (seconds: number, onstart: (c: HTMLCanvasElement) => void) => Promise<void>; title: string; legend: string; night: boolean; ontheme: () => void; onclose: () => void } = $props();
  let failed = $state('');
  let filming = $state(false);
  const type = filmType();
  const seconds = $derived(isPro() ? LONG_FILM : FILM_SECONDS);
  function give(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function shootFilm() {
    if (!type) return;
    failed = '';
    filming = true;
    let end: (() => Promise<Blob>) | undefined;
    try {
      await film(seconds, (c) => (end = record(c, type)));
      if (end) give(await end(), filmName(title, type));
    } catch {
      failed = msg('The video could not be saved.');
    }
    filming = false;
  }

  async function mine() {
    if (!isPro()) return undefined;
    const { logo, color } = brand();
    if (!logo) return { logo: null, color };
    const img = new Image();
    img.src = logo;
    await img.decode();
    return { logo: img, color };
  }
  async function save() {
    failed = '';
    const own = await mine().catch(() => undefined);
    composePhoto(shoot(), title, legend, night, own).toBlob((blob) => {
      if (!blob) return void (failed = msg('The image could not be saved.'));
      give(blob, `${title.replace(/[^\p{L}\p{N}_-]+/gu, '-') || 'city'}.png`);
    }, 'image/png');
  }
</script>

<div class="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-4" data-testid="photo">
  <div class="fc-bar">
    {#if failed}<span role="alert" class="px-2 text-sm">{t(failed)}</span>{/if}
    {#if filming}<span role="status" class="px-3 text-sm" data-testid="filming">{tn('Filming for {n} second…', 'Filming for {n} seconds…', seconds)}</span>{:else}
    <IconButton icon={night ? 'sun' : 'moon'} label={night ? t('Day|light') : t('Night|dark')} tip="top" onclick={ontheme} />
    <button type="button" class="fc-btn fc-btn-primary fc-btn-sm" data-testid="photo-save" onclick={save}><Icon name="photo" size={18} />{t('Save image')}</button>
    {#if type}<button type="button" class="fc-btn fc-btn-secondary fc-btn-sm" data-testid="film-save" onclick={shootFilm}><Icon name="play" size={18} />{t('Save video')}</button>{/if}
    <IconButton icon="close" label={t('Close')} tip="top" onclick={onclose} />
    {/if}
  </div>
</div>
