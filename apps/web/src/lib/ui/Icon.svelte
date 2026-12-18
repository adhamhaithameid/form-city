<script lang="ts">
  // Lucide outline icons, 24px canvas, 2px stroke. Decorative: the text next to an icon says the same thing.
  let { name }: { name: 'alert' | 'warn' | 'info' | 'check' | 'search-x' } = $props();
</script>

<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  {#if name === 'alert'}
    <circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" />
  {:else if name === 'warn'}
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01" />
  {:else if name === 'info'}
    <circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" />
  {:else if name === 'check'}
    <circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" />
  {:else}
    <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3M13.5 8.5l-5 5M8.5 8.5l5 5" />
  {/if}
</svg>
