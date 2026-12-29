<script setup>
import SectionTitle from '../SectionTitle.vue'

const to = (tab) => ({ name: 'docket', params: { tab: tab === 'overview' ? undefined : tab } })
</script>

<template>
  <section class="dk-guide">
    <SectionTitle>How to use</SectionTitle>
    <p class="dk-lede">From first setup to a finished Discord application.</p>

    <ol class="dk-steps">
      <li class="surface">
        <h3>Set up once</h3>
        <p>
          In <RouterLink :to="to('settings')">Settings &amp; backup</RouterLink> your name, rank, company and specialties come from Discord; add only
          <b>In this company since</b>. Applications are signed with your Discord account and highest rank; if the Docket cannot tell whom to ping, it asks for
          the <b>Command designation</b>.
        </p>
        <p>
          <b>Your tables</b> holds your own tables (Draconis Medals, Irae, any other) and the post each links back to. For accolades you already hold, open the
          card once, tick <b>Earned</b> and paste its <b>Granted post link</b>; past medal months go into the Draconis Medal history.
        </p>
      </li>
      <li class="surface">
        <h3>Find and track</h3>
        <p>
          The tabs follow the Discord table of contents, the search finds every accolade and rank, and
          <RouterLink :to="to('overview')">What's next</RouterLink> shows what is under way, furthest along first.
        </p>
        <p>
          Open a card, tick each <b>operation</b> or <b>requirement</b> and paste its report link (a link ticks the row itself).
          <span class="dk-tag">Automatic</span> lines fill themselves from your rank or an earned accolade; time rules read the rank's <b>Held since</b>, your
          company date and your Draconis Medal history. Team accolades take <b>Team members</b>: pick members by name, guests stay as typed.
        </p>
      </li>
      <li class="surface">
        <h3>Runs: Irae, Mors &amp; co.</h3>
        <p>
          For accolades earned more than once: tick a run's operations, <b>Write post</b>, then <b>Save current run</b> (the first is saved when you tick
          <b>Earned</b>) to file it and clear the card. <b>Copy runs table</b> posts the full list.
        </p>
      </li>
      <li class="surface">
        <h3>Write the application</h3>
        <p>
          <b>Write application</b> at the bottom of the card gives the text for Discord. Once granted, tick the box in the header and paste the
          <b>Granted post link</b>; accolades that need this one then show it as <span class="dk-tag">Automatic</span>.
        </p>
      </li>
      <li class="surface">
        <h3>Ranks</h3>
        <p>
          <RouterLink :to="to('ranks')">Ranks</RouterLink> has a tab for the Battle Company (with Firedrake Veteran), each specialty and Command. Your Discord
          roles set the ranks you hold; set each one's <b>Held since</b>. <b>Write aspiration</b> builds the post for the next rank.
        </p>
      </li>
      <li class="surface">
        <h3>Draconis Medals</h3>
        <p>Count the month as you play. <b>Granted</b> moves it into your medal history; <b>Copy table</b> writes the post.</p>
      </li>
      <li class="surface">
        <h3>Show your honours</h3>
        <p>
          The rack wears a ribbon per earned honour, led by your rank and company (a Totalum stands for its class accolades); tap one to jump to its card.
          <b>Discord banner</b> makes a profile banner from it, and <b>Write my honours list</b> in Settings posts them as text.
        </p>
      </li>
      <li class="surface">
        <h3>Keep it safe</h3>
        <p>
          Your record saves to the server as you go, the same on every device. <b>Undo</b> or <kbd>Ctrl</kbd>+<kbd>Z</kbd> takes back any change;
          <b>Copy my backup</b> in Settings gives the whole record as text.
        </p>
      </li>
    </ol>

    <div class="dk-legend surface">
      <h3>Reading the cards</h3>
      <p><span class="dk-swatch" aria-hidden="true"></span> Grey medal: not started</p>
      <p><span class="dk-swatch is-prog" aria-hidden="true"></span> Green label: in progress</p>
      <p><span class="dk-swatch is-earned" aria-hidden="true"></span> Gold edge: earned</p>
      <p><span class="dk-verified">Verified</span> your Discord roles hold it</p>
    </div>
  </section>
</template>

<style scoped>
.dk-guide {
  display: grid;
  gap: 1rem;
  max-width: 56rem;
}
.dk-lede {
  margin: -0.4rem 0 0;
  color: var(--color-smoke);
}
.dk-steps {
  display: grid;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: step;
}
.dk-steps li {
  counter-increment: step;
  position: relative;
  display: grid;
  gap: 0.4rem;
  padding: 1rem 1.1rem 1rem 4.1rem;
  border-radius: var(--radius-md);
}
.dk-steps li::before {
  content: counter(step);
  position: absolute;
  left: 1.1rem;
  top: 0.9rem;
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--color-gold) 50%, transparent);
  font-family: var(--font-display);
  color: var(--color-gold);
  background: var(--color-obsidian);
}
h3 {
  margin: 0.25rem 0 0.1rem;
  font-family: var(--font-display);
  text-transform: uppercase;
  letter-spacing: 0.02em;
  color: var(--color-bone);
}
p {
  margin: 0;
  max-width: 72ch;
  line-height: 1.5;
  color: var(--color-pewter);
}
b {
  font-weight: 600;
  color: var(--color-bone);
}
a {
  color: var(--color-cobalt);
}
kbd {
  padding: 0 0.35rem;
  border: 1px solid var(--color-ash);
  border-bottom-width: 2px;
  border-radius: 3px;
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  color: var(--color-bone);
}
.dk-tag,
.dk-verified {
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-drake);
}
.dk-legend {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
  gap: 0.5rem 1.2rem;
  padding: 1rem 1.1rem;
  border-radius: var(--radius-md);
}
.dk-legend h3 {
  grid-column: 1 / -1;
}
.dk-legend p {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.dk-swatch {
  flex: none;
  width: 1.4rem;
  height: 1.4rem;
  border-radius: 50%;
  border: 1px solid var(--color-ash);
  background: var(--color-obsidian);
}
.dk-swatch.is-prog {
  border-color: var(--color-drake);
}
.dk-swatch.is-earned {
  border-color: var(--color-gold);
  background: color-mix(in srgb, var(--color-gold) 25%, var(--color-obsidian));
}
</style>
