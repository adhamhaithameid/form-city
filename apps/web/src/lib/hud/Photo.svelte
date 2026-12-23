<script lang="ts">
  import IconButton from '../ui/IconButton.svelte';
  import Icon from '../ui/Icon.svelte';
  import { composePhoto } from './photo';

  let { shoot, title, legend, night, ontheme, onclose }: { shoot: () => HTMLCanvasElement; title: string; legend: string; night: boolean; ontheme: () => void; onclose: () => void } = $props();
  let failed = $state(false);

  function save() {
    failed = false;
    composePhoto(shoot(), title, legend, night).toBlob((blob) => {
      if (!blob) return void (failed = true);
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement('a'), { href: url, download: `${title.replace(/[^\p{L}\p{N}_-]+/gu, '-') || 'city'}.png` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  }
</script>

<div class="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-4" data-testid="photo">
  <div class="fc-bar">
    {#if failed}<span role="alert" class="px-2 text-sm">The image could not be saved.</span>{/if}
    <IconButton icon={night ? 'sun' : 'moon'} label={night ? 'Day' : 'Night'} tip="top" onclick={ontheme} />
    <button type="button" class="fc-btn fc-btn-primary fc-btn-sm" data-testid="photo-save" onclick={save}><Icon name="photo" size={18} />Save image</button>
    <IconButton icon="close" label="Close" tip="top" onclick={onclose} />
  </div>
</div>
