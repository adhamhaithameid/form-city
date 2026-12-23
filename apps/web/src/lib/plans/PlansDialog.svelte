<script lang="ts">
  import { day, msg, t } from '../i18n/i18n.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Icon from '../ui/Icon.svelte';
  import type { Refusal } from './licence';
  import { SELLER, brand, enterKey, isPro, leavePro, planEnds, readLogo, setBrand } from './pro.svelte';

  /** What is free, what Pro adds, and the place for a key. After that: the logo and the colour. */
  let { onclose }: { onclose: () => void } = $props();
  const FREE = [msg('Every kind of survey file, with no limit of answers'), msg('The whole city, walking, flying, and sound'), msg('Sort answers by hand, and group them with your own Claude key'), msg('Pictures, videos, reports, and files to share')];
  const PRO = [msg('Your logo and your colour on pictures and reports'), msg('No “Form City” mark'), msg('Pictures in 4K, and videos of 30 seconds'), msg('You pay for the work on Form City')];
  const WHY: Record<Refusal, string> = {
    unknown: msg('This key is not known. Copy all of it from the email.'),
    ended: msg('This plan has ended. A new one gives you a new key.'),
    devices: msg('This key is in use on 3 devices. Remove one of them first.'),
    offline: msg('Could not reach the shop. Check your connection and try again.')
  };
  let key = $state('');
  let busy = $state(false);
  let error = $state('');
  const pro = $derived(isPro());

  async function enter(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    const why = await enterKey(key);
    error = why ? WHY[why] : '';
    if (!why) key = '';
    busy = false;
  }
  async function leave() {
    busy = true;
    error = (await leavePro()) ? '' : WHY.offline;
    busy = false;
  }
  async function logo(file: File | undefined) {
    if (!file) return;
    try {
      setBrand({ logo: await readLogo(file) });
      error = '';
    } catch {
      error = msg('This picture could not be read. Use a PNG, JPG, or SVG file.');
    }
  }
</script>

<Dialog title={pro ? t('Your Pro plan') : t('Plans|free or paid')} testid="plans" wide={!pro} {onclose}>
  {#if error}<p class="fc-alert fc-alert-danger mb-3" role="alert" data-testid="plans-error"><Icon name="alert" /><span>{t(error)}</span></p>{/if}
  {#if pro}
    {@const ends = planEnds()}
    <p class="flex items-center gap-2" role="status"><Icon name="check" size={18} />{ends ? t('Pro is on until {date}.', { date: day(Date.parse(ends)) }) : t('Pro is on. Thank you!')}</p>
    <h3 class="fc-group">{t('Your logo and colour')}</h3>
    <label class="fc-setting"><span>{t('Logo')}</span><input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" class="fc-field min-w-0 max-w-56" data-testid="brand-logo" onchange={(e) => logo(e.currentTarget.files?.[0])} /></label>
    {#if brand().logo}<div class="flex items-center justify-between gap-2"><img src={brand().logo} alt={t('Your logo')} class="max-h-14 max-w-40 object-contain" /><button type="button" class="fc-btn fc-btn-quiet fc-btn-sm" onclick={() => setBrand({ logo: null })}>{t('Remove')}</button></div>{/if}
    <label class="fc-setting"><span>{t('Colour')}</span><input type="color" value={brand().color} data-testid="brand-color" oninput={(e) => setBrand({ color: e.currentTarget.value })} /></label>
    <p class="fc-muted mt-2">{t('Pictures and reports use them. They stay on this device.')}</p>
  {:else}
    <div class="grid gap-3 md:grid-cols-2">
      <section class="fc-plan" aria-labelledby="plan-free">
        <h3 id="plan-free" class="text-base font-semibold">{t('Free|costs nothing')}</h3>
        <p class="fc-muted">{t('For everyone, for as long as you want.')}</p>
        <ul class="mt-2 space-y-1.5">{#each FREE as f (f)}<li class="flex gap-2"><Icon name="check" size={16} /><span>{t(f)}</span></li>{/each}</ul>
      </section>
      <section class="fc-plan" aria-labelledby="plan-pro">
        <h3 id="plan-pro" class="text-base font-semibold">Pro</h3>
        <p class="fc-muted">{t('Everything in Free, and:')}</p>
        <ul class="mt-2 space-y-1.5">{#each PRO as f (f)}<li class="flex gap-2"><Icon name="check" size={16} /><span>{t(f)}</span></li>{/each}</ul>
        <div class="mt-3 flex flex-wrap gap-2">
          <a class="fc-btn fc-btn-primary fc-btn-sm" href={SELLER.year} target="_blank" rel="external noopener" data-testid="buy-year">{t('Pay for a year')}</a>
          <a class="fc-btn fc-btn-secondary fc-btn-sm" href={SELLER.month} target="_blank" rel="external noopener" data-testid="buy-month">{t('Pay each month')}</a>
        </div>
        <p class="fc-muted mt-2">{t('Polar sells it and sends the key by email. The price is on their page. You can stop at any time.')}</p>
      </section>
    </div>
    <form class="mt-4 flex items-end gap-2" onsubmit={enter}>
      <label class="min-w-0 flex-1"><span class="block">{t('You have a key?')}</span><input class="fc-field mt-1 w-full font-mono" bind:value={key} autocomplete="off" spellcheck="false" placeholder="CITY-…" data-testid="plans-key" /></label>
      <button type="submit" class="fc-btn fc-btn-secondary" disabled={busy || !key.trim()} aria-busy={busy} data-testid="plans-enter">{t('Use the key')}</button>
    </form>
  {/if}
  {#snippet foot()}
    {#if pro}<button type="button" class="fc-btn fc-btn-quiet fc-btn-sm me-auto" disabled={busy} data-testid="plans-leave" onclick={leave}>{t('Remove the key from this device')}</button>{/if}
    <button type="button" class="fc-btn fc-btn-secondary fc-btn-sm" onclick={(e) => e.currentTarget.closest('dialog')?.close()}>{t('Done')}</button>
  {/snippet}
</Dialog>
