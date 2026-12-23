<script lang="ts">
  import Page from '../../lib/legal/Page.svelte';
  import { SELLS } from '../../lib/plans/pro.svelte';
</script>

<Page title="Privacy" date="2026-12-23" description="What Form City does with your survey data: it stays on your device.">
  <p><strong>Your survey stays on your device.</strong> Form City reads your file in your browser. It has no server that gets your answers, and no account.</p>

  <h2>What stays on your device</h2>
  <ul>
    <li>Your files, the answers, and the cities that you save. They are in the storage of your browser.</li>
    <li>Your settings, such as the language and the graphics.</li>
    <li>Your Claude API key, only if you tick “Keep the key in this browser”.</li>
  </ul>
  <p>To delete a city, open “My cities”. To delete everything, clear the data of this site in your browser.</p>

  <h2>What leaves your device, and only when you ask</h2>
  <ul>
    <li><strong>A file that you share.</strong> You download it, and you send it yourself. The first choice holds only counts and shares.</li>
    <li><strong>Group with Claude.</strong> If you agree in the dialog, your browser sends one question and its written answers to Anthropic, with your own key. The app takes out emails, phone numbers, links, and @names first. The <a href="https://www.anthropic.com/legal/privacy" rel="external noopener">rules of Anthropic</a> apply to that text. “Sort by hand” does the same work and sends nothing.</li>
    {#if SELLS}<li><strong>A Pro key.</strong> If you use a key, your browser sends the key to Polar, the shop, to ask if it is good. It sends nothing about your surveys. Polar has its own <a href="https://polar.sh/legal/privacy" rel="external noopener">privacy rules</a> for what you give when you pay.</li>{/if}
  </ul>

  <h2>What our host sees</h2>
  <p>Cloudflare sends you the files of this website. Like each web host, it gets your IP address and the type of your browser for a short time, to deliver the page and to stop attacks. We do not use this to follow you.</p>

  <h2>Cookies, ads, and statistics</h2>
  <p>There are no cookies, no ads, and no trackers. If we turn on error reports or simple statistics later, they will hold no survey data and no names, they will respect the “Do Not Track” setting, and this page will say so first.</p>

  <h2>You and the people in your survey</h2>
  <p>You decide what you ask and what you share. If your answers hold personal data, the law may give duties to you. Share only the results when you can.</p>

  <h2>Questions</h2>
  <p>Write in the <a href="https://github.com/adhamhaithameid/form-city/issues" rel="external noopener">public list of issues</a>, and do not put real survey data there. For a security problem, use the <a href="https://github.com/adhamhaithameid/form-city/security/advisories/new" rel="external noopener">private report</a>.</p>
</Page>
