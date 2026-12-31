<script setup>
// Docket Settings: who the member is (for the posts), their company and roles, the
// honours list, the backup (copy and restore), and the self-check.
import { computed, ref } from 'vue'
import { CATS, NAVG } from '../../lib/docket/catalogue'
import { readBackup } from '../../lib/docket/backup'
import { useDocket } from '../../stores/docket'
import SectionTitle from '../SectionTitle.vue'
import DocketUrl from './DocketUrl.vue'
import { REPORTS } from '../../lib/docket/links'
import DocketHold from './DocketHold.vue'

const emit = defineEmits(['post'])
const docket = useDocket()
const me = computed(() => docket.record._me || {})
const COMPANIES = NAVG.find((g) => g[0] === 'Companies')[1].filter(([id]) => /^co[1-7]$/.test(id))

const setMe = (field, value) =>
  docket.edit('_me', (m) => {
    const v = typeof value === 'string' ? value.trim() : value
    if (v) m[field] = v
    else delete m[field]
  })
// back to what the Discord account says (stores/docket bindNitro sets it again after the change)
const forgetNitro = () =>
  docket.edit('_me', (m) => {
    delete m.nitroSaid
    delete m.nitro
  })
// the company is the Discord role's (stores/docket bindCompany), never chosen here
const company = computed(() => COMPANIES.find(([id]) => id === 'co' + docket.me?.company)?.[1] || '')
// Your tables: links to your own Discord posts; the post for the card each is set to links back with "Return to".
const tables = computed(() => me.value.tables || [])
const TABLE_FOR = CATS.map(([, title, secs]) => [title, secs.flatMap((x) => x[2]).map((a) => [a.k, a.n])])
const FOR_NAME = Object.fromEntries([['_dm', 'Draconis Medal application'], ...TABLE_FOR.flatMap(([, cards]) => cards)])
// each table folds to one line; the one just added stands open
const fresh = ref(-1)
const editTables = (fn) =>
  docket.edit('_me', (m) => {
    m.tables ||= [] // changed in place: a table typed in stays the one a Hold to remove began on
    fn(m.tables)
    if (!m.tables.length) delete m.tables
  })
const setTable = (i, field, value) =>
  editTables((ts) => {
    const v = value.trim()
    if (v) ts[i][field] = v
    else delete ts[i][field]
  })
const addTable = () => {
  fresh.value = tables.value.length
  editTables((ts) => ts.push({}))
}
const removeTable = (i) => {
  fresh.value = -1
  editTables((ts) => ts.splice(i, 1))
}

// The backup: the whole record as JSON, marked as the Docket's own (_docket); restoring one replaces the record.
const backup = ref('')
const backupMsg = ref('')
function restore(text, from = 'the backup') {
  const { record, error } = readBackup(text)
  const refused = docket.stale ? 'We couldn’t verify your Discord membership. Try importing again in a moment.' : 'This backup is too large to be saved.'
  if (error || !docket.replace(record)) {
    backupMsg.value = `${error || refused} Nothing changed.`
    return
  }
  backup.value = ''
  backupMsg.value = `Restored from ${from}. Undo puts your previous record back.`
}
async function fromFile(ev) {
  const f = ev.target.files[0]
  ev.target.value = ''
  if (!f) return
  try {
    restore(await f.text(), f.name)
  } catch {
    backupMsg.value = "Couldn't read that file."
  }
}
async function copyBackup() {
  const text = JSON.stringify({ ...docket.record, _docket: 1 })
  try {
    await navigator.clipboard.writeText(text)
    backupMsg.value = 'Backup copied.'
  } catch {
    backup.value = text
    backupMsg.value = 'Copy it from the box above.'
  }
}

const audit = computed(() => docket.engine.refAudit())
const honours = () =>
  emit('post', {
    title: 'Honours list',
    hint: 'Every accolade you have earned, by category.',
    texts: [docket.engine.honours()],
  })
</script>

<template>
  <div class="dk-set">
    <section class="surface dk-panel">
      <SectionTitle>You</SectionTitle>
      <!-- one row each: what it is | its value and what it does | where it comes from -->
      <dl class="dk-you">
        <div class="dk-row dk-company">
          <dt>Company</dt>
          <dd class="dk-val">
            <b>{{ company || 'No company role' }}</b>
            <small>Your company's tab is one of your own in the Overview.</small>
          </dd>
          <dd class="dk-src">Discord role</dd>
        </div>
        <div class="dk-row">
          <dt><label for="dk-co-since">In this company since</label></dt>
          <dd class="dk-val">
            <input id="dk-co-since" type="date" class="field-forge dk-date" :value="me.coSince || ''" @change="setMe('coSince', $event.target.value)" />
            <small>Ticks the requirements that ask how long you have served in your company.</small>
          </dd>
          <dd class="dk-src">Set by you</dd>
        </div>
        <!-- your own post in Rank Aspirations & Accolades, where applications and posts go (user, 2026-12-22) -->
        <div class="dk-row">
          <dt><label for="dk-thread">Your thread</label></dt>
          <dd class="dk-val">
            <DocketUrl id="dk-thread" :value="me.thread || ''" placeholder="Discord link to your own post" @change="setMe('thread', $event)" />
            <small
              >Your own post in <a :href="REPORTS.own[2]" target="_blank" rel="noopener">{{ REPORTS.own[0] }} ↗</a>, where your applications and posts go. The
              hint under Write links to it.</small
            >
          </dd>
          <dd class="dk-src">Set by you</dd>
        </div>
        <div class="dk-row dk-dw">
          <dt>Deathwatch</dt>
          <dd class="dk-val">
            <b>{{ me.dw ? 'Currently serving' : 'Not serving' }}</b>
            <small>While you serve, the Deathwatch is one of your own tabs in the Overview.</small>
          </dd>
          <dd class="dk-src">Deathwatch Deployment or Command role</dd>
        </div>
        <div class="dk-row dk-nitro">
          <dt>Discord Nitro</dt>
          <dd class="dk-val">
            <b>{{ me.nitro ? 'Yes · 4,000 characters per message' : 'No · 2,000 characters per message' }}</b>
            <small>A longer post is offered split into messages that fit.</small>
          </dd>
          <dd v-if="me.nitroSaid" class="dk-src">
            Set by you ·
            <button type="button" class="dk-linkbtn" @click="forgetNitro">Use my Discord account</button>
          </dd>
          <dd v-else class="dk-src">Discord account, at sign-in</dd>
        </div>
        <div class="dk-row dk-other">
          <dt>Emoji Plus</dt>
          <dd class="dk-val">
            <label class="dk-other-check">
              <input type="checkbox" :checked="!!me.otherEmoji" @change="setMe('otherEmoji', $event.target.checked)" />
              <b>{{ me.otherEmoji ? 'Used in your posts' : 'Left out of your posts' }}</b>
            </label>
            <small>
              The emoji of maps, modes, difficulties, items and enemies come from another Discord server: only its members can send them (with Nitro). Where we
              have one of our own, your posts always use ours; the rest only when this is on.
            </small>
          </dd>
          <dd class="dk-src">Set by you</dd>
        </div>
      </dl>
    </section>

    <section class="surface dk-panel">
      <SectionTitle>Your tables</SectionTitle>
      <p class="dk-text">
        Links to your own tables in Discord, such as your Draconis Medal table or an Irae tracker. The post for the card you pick links back to it with “Return
        to [name](link)”.
      </p>
      <details v-for="(t, i) in tables" :key="i" class="dk-table" data-by-place :open="i === fresh">
        <summary>
          <b>{{ t.n || `Table ${i + 1}` }}</b>
          ·
          <span>{{ FOR_NAME[t.for] || 'No post chosen' }}</span>
          <template v-if="!t.u">
            ·
            <span class="dk-warn">No link yet</span>
          </template>
        </summary>
        <div class="dk-table-body" role="group" :aria-label="t.n || `Table ${i + 1}`">
          <label class="dk-field">
            <span>Name</span>
            <input class="field-forge" :value="t.n || ''" placeholder="Draconis Medal Table" @change="setTable(i, 'n', $event.target.value)" />
          </label>
          <label class="dk-field">
            <span>Link</span>
            <DocketUrl :value="t.u || ''" placeholder="Discord message link" @change="setTable(i, 'u', $event)" />
          </label>
          <label class="dk-field">
            <span>For</span>
            <select class="field-forge" :value="t.for || ''" @change="setTable(i, 'for', $event.target.value)">
              <option value="">Choose a post</option>
              <option value="_dm">Draconis Medal application</option>
              <optgroup v-for="[title, cards] in TABLE_FOR" :key="title" :label="title">
                <option v-for="[k, n] in cards" :key="k" :value="k">{{ n }}</option>
              </optgroup>
            </select>
          </label>
          <DocketHold :of="t" :aria-label="`Hold to remove ${t.n || 'this table'}`" @done="removeTable(i)">Hold to remove</DocketHold>
        </div>
      </details>
      <div class="dk-actions">
        <button type="button" class="btn-drake btn-sm" @click="addTable">Add table</button>
      </div>
    </section>

    <section class="surface dk-panel">
      <SectionTitle>Your posts</SectionTitle>
      <p class="dk-text">Your honours as one Discord post.</p>
      <div class="dk-actions">
        <button type="button" class="btn-ember btn-md" aria-haspopup="dialog" @click="honours">Write my honours list</button>
      </div>
    </section>

    <section class="surface dk-panel">
      <SectionTitle>Backup</SectionTitle>
      <p class="dk-text">
        <b>Copy my backup</b> gives your whole record as text, worth keeping now and then. To restore one, paste it here (or load the file): it replaces this
        record; Undo puts it back.
      </p>
      <textarea v-model="backup" class="field-forge dk-area" rows="4" aria-label="Docket backup"></textarea>
      <div class="dk-actions">
        <button type="button" class="btn-drake btn-md" :disabled="!backup.trim()" @click="restore(backup)">Restore backup</button>
        <label class="btn-ghost btn-md dk-file"> Load a file <input type="file" accept=".json,.txt,application/json,text/plain" @change="fromFile" /> </label>
        <button type="button" class="btn-ghost btn-md" @click="copyBackup">Copy my backup</button>
      </div>
      <p v-if="backupMsg" class="dk-msg" role="status">{{ backupMsg }}</p>
    </section>

    <section class="surface dk-panel">
      <SectionTitle>Self-check</SectionTitle>
      <p v-if="!audit.out.length" class="dk-text">All {{ audit.n }} automatic requirements point at real cards and tick consistently.</p>
      <template v-else>
        <p class="dk-text">{{ audit.out.length }} of {{ audit.n }} automatic requirements need a look:</p>
        <ul class="dk-audit">
          <li v-for="line in audit.out" :key="line">{{ line }}</li>
        </ul>
      </template>
    </section>
  </div>
</template>

<style scoped>
.dk-set {
  display: grid;
  gap: 1rem;
}
.dk-panel {
  display: grid;
  gap: 0.8rem;
  padding: 1rem 1.2rem 1.2rem;
  border-radius: var(--radius-md);
}
.dk-table {
  border-bottom: 1px solid var(--color-ash);
}
.dk-table > summary {
  cursor: pointer;
  min-height: var(--tap);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem 0.5rem;
  list-style: none;
  color: var(--color-pewter);
  font-size: var(--text-sm);
}
.dk-table > summary::-webkit-details-marker {
  display: none;
}
/* a drawn chevron, as the card's folds have: points right, turns down when open */
.dk-table > summary::before {
  content: '';
  flex: none;
  width: 0.4rem;
  height: 0.4rem;
  margin: 0 0.1rem 0 0.15rem;
  border-right: 1.5px solid var(--color-drake);
  border-bottom: 1.5px solid var(--color-drake);
  transform: rotate(-45deg);
  transition: transform var(--dur-state) var(--ease-forge);
}
.dk-table[open] > summary::before {
  transform: rotate(45deg);
}
.dk-table > summary b {
  color: var(--color-bone);
  font-size: var(--text-base);
}
.dk-warn {
  color: var(--color-averland);
}
.dk-table-body {
  display: grid;
  align-items: end;
  gap: 0.6rem;
  padding: 0 0 0.8rem;
}
.dk-table-body > *,
.dk-table input,
.dk-table select {
  min-width: 0;
}
.dk-table input,
.dk-table select {
  width: 100%;
}
@media (min-width: 900px) {
  .dk-table-body {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr) minmax(0, 1.2fr) auto;
  }
}
.dk-field {
  display: grid;
  gap: 0.35rem;
  font-size: var(--text-sm);
  color: var(--color-smoke);
}
.dk-field input,
.dk-field select {
  font-size: max(16px, var(--text-base));
}
.dk-you {
  margin: 0;
}
.dk-row {
  display: grid;
  grid-template-columns: 12rem minmax(0, 1fr) 13rem;
  align-items: baseline;
  gap: 0.4rem 1.2rem;
  padding: 0.75rem 0;
  border-top: 1px solid var(--color-ash);
}
.dk-row:first-child {
  border-top: 0;
  padding-top: 0.25rem;
}
.dk-row dt {
  font-size: var(--text-sm);
  color: var(--color-smoke);
}
.dk-row dd {
  margin: 0;
}
.dk-val {
  display: grid;
  gap: 0.25rem;
  justify-items: start;
}
.dk-val b {
  color: var(--color-bone);
  font-size: var(--text-base);
}
.dk-val small {
  color: var(--color-faint);
  font-size: var(--text-sm);
}
.dk-other-check {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.75rem; /* a tap target on a phone */
  cursor: pointer;
}
.dk-other-check input {
  width: 1.1rem;
  height: 1.1rem;
  accent-color: var(--color-drake);
}
.dk-date {
  width: 12rem;
  max-width: 100%;
  font-size: max(16px, var(--text-base));
}
.dk-src {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  letter-spacing: 0.08em;
  color: var(--color-faint);
  text-align: right;
}
@media (max-width: 700px) {
  .dk-row {
    grid-template-columns: 1fr;
  }
  .dk-src {
    text-align: left;
  }
}
.dk-linkbtn {
  padding: 0;
  background: none;
  border: 0;
  font: inherit;
  color: var(--color-cobalt);
  text-decoration: underline;
  cursor: pointer;
}
.dk-text {
  margin: 0;
  color: var(--color-pewter);
  font-size: var(--text-md);
}
.dk-area {
  width: 100%;
  font-family: var(--font-mono);
  font-size: max(16px, var(--text-sm));
}
.dk-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.dk-file {
  position: relative;
  cursor: pointer;
}
.dk-file input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.dk-msg {
  margin: 0;
  color: var(--color-drake);
  font-size: var(--text-sm);
}
.dk-audit {
  margin: 0;
  padding-left: 1.2rem;
  color: var(--color-averland);
  font-size: var(--text-sm);
}
</style>
