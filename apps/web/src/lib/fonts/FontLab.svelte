<script lang="ts">
  import { page } from '$app/state';
  import { onMount, tick } from 'svelte';
  import { ARABIC_ID, choiceText, DEFAULT_LABEL, EMPTY, HEADING_FONTS, loadFont, parseState, stackFor, UI_FONTS, type FontRole, type FontState } from './catalog';

  const KEY = 'formcity.fonts';
  const VAR: Record<FontRole, string> = { ui: '--fc-font-ui', heading: '--fc-font-heading' };

  let choice = $state<FontState>(EMPTY);
  let open = $state(false);
  let copied = $state<'' | 'yes' | 'no'>('');
  let button = $state<HTMLButtonElement>();
  let panel = $state<HTMLDivElement>();

  // The button shows on the home page and the app only. A saved choice applies on every page.
  const path = $derived(page.url.pathname.replace(/\/$/, '') || '/');
  const visible = $derived(path === '/' || path === '/app');
  const text = $derived(choiceText(choice));

  function apply(s: FontState) {
    for (const role of ['ui', 'heading'] as const) {
      const stack = stackFor(role, s[role]);
      if (stack) document.documentElement.style.setProperty(VAR[role], stack);
      else document.documentElement.style.removeProperty(VAR[role]);
      if (s[role]) void loadFont(s[role]);
    }
    if (s.ui || s.heading) void loadFont(ARABIC_ID);
  }

  function save(s: FontState) {
    choice = s;
    apply(s);
    try {
      if (s.ui || s.heading) localStorage.setItem(KEY, JSON.stringify(s));
      else localStorage.removeItem(KEY);
    } catch {
      // Private mode: the choice still works until the page closes.
    }
    copied = '';
  }

  onMount(() => {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch {
      // No storage: keep the default.
    }
    choice = parseState(raw);
    apply(choice);
  });

  async function toggle() {
    open = !open;
    if (open) {
      await tick();
      panel?.querySelector<HTMLElement>('select')?.focus();
    }
  }
  function close() {
    open = false;
    button?.focus();
  }
  function onkeydown(e: KeyboardEvent) {
    if (open && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }
  function onpointerdown(e: PointerEvent) {
    const t = e.target as Node;
    if (open && !panel?.contains(t) && !button?.contains(t)) open = false;
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      copied = 'yes';
    } catch {
      copied = 'no';
    }
  }

  const pick = (role: FontRole) => (e: Event) => {
    const v = (e.currentTarget as HTMLSelectElement).value;
    save({ ...choice, [role]: v === '' ? null : v });
  };
</script>

<svelte:window {onkeydown} {onpointerdown} />

{#if visible}
  <div class="lab" class:home={path === '/'}>
    {#if open}
      <div class="fc-panel box" role="group" aria-labelledby="fl-title" bind:this={panel} data-testid="font-lab-panel">
        <div class="head">
          <h2 id="fl-title">Font lab</h2>
          <button type="button" class="fc-btn fc-btn-quiet" onclick={close}>Close</button>
        </div>

        <label for="fl-ui">Interface font</label>
        <select id="fl-ui" class="pick" value={choice.ui ?? ''} onchange={pick('ui')} data-testid="font-ui">
          <option value="">{DEFAULT_LABEL}</option>
          {#each UI_FONTS as f (f.id)}<option value={f.id}>{f.label} ({f.note})</option>{/each}
        </select>

        <label for="fl-heading">Heading font</label>
        <select id="fl-heading" class="pick" value={choice.heading ?? ''} onchange={pick('heading')} data-testid="font-heading">
          <option value="">{DEFAULT_LABEL}</option>
          {#each HEADING_FONTS as f (f.id)}<option value={f.id}>{f.label} ({f.note})</option>{/each}
        </select>

        <div class="sample" data-testid="font-sample">
          <p class="sample-h">Where the answers live</p>
          <p>Each answer is floors, one for every 4% of the people. 0123456789, 1,234 answers, 42%.</p>
          <p dir="auto" lang="ar">كل سؤال مبنى، وكل إجابة طوابق. 1,234 إجابة، 42%</p>
        </div>

        <p class="current" data-testid="font-choice">{text}</p>
        <div class="actions">
          <button type="button" class="fc-btn fc-btn-secondary" onclick={copy} data-testid="font-copy">Copy my choice</button>
          <button type="button" class="fc-btn fc-btn-secondary" onclick={() => save(EMPTY)} data-testid="font-reset">Reset</button>
        </div>
        <p class="fc-muted note" role="status">{copied === 'yes' ? 'Copied.' : copied === 'no' ? 'This browser blocked copying. Select the line above.' : ''}</p>
      </div>
    {/if}
    <button type="button" class="fc-btn fc-btn-hud fab" aria-expanded={open} onclick={toggle} bind:this={button} data-testid="font-lab-toggle">Fonts</button>
  </div>
{/if}

<style>
  .lab {
    position: fixed;
    z-index: 40;
    inset-inline-end: 0.75rem;
    bottom: 0.75rem;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.5rem;
    pointer-events: none;
  }
  .lab > * { pointer-events: auto; }
  /* The home page footer holds links at the bottom edge. Sit above it. */
  .home { bottom: 4.75rem; }
  .fab { min-width: 2.75rem; min-height: 2.75rem; }
  .box {
    /* The panel is a solid sheet: its text must stay readable over the 3D scene and the skyline. */
    background: var(--fc-surface-solid);
    box-shadow: var(--fc-shadow-high);
    width: min(23rem, calc(100vw - 1.5rem));
    max-height: calc(100dvh - 5rem);
    overflow-y: auto;
    padding: 1rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.375rem;
  }
  .head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.25rem; }
  h2 { margin: 0; font-size: 1rem; font-weight: 600; }
  label { margin-top: 0.5rem; font-weight: 500; }
  .pick {
    width: 100%;
    min-width: 0;
    text-overflow: ellipsis;
    min-height: 2.75rem;
    padding: 0 0.5rem;
    border: 1px solid var(--fc-control);
    border-radius: var(--fc-radius-control);
    background: var(--fc-input);
    color: var(--fc-text);
    font: inherit;
  }
  .pick:focus-visible, .fab:focus-visible { outline: 2px solid var(--fc-focus); outline-offset: 2px; }
  .sample {
    margin-top: 0.75rem;
    padding: 0.75rem;
    border: 1px solid var(--fc-border);
    border-radius: var(--fc-radius-control);
    background: var(--fc-input);
  }
  .sample p { margin: 0; }
  .sample p + p { margin-top: 0.5rem; }
  .sample-h { font-family: var(--fc-font-heading, inherit); font-size: 1.375rem; line-height: 1.2; font-weight: 600; }
  .current { margin: 0.5rem 0 0; font-weight: 600; overflow-wrap: anywhere; }
  .actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
  .note { margin: 0; min-height: 1.25rem; }
</style>
