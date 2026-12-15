<script lang="ts">
  import { Canvas } from '@threlte/core';
  import City from '../lib/city/City.svelte';
  import Stats from '../lib/city/Stats.svelte';
  import { sampleCity } from '../lib/sample';

  const city = sampleCity();
  let drawCalls = $state(0);
  const units = city.buildings.reduce((n, b) => n + b.units.length, 0);
</script>

<main class="h-screen w-screen">
  <Canvas>
    <City {city} />
    <Stats bind:calls={drawCalls} />
  </Canvas>
  <!-- Text summary for screen readers: the canvas itself is not readable. -->
  <p class="sr-only" data-testid="city-summary" data-draw-calls={drawCalls}>
    Sample city: {city.districts.length} districts, {city.buildings.length} buildings, {units} answer options. {city.legend.text}
  </p>
</main>
