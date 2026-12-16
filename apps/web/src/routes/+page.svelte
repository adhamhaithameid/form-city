<script lang="ts">
  import { Canvas } from '@threlte/core';
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import City from '../lib/city/City.svelte';
  import Stats from '../lib/city/Stats.svelte';
  import { sampleProject } from '../lib/sample';
  import { atmosphere } from '../lib/theme/theme';

  const city = sampleProject().city;
  let hydrated = $state(false); // tests wait for this
  let night = $state(false);
  let frames = $state(0);
  const atmo = $derived(atmosphere(night ? 1 : 0)); // no dusk here: the page opens in the right light
  const url = 'https://form-city.adhamhaithameid.is-a.dev/';
  const title = 'Form City: turn survey results into a city you can explore';
  const description = 'Import a Google Forms export, CSV, or Excel file. See each question as a building and each answer as a tower. Your data stays in your browser.';

  onMount(() => {
    night = document.documentElement.dataset.theme === 'night';
    hydrated = true;
  });

  const steps = [
    { name: 'Import', text: 'Open a CSV or Excel file, such as a Google Forms export. Or paste cells from a spreadsheet.' },
    { name: 'Check', text: 'Form City guesses the type of each question. You can fix any guess before it builds the city.' },
    { name: 'Explore', text: 'Sections become districts and questions become buildings. Click a building to see exact counts.' }
  ];
  const button = 'inline-block rounded-xl bg-sky-800 px-5 py-3 text-base font-medium text-white hover:bg-sky-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-800 dark:focus-visible:outline-sky-300';
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <link rel="canonical" href={url} />
  <meta property="og:type" content="website" />
  <meta property="og:url" content={url} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={description} />
  <!-- Old links to the app used the home page with a fragment, such as /#district-2/question-5. Move before first paint. -->
  <script>
    if (location.hash.indexOf('#district-') === 0) location.replace('/app' + location.search + location.hash);
  </script>
</svelte:head>

<a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-20 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-slate-900 focus:shadow">Skip to content</a>

<div class="min-h-screen bg-slate-50 text-slate-800 dark:bg-slate-900 dark:text-slate-100">
  <header class="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
    <span class="text-lg font-semibold">Form City</span>
    <a href={resolve('/app')} class="rounded-lg px-3 py-2 text-sm font-medium text-sky-800 underline dark:text-sky-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-800 dark:focus-visible:outline-sky-300" data-testid="header-open">Open the app</a>
  </header>

  <main id="main" tabindex="-1" class="mx-auto max-w-5xl px-4 pb-16 outline-none" data-hydrated={hydrated}>
    <section class="py-10 sm:py-16">
      <h1 class="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">Turn survey results into a city you can explore.</h1>
      <p class="mt-4 max-w-2xl text-lg text-slate-700 dark:text-slate-300">Each question becomes a building. Each answer becomes a tower, as tall as its share of the answers. Import a file, look around, and share what you find.</p>
      <p class="mt-6"><a href={resolve('/app')} class={button} data-testid="cta">Open the app</a></p>
    </section>

    <section aria-labelledby="demo-title" class="pb-12">
      <h2 id="demo-title" class="text-2xl font-semibold">A sample city</h2>
      <p class="mt-2 max-w-2xl text-slate-700 dark:text-slate-300">This is a made-up survey of 248 cafe visitors. It is drawn live in your browser.</p>
      <div class="relative mt-4 h-[22rem] overflow-hidden rounded-2xl shadow ring-1 ring-slate-300 dark:ring-slate-700 sm:h-[28rem]" role="img" aria-label="A 3D city built from the sample cafe survey. A table of the same results is in the app." data-testid="demo">
        <div class="absolute inset-0" style:background={hydrated ? `linear-gradient(${atmo.skyTop}, ${atmo.skyBottom})` : undefined}></div>
        <!-- Not interactive on purpose: a canvas that takes touch and scroll would trap the page. The app has the full controls. -->
        <div class="pointer-events-none absolute inset-0" aria-hidden="true">
          <svelte:boundary>
            <Canvas>
              <City {city} {atmo} selection={{}} onselect={() => undefined} onhover={() => undefined} />
              <Stats bind:frames />
            </Canvas>
            {#snippet failed()}
              <p class="flex h-full items-center justify-center p-6 text-center text-slate-800" data-testid="no-3d">The 3D view does not work on this device. The app also shows every result as a table.</p>
            {/snippet}
          </svelte:boundary>
        </div>
      </div>
      <p class="sr-only" data-testid="city-summary" data-frames={frames}>
        Sample city: {city.districts.length} districts and {city.buildings.length} buildings. {city.legend.text}
        <a href={resolve('/app')}>Open the app to read the same results as a table.</a>
      </p>
      <p class="mt-3"><a href={resolve('/app')} class="rounded font-medium text-sky-800 underline dark:text-sky-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-800 dark:focus-visible:outline-sky-300">Explore this city in the app</a></p>
    </section>

    <section aria-labelledby="how-title" class="pb-12">
      <h2 id="how-title" class="text-2xl font-semibold">How it works</h2>
      <ol class="mt-4 grid gap-4 sm:grid-cols-3">
        {#each steps as step, i (step.name)}
          <li class="rounded-2xl bg-white p-5 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
            <p class="text-sm font-medium text-slate-600 dark:text-slate-300">Step {i + 1}</p>
            <h3 class="mt-1 text-lg font-semibold">{step.name}</h3>
            <p class="mt-2 text-slate-700 dark:text-slate-300">{step.text}</p>
          </li>
        {/each}
      </ol>
      <p class="mt-4 max-w-2xl text-slate-700 dark:text-slate-300">You can also see every question as a plain table, search with Ctrl+K or Cmd+K, switch between day and night, and save your work as a file.</p>
    </section>

    <section aria-labelledby="privacy-title" class="rounded-2xl bg-white p-6 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
      <h2 id="privacy-title" class="text-2xl font-semibold">Your data stays with you</h2>
      <ul class="mt-3 list-disc space-y-2 pl-5 text-slate-700 dark:text-slate-300">
        <li>Your file is read in your browser. It is not uploaded, and the last project is kept on your device only.</li>
        <li>If you publish a city, only the totals leave your device. No rows, no written answers, and no timestamps.</li>
        <li>A group of fewer than 3 people is hidden in a published city, so nobody can pick out one person.</li>
        <li>A published link is unlisted, not private: anyone who has the link can see it. You can take the city down at any time.</li>
      </ul>
      <p class="mt-6"><a href={resolve('/app')} class={button}>Open the app</a></p>
    </section>
  </main>

  <footer class="mx-auto max-w-5xl px-4 pb-8 text-sm text-slate-600 dark:text-slate-300">Form City reads results that already exist. It does not collect responses.</footer>
</div>
