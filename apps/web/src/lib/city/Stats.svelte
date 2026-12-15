<script lang="ts">
  import { useTask, useThrelte } from '@threlte/core';

  let { calls = $bindable(0), frames = $bindable(0) }: { calls?: number; frames?: number } = $props();
  const { renderer } = useThrelte();
  // Reads the last frame. autoInvalidate off: this must not keep the render loop running.
  useTask(
    () => {
      calls = renderer.info.render.calls;
      frames = renderer.info.render.frame; // frames drawn so far: tests use it to prove an idle page is idle
    },
    { autoInvalidate: false }
  );
</script>
