<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from '../ui/Icon.svelte';

  let { ondownload, onclose }: { ondownload: () => void; onclose: () => void } = $props();

  let dialog: HTMLDialogElement;
  onMount(() => dialog.showModal());
</script>

<dialog bind:this={dialog} {onclose} aria-labelledby="share-title" class="fc-dialog w-[min(32rem,calc(100vw-2rem))]" data-testid="share-dialog">
  <div class="flex max-h-[85dvh] flex-col text-sm">
    <header class="fc-dialog-head">
      <h2 id="share-title" class="text-lg font-semibold">Share this city</h2>
    </header>

    <div class="flex-1 space-y-4 overflow-y-auto p-4">
      <ol class="list-decimal space-y-2 pl-5">
        <li>Download the file.</li>
        <li>Send it by email or chat.</li>
        <li>They open Form City and choose Open file (or drop the file on the page).</li>
      </ol>
      <p class="fc-alert fc-alert-warn" data-testid="share-warning"><Icon name="warn" /><span>The file holds every response, including names or emails if your data has them. Send it only to people you trust.</span></p>
    </div>

    <footer class="fc-dialog-foot">
      <button type="button" class="fc-btn fc-btn-quiet" onclick={() => dialog.close()}>Close</button>
      <button type="button" class="fc-btn fc-btn-primary" data-testid="share-download" onclick={ondownload}>Download .formcity file</button>
    </footer>
  </div>
</dialog>
