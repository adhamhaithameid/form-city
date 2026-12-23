<script lang="ts">
  // A menu that opens from its button. The browser gives light dismiss, Escape, and the top layer (popover).
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  import type { IconName } from './icons';

  export interface MenuItem {
    id: string;
    label: string;
    icon: IconName;
    run?: () => void;
    href?: string;
    /** A line above this item. */
    apart?: boolean;
    current?: boolean;
  }
  let { id, label, items, up = false, trigger, triggerClass = 'fc-icon' }: { id: string; label: string; items: MenuItem[]; up?: boolean; trigger: Snippet<[boolean]>; triggerClass?: string } = $props();

  let pop: HTMLDivElement;
  let open = $state(false);
  const rows = () => [...pop.querySelectorAll<HTMLElement>('[role=menuitem]')];

  function onkeydown(e: KeyboardEvent) {
    const list = rows();
    const i = list.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: (i + 1) % list.length, ArrowUp: (i - 1 + list.length) % list.length, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation(); // the arrow keys also move between buildings
    list[to]?.focus();
  }
</script>

<div class="relative">
  <button type="button" class={triggerClass} aria-haspopup="menu" aria-expanded={open} aria-label={label} data-tip={open ? undefined : label} popovertarget={id} data-testid={`${id}-button`}>{@render trigger(open)}</button>
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div
    bind:this={pop}
    {id}
    popover="auto"
    role="menu"
    aria-label={label}
    class={['fc-menu', up ? 'fc-menu-up' : 'fc-menu-down']}
    data-testid={id}
    ontoggle={(e) => { open = e.newState === 'open'; if (open) rows()[0]?.focus({ preventScroll: true }); }}
    {onkeydown}
  >
    {#each items as item (item.id)}
      {#if item.apart}<hr class="my-1 border-[var(--fc-border)]" />{/if}
      {#if item.href}
        <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves it -->
        <a role="menuitem" class="fc-row gap-3" href={item.href} data-testid={item.id}><Icon name={item.icon} size={18} />{item.label}</a>
      {:else}
        <button type="button" role="menuitem" class="fc-row gap-3" aria-current={item.current ? 'true' : undefined} data-testid={item.id} onclick={() => { pop.hidePopover(); item.run?.(); }}><Icon name={item.icon} size={18} />{item.label}</button>
      {/if}
    {/each}
  </div>
</div>
