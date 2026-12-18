<script lang="ts">
  import '../app.css';
  import favicon from '#lib/assets/favicon.svg';
  import { onMount } from 'svelte';
  import { FONT_LAB } from '../lib/fonts/config';
  import FontLab from '../lib/fonts/FontLab.svelte';
  import { telemetry } from '../lib/telemetry';
  import type { LayoutProps } from './$types';

  let { children }: LayoutProps = $props();

  onMount(() => telemetry.init()); // does nothing unless a key was set at build time
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
  <title>Form City</title>
</svelte:head>

{@render children()}

{#if FONT_LAB}<FontLab />{/if}
