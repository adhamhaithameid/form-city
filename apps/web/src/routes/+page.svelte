<script lang="ts">
  import { onMount } from 'svelte';

  const url = 'https://form-city.adhamhaithameid.is-a.dev/';
  const title = 'Form City: under construction';
  const description =
    'Form City turns the results of a Google Forms survey, a CSV file, or pasted cells into a city you can explore. Each question is a building. It is under construction.';

  let canvas = $state<HTMLCanvasElement>();
  let halo = $state<HTMLDivElement>();
  let ready = $state(false);

  // The 3D night city loads after the page is readable. No WebGL, or a failed load: the sky and the text stay.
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
          onMoon: (x, y, r) => {
            halo?.style.setProperty('transform', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`);
            halo?.style.setProperty('--r', `${r.toFixed(1)}px`);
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

<div class="site" class:ready>
  <div class="sky" aria-hidden="true"></div>
  <div class="halo" bind:this={halo}></div>
  <canvas class="scene" bind:this={canvas} aria-hidden="true" data-testid="scene"></canvas>

  <div class="veil" aria-hidden="true"></div>

  <header class="bar">
    <span class="wordmark">
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="currentColor">
        <rect x="1" y="9" width="5" height="10" rx="0.6" />
        <rect x="7.5" y="2" width="5" height="17" rx="0.6" />
        <rect x="14" y="6" width="5" height="13" rx="0.6" />
      </svg>
      Form City
    </span>
    <p class="status" data-testid="status"><span class="dot" aria-hidden="true"></span>Under construction</p>
  </header>

  <main id="main" tabindex="-1" class="hero" data-hydrated="true">
    <h1>Something big is being built.</h1>
    <p class="sub">Form City is opening soon.</p>
  </main>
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
  }

  /* The sky: deep blue overhead, a pale haze and a warm glow of city light at the horizon. */
  .sky {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(90% 38% at 50% 100%, rgb(255 168 84 / 0.16), transparent 70%),
      radial-gradient(130% 55% at 50% 78%, #2a4272 0%, rgb(42 66 114 / 0) 72%),
      linear-gradient(to bottom, #04070d 0%, #080f1e 38%, #101c36 62%, #1a2c52 80%, #131f3a 100%);
  }

  /* Moonlight spills into the air around the moon. The scene moves this to the moon. */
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
  .halo::before {
    content: '';
    position: absolute;
    left: calc(var(--r, 40px) * -7);
    top: calc(var(--r, 40px) * -7);
    width: calc(var(--r, 40px) * 14);
    height: calc(var(--r, 40px) * 14);
    border-radius: 50%;
    background: radial-gradient(closest-side, rgb(176 200 255 / 0.3), rgb(120 160 235 / 0.1) 45%, transparent 100%);
  }
  .ready .halo { opacity: 1; }

  .scene {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    transition: opacity 900ms ease-out;
  }
  .ready .scene { opacity: 1; }

  /* A soft shade on the left keeps the headline readable over the lit windows. */
  .veil {
    position: absolute;
    inset: 0;
    background: linear-gradient(95deg, rgb(4 7 13 / 0.6) 0%, rgb(4 7 13 / 0.28) 38%, transparent 62%);
    pointer-events: none;
  }

  .bar, .hero { position: relative; z-index: 2; }
  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 1.5rem 1.5rem 0;
  }
  @media (min-width: 40rem) { .bar { padding: 2rem 3rem 0; } }

  .wordmark {
    display: inline-flex;
    align-items: center;
    gap: 0.625rem;
    font-size: 1.0625rem;
    font-weight: 600;
    letter-spacing: -0.01em;
  }
  .wordmark svg { color: var(--amber); }

  .status {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    padding: 0.375rem 0.75rem;
    border: 1px solid rgb(255 255 255 / 0.12);
    border-radius: 999px;
    background: rgb(8 14 28 / 0.55);
    backdrop-filter: blur(8px);
    font-size: 0.75rem;
    font-weight: 500;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--soft);
  }
  .dot {
    width: 0.4375rem;
    height: 0.4375rem;
    border-radius: 50%;
    background: var(--amber);
    box-shadow: 0 0 0.75rem var(--amber);
    animation: pulse 2.4s ease-in-out infinite;
  }
  @keyframes pulse { 50% { opacity: 0.35; } }

  .hero {
    padding: clamp(2.5rem, 9vh, 6rem) 1.5rem 0;
    outline: none;
  }
  @media (min-width: 40rem) { .hero { padding-inline: 3rem; } }

  h1 {
    margin: 0;
    max-width: 11ch;
    font-size: clamp(2.5rem, 7.2vw, 6.25rem);
    font-weight: 650;
    line-height: 0.98;
    padding-bottom: 0.1em; /* the gradient clip must not cut the tail of the g */
    margin-bottom: -0.1em;
    letter-spacing: -0.045em;
    text-wrap: balance;
    background: linear-gradient(180deg, #ffffff 25%, #9db2d6 100%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    animation: lift 900ms cubic-bezier(0.23, 1, 0.32, 1) 250ms both;
  }
  .sub {
    margin: 1.25rem 0 0;
    font-size: clamp(1rem, 1.6vw, 1.25rem);
    font-weight: 450;
    letter-spacing: -0.005em;
    color: var(--soft);
    animation: lift 900ms cubic-bezier(0.23, 1, 0.32, 1) 450ms both;
  }
  @keyframes lift {
    from { opacity: 0; transform: translateY(14px); filter: blur(6px); }
  }

  @media (prefers-reduced-motion: reduce) {
    h1, .sub, .dot { animation: none; }
    .scene, .halo { transition: none; }
  }
</style>
