<script lang="ts">
  import type { Asset } from './assets';
  import type { createThumbs } from './thumbs';

  let { asset, thumbs, current, onpick }: { asset: Asset; thumbs: ReturnType<typeof createThumbs>; current: boolean; onpick: () => void } = $props();
  let url = $state('');
  // The picture is made when its place comes near the screen.
  const watch = (el: HTMLElement) => {
    const seen = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { seen.disconnect(); thumbs.get(asset, (u) => (url = u)); } }, { rootMargin: '200px' });
    seen.observe(el);
    return () => seen.disconnect();
  };
  $effect(() => { if (current) document.getElementById(`t-${asset.id}`)?.scrollIntoView({ block: 'nearest' }); });
</script>

<button {@attach watch} id={`t-${asset.id}`} type="button" class="fc-thumb" aria-current={current ? 'true' : undefined} title={asset.id} onclick={onpick}>
  <span class="block aspect-square overflow-hidden rounded-md bg-[var(--fc-sunken)]">{#if url}<img src={url} alt="" width="160" height="160" class="size-full object-cover" />{/if}</span>
  <span class="block truncate px-1 py-0.5 text-xs">{asset.name}</span>
</button>
