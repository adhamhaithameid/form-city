<script lang="ts">
  import { onMount } from 'svelte';

  const url = 'https://form-city.adhamhaithameid.is-a.dev/';
  const title = 'Form City: under construction';
  const description =
    'Form City turns the results of a Google Forms survey, a CSV file, or pasted cells into a city you can explore. Each question is a building. It is under construction.';

  let canvas = $state<HTMLCanvasElement>();
  let halo = $state<HTMLDivElement>();
  let ready = $state(false);
  let day = $state(false);
  let travelled = $state(false);

  // The 3D city loads after the page is readable. No WebGL, or a failed load: the sky and the text stay.
  onMount(() => {
    let stop = () => {};
    let gone = false;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    import('../lib/landing/scene')
      .then(({ startScene }) => {
        if (gone || !canvas) return;
        const handle = startScene(canvas, {
          reducedMotion: reduced,
          onReady: () => (ready = true),
          onMode: (d) => (day = d),
          onTravel: () => (travelled = true),
          onMoon: (x, y, r, shown) => {
            if (!halo) return;
            halo.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
            halo.style.setProperty('--r', `${r.toFixed(1)}px`);
            halo.style.visibility = shown ? 'visible' : 'hidden';
          }
        });
        stop = handle.dispose;
      })
      .catch(() => {});
    return () => {
      gone = true;
      stop();
    };
  });
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <meta name="theme-color" content="#060a13" />
  <link rel="canonical" href={url} />
  <meta property="og:url" content={url} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={description} />
  <!-- Old links to the app used the home page with a fragment, such as /#district-2/question-5. Move before first paint. -->
  <script>
    if (location.hash.indexOf('#district-') === 0) location.replace('/app' + location.search + location.hash);
  </script>
</svelte:head>

<div class="site" class:ready class:day class:travelled>
  <div class="sky night-sky" aria-hidden="true"></div>
  <div class="sky day-sky" aria-hidden="true"></div>
  <div class="halo" bind:this={halo}></div>
  <canvas class="scene" bind:this={canvas} aria-hidden="true" data-testid="scene"></canvas>
  <div class="veil" aria-hidden="true"></div>

  <main id="main" tabindex="-1" class="hero" data-hydrated="true">
    <h1>Something big is being built.</h1>
    <p class="sub" data-testid="status">
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="currentColor">
        <rect x="1" y="9" width="5" height="10" rx="0.6" />
        <rect x="7.5" y="2" width="5" height="17" rx="0.6" />
        <rect x="14" y="6" width="5" height="13" rx="0.6" />
      </svg>
      Form City is opening soon.
    </p>
  </main>

  <p class="hint" aria-hidden="true">
    <span>Drag to look around</span><span>Scroll to zoom</span><span>W A S D to move</span><span>Click the moon</span>
  </p>
</div>

<style>
  .site {
    --ink: #eef3fb;
    --soft: #a3b3cc;
    --amber: #ffb454;
    position: fixed;
    inset: 0;
    overflow: hidden;
    background: #060a13;
    color: var(--ink);
    font-family: var(--fc-font-system);
    transition: color 1200ms ease;
  }
  .site.day {
    --ink: #0d1726;
    --soft: #2e3d55;
    --amber: #c2610f;
  }

  /* Two skies that cross-fade: night (deep blue, a warm glow of city light) and day (clear blue, pale haze). */
  .sky {
    position: absolute;
    inset: 0;
    transition: opacity 1400ms ease;
  }
  .night-sky {
    background:
      radial-gradient(90% 38% at 50% 100%, rgb(255 168 84 / 0.16), transparent 70%),
      radial-gradient(130% 55% at 50% 78%, #2a4272 0%, rgb(42 66 114 / 0) 72%),
      linear-gradient(to bottom, #04070d 0%, #080f1e 38%, #101c36 62%, #1a2c52 80%, #131f3a 100%);
  }
  .day-sky {
    opacity: 0;
    background:
      radial-gradient(120% 50% at 50% 100%, rgb(255 255 255 / 0.5), transparent 70%),
      linear-gradient(to bottom, #3d7cc9 0%, #6fa3dc 35%, #a9c8e8 65%, #c9d9e9 85%, #b5c8dc 100%);
  }
  .day .day-sky { opacity: 1; }
  .day .night-sky { opacity: 0; }

  /* Light spills into the air around the moon, or the sun. The scene moves this. */
  .halo {
    position: absolute;
    left: 0;
    top: 0;
    width: 0;
    height: 0;
    pointer-events: none;
    opacity: 0;
    transition: opacity 1400ms ease-out;
  }
  .halo::before,
  .halo::after {
    content: '';
    position: absolute;
    border-radius: 50%;
    transition: opacity 1400ms ease;
  }
  .halo::before {
    left: calc(var(--r, 40px) * -7);
    top: calc(var(--r, 40px) * -7);
    width: calc(var(--r, 40px) * 14);
    height: calc(var(--r, 40px) * 14);
    background: radial-gradient(closest-side, rgb(176 200 255 / 0.3), rgb(120 160 235 / 0.1) 45%, transparent 100%);
  }
  .halo::after {
    left: calc(var(--r, 40px) * -10);
    top: calc(var(--r, 40px) * -10);
    width: calc(var(--r, 40px) * 20);
    height: calc(var(--r, 40px) * 20);
    background: radial-gradient(closest-side, rgb(255 250 230 / 0.85), rgb(255 236 190 / 0.35) 22%, rgb(255 255 255 / 0.08) 55%, transparent 100%);
    opacity: 0;
  }
  .day .halo::before { opacity: 0; }
  .day .halo::after { opacity: 1; }
  .ready .halo { opacity: 1; }

  .scene {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    touch-action: none; /* drag and pinch move the camera, not the page */
    transition: opacity 1200ms ease-out;
  }
  .ready .scene { opacity: 1; }

  /* A soft shade behind the headline keeps it readable over the lit windows. It fades when the visitor travels. */
  .veil {
    position: absolute;
    inset: 0;
    background: linear-gradient(160deg, rgb(4 7 13 / 0.62) 0%, rgb(4 7 13 / 0.25) 32%, transparent 55%);
    pointer-events: none;
    transition: opacity 1200ms ease;
  }
  .day .veil { background: linear-gradient(160deg, rgb(235 242 250 / 0.7) 0%, rgb(235 242 250 / 0.3) 32%, transparent 55%); }

  /* Text never blocks the scene: drags pass through it. */
  .hero, .hint { position: relative; z-index: 2; pointer-events: none; }

  .hero {
    padding: clamp(3rem, 12vh, 8rem) 1.5rem 0;
    outline: none;
    transition: opacity 900ms ease, transform 900ms cubic-bezier(0.23, 1, 0.32, 1);
  }
  @media (min-width: 40rem) { .hero { padding-inline: 3.5rem; } }
  .travelled .hero { opacity: 0.55; }

  h1 {
    margin: 0;
    max-width: 11ch;
    font-size: clamp(2.5rem, 7.2vw, 6.25rem);
    font-weight: 650;
    line-height: 0.98;
    letter-spacing: -0.045em;
    text-wrap: balance;
    padding-bottom: 0.1em; /* the gradient clip must not cut the tail of the g */
    margin-bottom: -0.1em;
    background: linear-gradient(180deg, #ffffff 25%, #9db2d6 100%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    animation: lift 1100ms cubic-bezier(0.23, 1, 0.32, 1) 900ms both;
  }
  .day h1 { background-image: linear-gradient(180deg, #0b1424 30%, #33496b 100%); }

  .sub {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    margin: 1.375rem 0 0;
    font-size: clamp(1rem, 1.6vw, 1.25rem);
    font-weight: 500;
    letter-spacing: -0.005em;
    color: var(--soft);
    animation: lift 1100ms cubic-bezier(0.23, 1, 0.32, 1) 1150ms both;
  }
  .sub svg {
    flex: none;
    width: 1.15em;
    height: 1.15em;
    color: var(--amber);
    filter: drop-shadow(0 0 0.5rem color-mix(in oklab, var(--amber) 55%, transparent));
  }

  .hint {
    position: absolute;
    left: 50%;
    bottom: 1.5rem;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.375rem;
    width: max-content;
    max-width: calc(100% - 2rem);
    margin: 0;
    transform: translateX(-50%);
    font-size: 0.75rem;
    font-weight: 500;
    letter-spacing: 0.01em;
    color: var(--soft);
    opacity: 0;
    transition: opacity 600ms ease;
  }
  .hint span {
    padding: 0.375rem 0.7rem;
    border: 1px solid color-mix(in oklab, var(--ink) 14%, transparent);
    border-radius: 999px;
    background: color-mix(in oklab, var(--ink) 6%, transparent);
    backdrop-filter: blur(8px);
  }
  .ready .hint { opacity: 1; transition-delay: 2600ms; }
  .ready.travelled .hint { opacity: 0; transition-delay: 0ms; }
  @media (pointer: coarse) { .hint span:nth-child(3) { display: none; } }

  @keyframes lift {
    from { opacity: 0; transform: translateY(18px); filter: blur(8px); }
  }

  @media (prefers-reduced-motion: reduce) {
    h1, .sub { animation: none; }
    .scene, .halo, .sky, .veil, .hint, .hero { transition: none; }
    .ready .hint { transition-delay: 0ms; }
  }
</style>
