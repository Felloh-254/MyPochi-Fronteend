<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { api, API_BASE_URL } from '../services/api'
import { phoneSms, isAndroidApp } from '../native/mpesaSms'
import { APK_URL } from '../utils/androidApp'
import { useAccountsStore } from '../stores/accounts'
import { useUiStore } from '../stores/ui'
import ErrorAlert from '../components/ErrorAlert.vue'
import { useErrorHandler } from '../utils/useErrorHandler'

const DEVICE_KEY = 'mypochi_device_id'

const accountsStore = useAccountsStore()
const ui = useUiStore()
const { errors, addError, dismissError } = useErrorHandler()

const native = isAndroidApp()
const status = ref(null)
const devices = ref([])
const busy = ref('')
const accountId = ref(null)
const phoneName = ref('My phone')
const range = ref('30')
const customFrom = ref('')
const backfillResult = ref(null)
// Dual-SIM: the SIM lines M-Pesa messages arrive on (see SimLines.java).
const lineInfo = ref({ multi: false, lines: [] })
let timer = null

const mpesaAccounts = computed(() => accountsStore.mpesaAccounts)
const connected = computed(() => status.value?.configured)
const thisDeviceId = computed(() => Number(localStorage.getItem(DEVICE_KEY)) || null)
const permission = computed(() => status.value?.permission || 'prompt')
const deviceAccountId = computed(() => devices.value.find((d) => d.id === thisDeviceId.value)?.account_id)
// Shown only on phones with more than one line, or once a choice was made.
const showLines = computed(() => {
  const lines = lineInfo.value.lines || []
  return lines.length > 1 || (status.value?.held || 0) > 0 || lines.some((l) => l.choice !== 'unset')
})

async function refresh() {
  try {
    status.value = await phoneSms.status()
  } catch {
    status.value = null
  }
}

async function loadLines() {
  if (!native || !connected.value) return
  try {
    const info = await phoneSms.lines()
    // Link lines to the account with the SIM's number before showing them.
    if (await phoneSms.autoLinkLines(mpesaAccounts.value, info).catch(() => 0)) {
      lineInfo.value = await phoneSms.lines()
      await refresh()
    } else {
      lineInfo.value = info
    }
  } catch {
    // older app build without dual-SIM support
  }
}

// A new line or held messages show up through the status poll.
// Accounts are in the list too, so lines link once accounts have loaded.
watch(() => [connected.value, status.value?.held, status.value?.multiLine, mpesaAccounts.value.length], loadLines)

function lineValue(line) {
  if (line.choice === 'ignore') return 'ignore'
  return line.choice === 'account' ? String(line.accountId) : ''
}

async function chooseLine(line, event) {
  const value = event.target.value
  if (value === 'ignore' && !confirm(`Stop recording M-Pesa messages from ${line.label}? Its messages waiting on this phone will be deleted.`)) {
    event.target.value = lineValue(line) // put the menu back
    return
  }
  busy.value = 'line'
  try {
    await phoneSms.chooseLine(line.subId, value || null)
    await Promise.all([refresh(), loadLines()])
  } catch (e) {
    addError(e.message || 'Could not save the choice for this SIM.')
  } finally {
    busy.value = ''
  }
}

function sampleText(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim()
  return t.length > 120 ? `${t.slice(0, 120)}…` : t
}

async function loadDevices() {
  try {
    devices.value = await api.getDevices()
  } catch (e) {
    addError(e.message || 'Could not load connected phones.')
  }
}

onMounted(async () => {
  await Promise.allSettled([accountsStore.fetch(), loadDevices(), refresh()])
  if (mpesaAccounts.value.length === 1) accountId.value = mpesaAccounts.value[0].id
  if (native) timer = setInterval(refresh, 4000)
})
onBeforeUnmount(() => clearInterval(timer))

async function allow() {
  busy.value = 'permission'
  try {
    await phoneSms.requestPermission()
    await refresh()
  } catch (e) {
    addError(e.message || 'Could not ask for permission.')
  } finally {
    busy.value = ''
  }
}

async function connect() {
  if (!accountId.value) return addError('Choose your M-Pesa account first.')
  busy.value = 'connect'
  try {
    const reg = await api.registerDevice({ name: phoneName.value.trim() || 'My phone', account_id: accountId.value })
    try {
      await phoneSms.configure(API_BASE_URL, reg.token)
    } catch (e) {
      // Don't leave an unusable registration behind.
      await api.revokeDevice(reg.device.id).catch(() => {})
      throw e
    }
    localStorage.setItem(DEVICE_KEY, String(reg.device.id))
    await Promise.all([refresh(), loadDevices()])
    ui.showToast('Phone connected. New M-Pesa messages will sync automatically.')
  } catch (e) {
    addError(e.message || 'Could not connect this phone.')
  } finally {
    busy.value = ''
  }
}

function rangeStart() {
  const now = new Date()
  if (range.value === 'month') return new Date(now.getFullYear(), now.getMonth(), 1)
  if (range.value === 'custom') return customFrom.value ? new Date(`${customFrom.value}T00:00:00`) : null
  return new Date(Date.now() - Number(range.value) * 86400000)
}

async function backfill() {
  const from = rangeStart()
  if (!from) return addError('Pick the date to start from.')
  busy.value = 'backfill'
  backfillResult.value = null
  try {
    backfillResult.value = await phoneSms.backfill(from)
    await Promise.all([refresh(), loadLines()])
  } catch (e) {
    addError(e.message || 'Could not read past messages.')
  } finally {
    busy.value = ''
  }
}

async function syncNow() {
  await phoneSms.syncNow()
  await refresh()
}

async function disconnectThisPhone() {
  if (!confirm('Stop syncing on this phone? Messages not yet synced will be deleted from the phone.')) return
  busy.value = 'disconnect'
  try {
    if (thisDeviceId.value) await api.revokeDevice(thisDeviceId.value).catch(() => {})
    await phoneSms.disconnect()
    localStorage.removeItem(DEVICE_KEY)
    await Promise.all([refresh(), loadDevices()])
  } finally {
    busy.value = ''
  }
}

async function revoke(d) {
  if (!confirm(`Disconnect “${d.name}”? It will stop sending M-Pesa messages.`)) return
  try {
    await api.revokeDevice(d.id)
    if (d.id === thisDeviceId.value && native) {
      await phoneSms.disconnect()
      localStorage.removeItem(DEVICE_KEY)
      await refresh()
    }
    await loadDevices()
  } catch (e) {
    addError(e.message || 'Could not disconnect.')
  }
}

function when(ms) {
  if (!ms) return 'never'
  return new Date(ms).toLocaleString('en-KE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}
function accountName(id) {
  return accountsStore.items.find((a) => a.id === id)?.name || '—'
}
</script>

<template>
  <div class="view">
    <ErrorAlert v-for="error in errors" :key="error.id" :message="error.message" :type="error.type" @dismiss="dismissError(error.id)" />

    <div class="section-head">
      <div>
        <h2>Phone sync</h2>
        <p>Record M-Pesa transactions automatically from the messages on your Android phone.</p>
      </div>
    </div>

    <!-- What is read, before any permission is asked -->
    <section class="card explain content-enter">
      <h3>What MyPochi reads</h3>
      <ul>
        <li><strong>Only messages from “MPESA”.</strong> Messages from people, banks or anyone else are never opened, stored or sent.</li>
        <li><strong>New messages</strong> as they arrive (“Receive SMS” permission) and, if you choose, <strong>past messages</strong> from a date you pick (“Read SMS” permission).</li>
        <li>The text goes to your MyPochi account, is turned into a transaction, and is then discarded. It is not kept on the server.</li>
        <li>If you’re offline, messages wait on the phone and sync when you’re back online.</li>
        <li>You can disconnect at any time. That stops syncing and deletes anything waiting on the phone.</li>
      </ul>
    </section>

    <!-- Browser: explain where this works -->
    <section v-if="!native" class="card content-enter">
      <h3>Use the Android app for this</h3>
      <p class="hint">
        Browsers can’t read SMS. Install the MyPochi Android app on your phone and open this page there.
        Until then you can paste messages in the <router-link to="/inbox">M-Pesa inbox</router-link>.
      </p>
      <a class="btn btn-primary download" :href="APK_URL" download>Download the Android app (APK)</a>
      <p class="hint">
        Not on your phone? Open <strong>Phone sync</strong> on the phone and tap the button there.
        Android will warn that the app is from an unknown source; choose to install anyway.
      </p>
    </section>

    <!-- Android: setup steps -->
    <template v-else>
      <section v-if="!connected" class="card steps content-enter">
        <div class="step" :class="{ done: mpesaAccounts.length }">
          <span class="num">1</span>
          <div>
            <h4>Your M-Pesa account</h4>
            <p v-if="!mpesaAccounts.length" class="hint">
              Add a Mobile money → M-Pesa account with today’s balance first.
              <router-link to="/accounts">Go to accounts</router-link>
            </p>
            <select v-else v-model.number="accountId" aria-label="M-Pesa account">
              <option :value="null" disabled>Choose the account</option>
              <option v-for="a in mpesaAccounts" :key="a.id" :value="a.id">{{ a.name }}</option>
            </select>
          </div>
        </div>

        <div class="step" :class="{ done: permission === 'granted' }">
          <span class="num">2</span>
          <div>
            <h4>Allow SMS access</h4>
            <p class="hint">Android will ask to let MyPochi “send and view SMS messages”. MyPochi never sends SMS; Android groups the permissions under that name.</p>
            <p class="hint">
              If Android says <strong>“Restricted setting”</strong>: open Settings → Apps → MyPochi, tap ⋮ (top right) →
              <strong>Allow restricted settings</strong>, then come back and tap the button again.
            </p>
            <button v-if="permission !== 'granted'" class="btn btn-primary" :disabled="busy === 'permission'" @click="allow">
              {{ busy === 'permission' ? 'Waiting…' : 'Allow SMS access' }}
            </button>
            <p v-if="permission === 'denied'" class="warn">
              Permission was refused. Open Android Settings → Apps → MyPochi → Permissions → SMS → Allow, then come back.
            </p>
            <p v-if="permission === 'granted'" class="ok">✓ Allowed</p>
          </div>
        </div>

        <div class="step">
          <span class="num">3</span>
          <div>
            <h4>Connect this phone</h4>
            <div class="row">
              <input v-model="phoneName" maxlength="80" aria-label="Phone name" placeholder="Phone name" />
              <button class="btn btn-primary" :disabled="busy === 'connect' || permission !== 'granted' || !accountId" @click="connect">
                {{ busy === 'connect' ? 'Connecting…' : 'Connect' }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section v-else class="card status content-enter">
        <div class="status-head">
          <h3>✓ This phone is syncing</h3>
          <button class="btn btn-ghost small" @click="syncNow">Sync now</button>
        </div>
        <dl>
          <div><dt>Waiting to sync</dt><dd>{{ status.queued }}</dd></div>
          <div><dt>Couldn’t read</dt><dd><router-link to="/inbox">{{ status.review }}</router-link></dd></div>
          <div><dt>Last synced</dt><dd>{{ when(status.lastSyncAt) }}</dd></div>
        </dl>
        <p v-if="status.lastError" class="warn">{{ status.lastError }}</p>
        <p v-if="permission !== 'granted'" class="warn">
          SMS permission is off, so new messages are not captured.
          <button class="btn btn-ghost small" @click="allow">Allow again</button>
        </p>

        <div v-if="showLines" class="lines">
          <h4>SIM lines</h4>
          <p class="hint">
            This phone gets M-Pesa messages on more than one SIM. Choose the MyPochi account for each line so their
            balances stay separate.
          </p>
          <p v-if="status.held" class="warn">
            {{ status.held }} message{{ status.held === 1 ? ' is' : 's are' }} waiting on this phone until you choose an
            account for {{ status.held === 1 ? 'its' : 'their' }} SIM.
          </p>
          <ul>
            <li v-for="line in lineInfo.lines" :key="line.subId">
              <div class="line-head">
                <strong>{{ line.label }}</strong>
                <span v-if="line.number" class="number">{{ line.number }}</span>
                <span v-if="line.held" class="tag waiting">{{ line.held }} waiting</span>
              </div>
              <p v-if="line.sample" class="sample">
                Latest: “{{ sampleText(line.sample) }}” <span>· {{ when(line.sampleAt) }}</span>
              </p>
              <select
                :value="lineValue(line)"
                :disabled="busy === 'line'"
                :aria-label="`Account for ${line.label}`"
                @change="chooseLine(line, $event)"
              >
                <option value="">
                  {{ lineInfo.multi ? 'Choose an account…' : `Same as this phone (${accountName(deviceAccountId)})` }}
                </option>
                <option v-for="a in mpesaAccounts" :key="a.id" :value="String(a.id)">{{ a.name }}</option>
                <option value="ignore">Don’t record this line</option>
              </select>
            </li>
          </ul>
          <p v-if="mpesaAccounts.length < 2" class="hint">
            Each line needs its own M-Pesa account.
            <router-link to="/accounts">Add another M-Pesa account</router-link> with that line’s balance.
          </p>
        </div>

        <h4>Import past messages</h4>
        <p class="hint">Optional. Already-recorded transactions are skipped automatically, so it is safe to repeat.</p>
        <div class="row wrap">
          <select v-model="range" aria-label="How far back">
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="month">Since the 1st of this month</option>
            <option value="90">Last 3 months</option>
            <option value="custom">From a date…</option>
          </select>
          <input v-if="range === 'custom'" v-model="customFrom" type="date" :max="new Date().toISOString().slice(0, 10)" aria-label="Start date" />
          <button class="btn btn-primary" :disabled="busy === 'backfill'" @click="backfill">
            {{ busy === 'backfill' ? 'Reading…' : 'Import' }}
          </button>
        </div>
        <p v-if="backfillResult" class="ok">
          Found {{ backfillResult.found }} M-Pesa messages; {{ backfillResult.added }} queued to sync.
          They are recorded automatically, and your balance will match M-Pesa when they are done.
        </p>

        <details class="tips">
          <summary>Messages not syncing in the background?</summary>
          <p class="hint">
            Some phones (Tecno, Infinix, Itel, Xiaomi, Oppo) stop apps in the background. In Android Settings → Apps → MyPochi,
            allow <strong>Autostart</strong> and set <strong>Battery</strong> to “No restrictions”.
          </p>
        </details>

        <button class="btn btn-ghost danger" :disabled="busy === 'disconnect'" @click="disconnectThisPhone">Disconnect this phone</button>
      </section>
    </template>

    <section class="card content-enter">
      <h3>Connected phones</h3>
      <p v-if="!devices.length" class="hint">No phones connected yet.</p>
      <ul class="devices">
        <li v-for="d in devices" :key="d.id">
          <div>
            <strong>{{ d.name }}</strong>
            <span v-if="d.id === thisDeviceId" class="tag">this phone</span>
            <div class="hint">
              {{ accountName(d.account_id) }} · last seen {{ d.last_seen_at ? when(Date.parse(d.last_seen_at)) : 'never' }}
            </div>
          </div>
          <button class="btn btn-ghost small" @click="revoke(d)">Disconnect</button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.view {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 760px;
}
h3 {
  font-size: 15px;
  margin: 0 0 8px;
}
h4 {
  font-size: 14px;
  margin: 0 0 4px;
}
.explain ul {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-soft);
}
.explain li + li {
  margin-top: 4px;
}
.hint {
  font-size: 12.5px;
  color: var(--text-soft);
  margin: 4px 0 8px;
}
.download {
  display: inline-block;
  margin: 4px 0;
  text-decoration: none;
}
.hint a,
.ok a {
  color: var(--violet);
}
.warn {
  font-size: 12.5px;
  color: var(--danger-ink);
  margin: 8px 0;
}
.ok {
  font-size: 12.5px;
  color: var(--success-ink);
  margin: 8px 0;
}
.steps {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.step {
  display: flex;
  gap: 14px;
}
.num {
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 700;
  background: var(--surface-2);
  border: 1px solid var(--line);
}
.step.done .num {
  background: var(--mint);
  border-color: var(--mint);
  color: #fff;
}
.step > div {
  flex: 1;
  min-width: 0;
}
.row {
  display: flex;
  gap: 8px;
  align-items: center;
}
.row.wrap {
  flex-wrap: wrap;
}
.row input,
.row select,
.step select {
  flex: 1;
  min-width: 0;
  padding: 9px 11px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--card);
  color: var(--text);
  font: inherit;
  font-size: 13.5px;
}
.status-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
dl {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin: 8px 0 14px;
}
dt {
  font-size: 11.5px;
  color: var(--text-soft);
}
dd {
  margin: 2px 0 0;
  font-weight: 700;
  font-size: 15px;
}
.tips {
  margin: 12px 0;
  font-size: 13px;
}
.tips summary {
  cursor: pointer;
  color: var(--violet);
}
.btn.small {
  padding: 4px 10px;
  font-size: 12px;
}
.danger {
  color: var(--danger-ink);
}
.devices {
  list-style: none;
  padding: 0;
  margin: 0;
}
.devices li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}
.devices li:last-child {
  border-bottom: none;
}
.lines {
  margin: 4px 0 16px;
}
.lines ul {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.lines li {
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
}
.line-head {
  display: flex;
  align-items: center;
}
.number {
  margin-left: 8px;
  font-size: 12px;
  color: var(--text-soft);
}
.sample {
  font-size: 12px;
  color: var(--text-soft);
  margin: 4px 0 8px;
  overflow-wrap: anywhere;
}
.sample span {
  white-space: nowrap;
}
.lines select {
  width: 100%;
  padding: 9px 11px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--card);
  color: var(--text);
  font: inherit;
  font-size: 13.5px;
}
.tag.waiting {
  background: var(--rose-soft);
  color: var(--danger-ink);
}
.tag {
  margin-left: 6px;
  font-size: 10.5px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--mint-soft);
  color: var(--success-ink);
}
@media (max-width: 480px) {
  dl {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
