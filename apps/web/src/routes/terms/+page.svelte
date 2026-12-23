<script lang="ts">
  import Page from '../../lib/legal/Page.svelte';
  import { SELLS } from '../../lib/plans/pro.svelte';
</script>

<Page title="Terms" date="2026-12-23" description="The rules for the use of Form City, in plain words.">
  <p>Adham Haitham makes Form City. When you use it, you agree to these rules.</p>

  <h2>What you may do</h2>
  <ul>
    <li>Use the app for free, for your school, your club, your research, or your work.</li>
    <li>Show, print, and publish the pictures, videos, and cities that you make. Your data and your results are yours.</li>
  </ul>

  <h2>What you may not do</h2>
  <ul>
    <li>Use the app to harm people, or to publish personal data of others without a right to do it.</li>
    <li>Attack the site, or sell a copy of it.</li>
  </ul>
  <p>The source code has its own licence, <a href="https://github.com/adhamhaithameid/form-city/blob/main/LICENSE" rel="external noopener">PolyForm Noncommercial 1.0.0</a>.</p>

  <h2>What we promise, and what we do not</h2>
  <p>We work hard to make the numbers right, and the table view shows each count. But the app comes as it is, with no guarantee. Keep your own copy of your survey. Check the numbers before a decision that matters.</p>
  <p>As far as the law allows, we do not pay for a loss that comes from the use of the app. Nothing here takes away a right that the law of your country gives you.</p>

  {#if SELLS}
    <h2>The Pro plan</h2>
    <p>Polar is the shop: it sells the plan, takes the payment, and handles the tax. A key works on three devices. You can stop at any time, and the plan then goes on to the end of the time that you paid for. If something is wrong, write to us within 14 days, and we give your money back.</p>
  {/if}

  <h2>Changes</h2>
  <p>We may change the app and these rules. The date at the top shows the last change.</p>

  <h2>Questions</h2>
  <p>Write in the <a href="https://github.com/adhamhaithameid/form-city/issues" rel="external noopener">public list of issues</a>.</p>
</Page>
