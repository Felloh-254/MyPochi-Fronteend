<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../services/api'
import { useAccountsStore } from '../stores/accounts'
import { useTransactionsStore } from '../stores/transactions'
import { useAuthStore } from '../stores/auth'
import { useUiStore } from '../stores/ui'
import ErrorAlert from '../components/ErrorAlert.vue'
import { useErrorHandler } from '../utils/useErrorHandler'
import { formatCurrency } from '../utils/format'
import { COLLECTION_METHODS, METHOD_LABELS, PLEDGE_STATUS, formatPhone, howToGive } from '../utils/fundraiser'

const route = useRoute()
const router = useRouter()
const accountsStore = useAccountsStore()
const transactionsStore = useTransactionsStore()
const auth = useAuthStore()
const ui = useUiStore()
const { errors, addError, dismissError } = useErrorHandler()

const id = computed(() => Number(route.params.id))
const data = ref(null)
const loading = ref(true)
const busy = ref('')
const tab = ref('contributions')

const fund = computed(() => data.value?.fundraiser)
const stats = computed(() => fund.value?.stats || {})
const isOrganizer = computed(() => fund.value?.role === 'organizer')
const pledges = computed(() => data.value?.pledges || [])
const pct = computed(() => Math.min(100, stats.value.percent_of_target || 0))
const spentPct = computed(() => (stats.value.raised ? Math.min(100, (stats.value.spent / stats.value.raised) * 100) : 0))

async function load() {
  loading.value = true
  try {
    data.value = await api.getFundraiser(id.value)
    resetSettings()
  } catch (e) {
    if (e.status === 404) router.replace('/fundraisers')
    addError(e.message || 'Could not load this fundraiser.')
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  load()
  accountsStore.fetch().catch(() => {})
})
watch(id, load)

// Runs an API call that returns the updated fundraiser detail.
async function run(key, fn, ok) {
  busy.value = key
  try {
    const res = await fn()
    if (res?.fundraiser) data.value = res
    if (ok) ui.showToast(ok)
    return true
  } catch (e) {
    addError(e.message || 'Something went wrong.')
    return false
  } finally {
    busy.value = ''
  }
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    ui.showToast('Copied')
  } catch {
    // clipboard not available
  }
}

// ---- contributions ----
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
const cForm = reactive({ open: false, amount: null, contributor_name: '', phone: '', method: 'mpesa', mpesa_code: '', date: today(), pledge_id: 0 })
function openContribution(pledge = null) {
  Object.assign(cForm, { open: true, amount: null, contributor_name: pledge?.name || '', phone: pledge?.phone ? formatPhone(pledge.phone) : '', method: 'mpesa', mpesa_code: '', date: today(), pledge_id: pledge?.id || 0 })
  tab.value = 'contributions'
}
async function saveContribution() {
  const payload = { ...cForm, amount: Number(cForm.amount) }
  delete payload.open
  if (payload.method !== 'mpesa') payload.mpesa_code = ''
  if (await run('contribution', () => api.addContribution(id.value, payload), 'Contribution recorded')) cForm.open = false
}
function removeContribution(c) {
  if (!confirm(`Remove ${formatCurrency(c.amount)} from ${c.contributor_name || 'this contributor'}?`)) return
  run(`c${c.id}`, () => api.deleteContribution(id.value, c.id), 'Removed')
}
function match(c, pledgeId) {
  run(`m${c.id}`, () => api.matchContribution(id.value, c.id, Number(pledgeId)), pledgeId ? 'Matched to pledge' : 'Unmatched')
}

// ---- move personal M-Pesa transactions in ----
const moveOpen = ref('')
const movable = computed(() => {
  const type = moveOpen.value === 'expense' ? 'expense' : 'income'
  return transactionsStore.sorted.filter((t) => t.type === type && t.source === 'sms').slice(0, 30)
})
async function openMove(kind) {
  moveOpen.value = moveOpen.value === kind ? '' : kind
  if (moveOpen.value && !transactionsStore.items.length) await transactionsStore.fetch().catch(() => {})
}
async function move(t) {
  const ok = await run(`mv${t.id}`, () => api.moveToFundraiser(id.value, t.id), 'Moved into the fundraiser')
  if (ok) {
    transactionsStore.items = transactionsStore.items.filter((x) => x.id !== t.id)
    accountsStore.fetch().catch(() => {})
  }
}

// ---- pledges ----
const pForm = reactive({ open: false, editing: 0, name: '', phone: '', amount: null, note: '' })
function openPledge(p = null) {
  Object.assign(pForm, { open: true, editing: p?.id || 0, name: p?.name || '', phone: p?.phone ? formatPhone(p.phone) : '', amount: p?.amount || null, note: p?.note || '' })
}
async function savePledge() {
  const payload = { name: pForm.name, phone: pForm.phone, amount: Number(pForm.amount), note: pForm.note }
  const call = pForm.editing ? () => api.updatePledge(id.value, pForm.editing, payload) : () => api.addPledge(id.value, payload)
  if (await run('pledge', call, pForm.editing ? 'Pledge updated' : 'Pledge added')) pForm.open = false
}
function removePledge(p) {
  if (!confirm(`Delete ${p.name}'s pledge? Their payments stay recorded but become unmatched.`)) return
  run(`p${p.id}`, () => api.deletePledge(id.value, p.id), 'Pledge deleted')
}
const pledgeFilter = ref('all')
const shownPledges = computed(() => (pledgeFilter.value === 'all' ? pledges.value : pledges.value.filter((p) => p.status === pledgeFilter.value)))

// ---- expenses ----
const eForm = reactive({ open: false, description: '', amount: null, fee: null, paid_to: '', spent_on: today(), mpesa_code: '', receipt_url: '', notes: '' })
function openExpense() {
  Object.assign(eForm, { open: true, description: '', amount: null, fee: null, paid_to: '', spent_on: today(), mpesa_code: '', receipt_url: '', notes: '' })
}
async function saveExpense() {
  const payload = { ...eForm, amount: Number(eForm.amount), fee: Number(eForm.fee) || 0 }
  delete payload.open
  if (await run('expense', () => api.addFundExpense(id.value, payload), 'Expense recorded')) eForm.open = false
}
function removeExpense(e) {
  if (!confirm(`Remove the expense "${e.description}"?`)) return
  run(`e${e.id}`, () => api.deleteFundExpense(id.value, e.id), 'Removed')
}

// ---- settings & team ----
const sForm = reactive({})
function resetSettings() {
  const f = fund.value
  if (!f) return
  Object.assign(sForm, {
    title: f.title, description: f.description, target_amount: f.target_amount, deadline: f.deadline || '',
    collection_method: f.collection_method, collection_number: f.collection_number, collection_account: f.collection_account,
    held_in_account_id: f.held_in_account_id || 0, sms_capture: f.sms_capture, status: f.status,
  })
}
const sMethod = computed(() => COLLECTION_METHODS.find((m) => m.value === sForm.collection_method))
function saveSettings(extra = {}) {
  const payload = { ...sForm, ...extra, target_amount: Number(sForm.target_amount), held_in_account_id: sForm.held_in_account_id || -1 }
  return run('settings', () => api.updateFundraiser(id.value, payload), 'Saved')
}
function toggleStatus() {
  const next = fund.value.status === 'active' ? 'closed' : 'active'
  if (next === 'closed' && !confirm('Close this fundraiser? Records stay, and you can reopen it.')) return
  sForm.status = next
  saveSettings()
}
const memberEmail = ref('')
async function addMember() {
  busy.value = 'member'
  try {
    data.value.members = await api.addFundMember(id.value, { email: memberEmail.value, role: 'treasurer' })
    memberEmail.value = ''
    ui.showToast('Treasurer added')
  } catch (e) {
    addError(e.message || 'Could not add that person.')
  } finally {
    busy.value = ''
  }
}
async function removeMember(m) {
  const self = m.user_id === auth.user?.id
  if (!confirm(self ? 'Leave this fundraiser?' : `Remove ${m.name} as treasurer?`)) return
  try {
    await api.removeFundMember(id.value, m.user_id)
    if (self) return router.replace('/fundraisers')
    data.value.members = data.value.members.filter((x) => x.user_id !== m.user_id)
  } catch (e) {
    addError(e.message || 'Could not remove.')
  }
}
async function deleteFund() {
  if (!confirm('Delete this fundraiser permanently?')) return
  try {
    await api.deleteFundraiser(id.value)
    router.replace('/fundraisers')
  } catch (e) {
    addError(e.message || 'Could not delete.')
  }
}

function fmtDate(iso) {
  const d = new Date(String(iso).length === 10 ? `${iso}T12:00:00` : iso)
  return isNaN(d) ? '' : d.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })
}
</script>

<template>
  <div class="view">
    <ErrorAlert v-for="error in errors" :key="error.id" :message="error.message" :type="error.type" @dismiss="dismissError(error.id)" />
    <router-link to="/fundraisers" class="back">← All fundraisers</router-link>

    <template v-if="fund">
      <header class="card head content-enter">
        <div class="title-row">
          <div>
            <h2>{{ fund.title }}</h2>
            <p v-if="fund.description" class="desc">{{ fund.description }}</p>
          </div>
          <span class="tag" :class="fund.status">{{ fund.status === 'active' ? 'Active' : 'Closed' }}</span>
        </div>

        <div class="progress">
          <div class="amounts">
            <span class="mono big">{{ formatCurrency(stats.raised) }}</span>
            <span class="of">raised of {{ formatCurrency(fund.target_amount) }} · {{ stats.percent_of_target || 0 }}%</span>
          </div>
          <div class="bar"><span :style="{ width: pct + '%' }"></span></div>
          <div v-if="fund.deadline" class="of">Deadline {{ fmtDate(fund.deadline) }}</div>
        </div>

        <div class="tiles">
          <div><span class="label">Contributors</span><strong>{{ stats.contributors || 0 }}</strong></div>
          <div><span class="label">Spent</span><strong class="mono">{{ formatCurrency(stats.spent) }}</strong></div>
          <div><span class="label">Balance</span><strong class="mono">{{ formatCurrency(stats.balance) }}</strong></div>
          <div><span class="label">Pledged, unpaid</span><strong class="mono">{{ formatCurrency(stats.outstanding) }}</strong></div>
        </div>

        <div class="give">
          <span><strong>How to give:</strong> {{ howToGive(fund) }}</span>
          <button class="btn btn-ghost small" @click="copy(howToGive(fund))">Copy</button>
        </div>
      </header>

      <nav class="tabs" role="tablist">
        <button v-for="t in [['contributions', 'Contributions', stats.contributions], ['pledges', 'Pledges', pledges.length], ['expenses', 'Expenses', data.expenses.length], ['settings', isOrganizer ? 'Settings' : 'Team', null]]"
          :key="t[0]" role="tab" :aria-selected="tab === t[0]" :class="{ active: tab === t[0] }" @click="tab = t[0]">
          {{ t[1] }}<span v-if="t[2]" class="count">{{ t[2] }}</span>
        </button>
      </nav>

      <!-- Contributions -->
      <section v-if="tab === 'contributions'" class="panel">
        <div class="actions">
          <button class="btn btn-primary" @click="openContribution()">+ Record a contribution</button>
          <button v-if="isOrganizer" class="btn btn-ghost" @click="openMove('income')">Move from my M-Pesa</button>
        </div>
        <p v-if="stats.unmatched" class="hint">{{ stats.unmatched }} contribution(s) aren't linked to a pledge yet. Pick the pledge beside each to match it.</p>

        <div v-if="moveOpen === 'income'" class="card move">
          <h4>M-Pesa money you received that belongs to this fundraiser</h4>
          <p class="hint">Recent money received on your phone that was saved as your personal income. Moving it takes it out of your personal records.</p>
          <p v-if="!movable.length" class="hint">Nothing to move.</p>
          <div v-for="t in movable" :key="t.id" class="row">
            <span>{{ fmtDate(t.date) }}</span><span class="grow">{{ t.title }}</span>
            <span class="mono">{{ formatCurrency(t.amount) }}</span>
            <button class="btn btn-ghost small" :disabled="busy === `mv${t.id}`" @click="move(t)">Move</button>
          </div>
        </div>

        <form v-if="cForm.open" class="card form" @submit.prevent="saveContribution">
          <h4>Record a contribution</h4>
          <div class="grid2">
            <div class="field"><label for="c-amt">Amount (KES)</label><input id="c-amt" v-model.number="cForm.amount" type="number" min="1" step="any" required inputmode="decimal" /></div>
            <div class="field"><label for="c-date">Date</label><input id="c-date" v-model="cForm.date" type="date" required /></div>
            <div class="field"><label for="c-name">Name</label><input id="c-name" v-model="cForm.contributor_name" placeholder="Who gave" /></div>
            <div class="field"><label for="c-phone">Phone <span class="optional">Optional</span></label><input id="c-phone" v-model="cForm.phone" inputmode="tel" /></div>
          </div>
          <div class="chips" role="group" aria-label="Method">
            <button v-for="(label, key) in METHOD_LABELS" :key="key" type="button" :class="{ active: cForm.method === key }" @click="cForm.method = key">{{ label }}</button>
          </div>
          <div class="grid2">
            <div v-if="cForm.method === 'mpesa'" class="field"><label for="c-code">M-Pesa code <span class="optional">Recommended</span></label><input id="c-code" v-model="cForm.mpesa_code" maxlength="10" placeholder="e.g. TKA1B2C3D4" autocapitalize="characters" /></div>
            <div class="field">
              <label for="c-pledge">Towards pledge <span class="optional">Optional</span></label>
              <select id="c-pledge" v-model.number="cForm.pledge_id">
                <option :value="0">Match automatically</option>
                <option v-for="p in pledges" :key="p.id" :value="p.id">{{ p.name }} · {{ formatCurrency(p.amount - p.paid) }} left</option>
              </select>
            </div>
          </div>
          <div class="form-actions">
            <button type="button" class="btn btn-ghost" @click="cForm.open = false">Cancel</button>
            <button class="btn btn-primary" :disabled="busy === 'contribution'">{{ busy === 'contribution' ? 'Saving…' : 'Save' }}</button>
          </div>
        </form>

        <div v-if="!data.contributions.length" class="card hint">No contributions yet.</div>
        <div v-else class="card list">
          <div v-for="c in data.contributions" :key="c.id" class="item">
            <div class="who">
              <strong>{{ c.contributor_name || 'Anonymous' }}</strong>
              <span class="meta">
                {{ fmtDate(c.contributed_at) }} · {{ METHOD_LABELS[c.method] }}{{ c.mpesa_code ? ' ' + c.mpesa_code : '' }}
                <span v-if="c.phone" class="nowrap">· {{ formatPhone(c.phone) }}</span>
                <template v-if="c.source === 'sms'"> · <span class="src">SMS</span></template>
              </span>
            </div>
            <span class="mono amount">{{ formatCurrency(c.amount) }}</span>
            <div class="item-actions">
              <select :value="c.pledge_id || 0" :aria-label="`Pledge for ${c.contributor_name}`" :class="{ unmatched: !c.pledge_id && pledges.length }" @change="match(c, $event.target.value)">
                <option :value="0">{{ pledges.length ? 'Not matched' : 'No pledges' }}</option>
                <option v-for="p in pledges" :key="p.id" :value="p.id">Pledge: {{ p.name }}</option>
              </select>
              <button class="icon-btn" :aria-label="`Remove contribution from ${c.contributor_name}`" @click="removeContribution(c)">×</button>
            </div>
          </div>
        </div>
      </section>

      <!-- Pledges -->
      <section v-if="tab === 'pledges'" class="panel">
        <div class="actions">
          <button class="btn btn-primary" @click="openPledge()">+ Add a pledge</button>
          <div class="chips" role="group" aria-label="Filter pledges">
            <button v-for="[k, l] in [['all', 'All'], ['unpaid', `Not yet ${stats.pledges_unpaid || 0}`], ['partial', `Partly ${stats.pledges_partial || 0}`], ['paid', `Paid ${stats.pledges_full || 0}`]]" :key="k" type="button" :class="{ active: pledgeFilter === k }" @click="pledgeFilter = k">{{ l }}</button>
          </div>
        </div>
        <p class="hint">
          Payments from a pledger's phone are matched automatically.
          <template v-if="fund.collection_method === 'paybill'"> On Paybill, pledgers can type their pledge reference (e.g. {{ fund.code }}-1) as the account number.</template>
        </p>

        <form v-if="pForm.open" class="card form" @submit.prevent="savePledge">
          <h4>{{ pForm.editing ? 'Edit pledge' : 'Add a pledge' }}</h4>
          <div class="grid2">
            <div class="field"><label for="p-name">Name</label><input id="p-name" v-model="pForm.name" required /></div>
            <div class="field"><label for="p-amt">Amount (KES)</label><input id="p-amt" v-model.number="pForm.amount" type="number" min="1" step="any" required inputmode="decimal" /></div>
            <div class="field"><label for="p-phone">M-Pesa phone <span class="optional">For automatic matching</span></label><input id="p-phone" v-model="pForm.phone" inputmode="tel" placeholder="0712 345 678" /></div>
            <div class="field"><label for="p-note">Note <span class="optional">Optional</span></label><input id="p-note" v-model="pForm.note" /></div>
          </div>
          <div class="form-actions">
            <button type="button" class="btn btn-ghost" @click="pForm.open = false">Cancel</button>
            <button class="btn btn-primary" :disabled="busy === 'pledge'">{{ busy === 'pledge' ? 'Saving…' : 'Save' }}</button>
          </div>
        </form>

        <div v-if="!pledges.length" class="card hint">No pledges yet. Add the people who promised to contribute, then track who has paid.</div>
        <div v-else class="card list">
          <div v-for="p in shownPledges" :key="p.id" class="item pledge">
            <div class="who">
              <strong>{{ p.name }}</strong>
              <span class="meta">{{ p.ref }}<span v-if="p.phone" class="nowrap"> · {{ formatPhone(p.phone) }}</span>{{ p.note ? ' · ' + p.note : '' }}</span>
              <div class="mini-bar"><span :style="{ width: Math.min(100, (p.paid / p.amount) * 100) + '%' }"></span></div>
            </div>
            <div class="pledge-amt">
              <span class="mono">{{ formatCurrency(p.paid) }} / {{ formatCurrency(p.amount) }}</span>
              <span class="status" :class="PLEDGE_STATUS[p.status].tone">{{ PLEDGE_STATUS[p.status].label }}</span>
            </div>
            <div class="item-actions">
              <button v-if="p.status !== 'paid'" class="btn btn-ghost small" @click="openContribution(p)">Record payment</button>
              <button class="btn btn-ghost small" @click="openPledge(p)">Edit</button>
              <button class="icon-btn" :aria-label="`Delete ${p.name}'s pledge`" @click="removePledge(p)">×</button>
            </div>
          </div>
        </div>
      </section>

      <!-- Expenses -->
      <section v-if="tab === 'expenses'" class="panel">
        <div class="actions">
          <button class="btn btn-primary" @click="openExpense()">+ Record an expense</button>
          <button v-if="isOrganizer" class="btn btn-ghost" @click="openMove('expense')">Move from my M-Pesa</button>
        </div>
        <div class="spend card">
          <div class="of">{{ formatCurrency(stats.spent) }} of {{ formatCurrency(stats.raised) }} raised has been spent</div>
          <div class="bar spent"><span :style="{ width: spentPct + '%' }"></span></div>
        </div>

        <div v-if="moveOpen === 'expense'" class="card move">
          <h4>M-Pesa payments you made for this fundraiser</h4>
          <p v-if="!movable.length" class="hint">Nothing to move.</p>
          <div v-for="t in movable" :key="t.id" class="row">
            <span>{{ fmtDate(t.date) }}</span><span class="grow">{{ t.title }}</span>
            <span class="mono">{{ formatCurrency(t.amount + (t.transaction_cost || 0)) }}</span>
            <button class="btn btn-ghost small" :disabled="busy === `mv${t.id}`" @click="move(t)">Move</button>
          </div>
        </div>

        <form v-if="eForm.open" class="card form" @submit.prevent="saveExpense">
          <h4>Record an expense</h4>
          <div class="field"><label for="e-desc">What was it for?</label><input id="e-desc" v-model="eForm.description" required placeholder="e.g. Hospital deposit" /></div>
          <div class="grid2">
            <div class="field"><label for="e-amt">Amount (KES)</label><input id="e-amt" v-model.number="eForm.amount" type="number" min="1" step="any" required inputmode="decimal" /></div>
            <div class="field"><label for="e-fee">Fee <span class="optional">Optional</span></label><input id="e-fee" v-model.number="eForm.fee" type="number" min="0" step="any" inputmode="decimal" /></div>
            <div class="field"><label for="e-to">Paid to</label><input id="e-to" v-model="eForm.paid_to" /></div>
            <div class="field"><label for="e-date">Date</label><input id="e-date" v-model="eForm.spent_on" type="date" required /></div>
            <div class="field"><label for="e-code">M-Pesa code <span class="optional">Optional</span></label><input id="e-code" v-model="eForm.mpesa_code" maxlength="10" autocapitalize="characters" /></div>
            <div class="field"><label for="e-receipt">Receipt link <span class="optional">Optional</span></label><input id="e-receipt" v-model="eForm.receipt_url" type="url" placeholder="https://…" /></div>
          </div>
          <div class="field"><label for="e-notes">Notes <span class="optional">Optional</span></label><input id="e-notes" v-model="eForm.notes" /></div>
          <div class="form-actions">
            <button type="button" class="btn btn-ghost" @click="eForm.open = false">Cancel</button>
            <button class="btn btn-primary" :disabled="busy === 'expense'">{{ busy === 'expense' ? 'Saving…' : 'Save' }}</button>
          </div>
        </form>

        <div v-if="!data.expenses.length" class="card hint">No expenses yet. Record each payment so contributors can see where the money went.</div>
        <div v-else class="card list">
          <div v-for="e in data.expenses" :key="e.id" class="item">
            <div class="who">
              <strong>{{ e.description }}</strong>
              <span class="meta">
                {{ fmtDate(e.spent_on) }}<template v-if="e.paid_to"> · {{ e.paid_to }}</template><template v-if="e.mpesa_code"> · {{ e.mpesa_code }}</template>
                <template v-if="e.receipt_url"> · <a :href="e.receipt_url" target="_blank" rel="noopener noreferrer">Receipt</a></template>
              </span>
              <span v-if="e.notes" class="meta">{{ e.notes }}</span>
            </div>
            <span class="mono amount">{{ formatCurrency(e.amount + e.fee) }}<small v-if="e.fee">incl. {{ formatCurrency(e.fee) }} fee</small></span>
            <div class="item-actions"><button class="icon-btn" :aria-label="`Remove ${e.description}`" @click="removeExpense(e)">×</button></div>
          </div>
        </div>
      </section>

      <!-- Settings / Team -->
      <section v-if="tab === 'settings'" class="panel">
        <form v-if="isOrganizer" class="card form" @submit.prevent="saveSettings()">
          <h4>Details</h4>
          <div class="field"><label for="s-title">Title</label><input id="s-title" v-model="sForm.title" required maxlength="120" /></div>
          <div class="field"><label for="s-desc">Details</label><textarea id="s-desc" v-model="sForm.description" rows="3"></textarea></div>
          <div class="grid2">
            <div class="field"><label for="s-target">Target (KES)</label><input id="s-target" v-model.number="sForm.target_amount" type="number" min="1" required /></div>
            <div class="field"><label for="s-deadline">Deadline</label><input id="s-deadline" v-model="sForm.deadline" type="date" /></div>
            <div class="field">
              <label for="s-method">Where people send money</label>
              <select id="s-method" v-model="sForm.collection_method">
                <option v-for="m in COLLECTION_METHODS" :key="m.value" :value="m.value">{{ m.label }}</option>
              </select>
            </div>
            <div v-if="sMethod?.numberLabel" class="field"><label for="s-number">{{ sMethod.numberLabel }}</label><input id="s-number" v-model="sForm.collection_number" /></div>
            <div v-if="sForm.collection_method === 'paybill'" class="field"><label for="s-acct">Paybill account number</label><input id="s-acct" v-model="sForm.collection_account" :placeholder="fund.code" /></div>
          </div>

          <h4>Recording from your phone's M-Pesa messages</h4>
          <div class="field">
            <label for="s-held">Money arrives in</label>
            <select id="s-held" v-model.number="sForm.held_in_account_id">
              <option :value="0">Not one of my accounts (record by hand)</option>
              <option v-for="a in accountsStore.mpesaAccounts" :key="a.id" :value="a.id">{{ a.name }}</option>
            </select>
          </div>
          <fieldset v-if="sForm.held_in_account_id" class="radios">
            <legend>Which incoming payments are contributions?</legend>
            <label><input v-model="sForm.sms_capture" type="radio" value="pledgers" /> Only from pledgers' phones <span class="hint">Best when you also receive personal money on this number.</span></label>
            <label><input v-model="sForm.sms_capture" type="radio" value="all" /> All incoming money <span class="hint">Only if this line is used just for the fundraiser.</span></label>
            <label><input v-model="sForm.sms_capture" type="radio" value="off" /> None, I'll record them myself</label>
          </fieldset>
          <p class="hint">Anything not recorded automatically can be moved in with "Move from my M-Pesa", or chosen from the M-Pesa inbox.</p>

          <div class="form-actions">
            <button type="button" class="btn btn-ghost" @click="resetSettings">Reset</button>
            <button class="btn btn-primary" :disabled="busy === 'settings'">{{ busy === 'settings' ? 'Saving…' : 'Save changes' }}</button>
          </div>
        </form>

        <div class="card">
          <h4>Team</h4>
          <p class="hint">Treasurers can record pledges, contributions and expenses. Only the organizer can change settings.</p>
          <div v-for="m in data.members" :key="m.user_id" class="row member">
            <span class="grow"><strong>{{ m.name }}</strong> <span class="meta">{{ m.email }}</span></span>
            <span class="status muted">{{ m.role === 'organizer' ? 'Organizer' : 'Treasurer' }}</span>
            <button v-if="m.role !== 'organizer' && (isOrganizer || m.user_id === auth.user?.id)" class="btn btn-ghost small" @click="removeMember(m)">
              {{ m.user_id === auth.user?.id ? 'Leave' : 'Remove' }}
            </button>
          </div>
          <form v-if="isOrganizer" class="add-member" @submit.prevent="addMember">
            <input v-model="memberEmail" type="email" required placeholder="Treasurer's MyPochi email" aria-label="Treasurer email" />
            <button class="btn btn-primary" :disabled="busy === 'member'">Add treasurer</button>
          </form>
        </div>

        <div v-if="isOrganizer" class="card danger-zone">
          <div>
            <h4>{{ fund.status === 'active' ? 'Close the fundraiser' : 'Reopen the fundraiser' }}</h4>
            <p class="hint">Closing stops automatic recording; all records stay.</p>
          </div>
          <button class="btn btn-ghost" @click="toggleStatus">{{ fund.status === 'active' ? 'Close' : 'Reopen' }}</button>
          <div v-if="!stats.contributions && !data.expenses.length" class="del">
            <button class="btn btn-ghost danger" @click="deleteFund">Delete fundraiser</button>
          </div>
        </div>
      </section>
    </template>
    <div v-else-if="loading" class="card hint">Loading…</div>
  </div>
</template>

<style scoped>
.view {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 920px;
}
.back {
  font-size: 13px;
  color: var(--text-soft);
  text-decoration: none;
}
h2 {
  margin: 0;
  font-size: 22px;
}
h4 {
  margin: 0 0 8px;
  font-size: 14px;
}
.desc {
  margin: 6px 0 0;
  font-size: 13.5px;
  color: var(--text-soft);
  white-space: pre-line;
}
.head {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.title-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.tag {
  flex: none;
  align-self: flex-start;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--mint-soft);
  color: var(--success-ink);
}
.tag.closed {
  background: var(--surface-2);
  color: var(--text-soft);
}
.amounts {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}
.big {
  font-size: 28px;
  font-weight: 700;
}
.of {
  font-size: 12.5px;
  color: var(--text-soft);
}
.bar {
  height: 10px;
  margin: 8px 0 6px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--violet), var(--mint));
}
.bar.spent span {
  background: var(--amber);
}
.tiles {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}
.tiles div {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--surface-2);
}
.label {
  font-size: 11.5px;
  color: var(--text-soft);
}
.tiles strong {
  font-size: 15px;
}
.give {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px dashed var(--line);
}
.tabs {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  border-bottom: 1px solid var(--line);
}
.nowrap {
  white-space: nowrap;
}
.tabs button {
  flex: none;
  border: none;
  background: none;
  padding: 10px 14px;
  font: inherit;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text-soft);
  border-bottom: 2px solid transparent;
  cursor: pointer;
}
.tabs button.active {
  color: var(--violet);
  border-bottom-color: var(--violet);
}
.count {
  margin-left: 6px;
  font-size: 11px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--surface-2);
}
.panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}
.hint {
  font-size: 12.5px;
  color: var(--text-soft);
  margin: 0;
  line-height: 1.5;
}
.form {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 12px;
}
.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 2px 0 8px;
}
.chips button {
  border: 1px solid var(--line);
  background: var(--card);
  color: var(--text);
  border-radius: 999px;
  padding: 5px 11px;
  font-size: 12.5px;
  cursor: pointer;
}
.chips button.active {
  background: var(--violet);
  border-color: var(--violet);
  color: #fff;
}
.list {
  padding: 4px 16px;
}
.item {
  display: grid;
  grid-template-columns: 1fr auto auto;
  gap: 10px;
  align-items: center;
  padding: 12px 0;
  border-bottom: 1px solid var(--line);
}
.item:last-child {
  border-bottom: none;
}
.who {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.who strong {
  font-size: 14px;
}
.meta {
  font-size: 12px;
  color: var(--text-soft);
}
.meta a {
  color: var(--violet);
}
.src {
  font-size: 10px;
  font-weight: 700;
  color: var(--success-ink);
}
.amount {
  font-weight: 700;
  text-align: right;
}
.amount small {
  display: block;
  font-size: 10.5px;
  font-weight: 500;
  color: var(--text-soft);
}
.item-actions {
  display: flex;
  gap: 6px;
  align-items: center;
}
.item-actions select {
  max-width: 170px;
  padding: 5px 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
  font: inherit;
  font-size: 12px;
  background: var(--card);
  color: var(--text);
}
.item-actions select.unmatched {
  border-color: var(--amber);
}
.icon-btn {
  border: none;
  background: none;
  color: var(--text-faint);
  font-size: 20px;
  line-height: 1;
  padding: 2px 6px;
  cursor: pointer;
}
.pledge-amt {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  font-size: 13px;
}
.mini-bar {
  height: 5px;
  max-width: 220px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
}
.mini-bar span {
  display: block;
  height: 100%;
  background: var(--mint);
}
.status {
  font-size: 11px;
  font-weight: 700;
  padding: 1px 8px;
  border-radius: 999px;
}
.status.ok {
  background: var(--mint-soft);
  color: var(--success-ink);
}
.status.warn {
  background: var(--warning-soft);
  color: var(--warning-ink);
}
.status.muted {
  background: var(--surface-2);
  color: var(--text-soft);
}
.move .row,
.row {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 8px 0;
  font-size: 13px;
  border-bottom: 1px solid var(--line);
}
.row:last-child {
  border-bottom: none;
}
.grow {
  flex: 1;
  min-width: 0;
}
.radios {
  border: none;
  padding: 0;
  margin: 4px 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13.5px;
}
.radios legend {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 6px;
}
.radios .hint {
  display: block;
  margin-left: 22px;
}
textarea {
  width: 100%;
  padding: 9px 11px;
  border: 1px solid var(--line);
  border-radius: 9px;
  font: inherit;
  font-size: 13.5px;
  background: var(--card);
  color: var(--text);
}
.add-member {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}
.add-member input {
  flex: 1;
  min-width: 0;
  padding: 9px 11px;
  border: 1px solid var(--line);
  border-radius: 9px;
  font: inherit;
  background: var(--card);
  color: var(--text);
}
.danger-zone {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.del {
  width: 100%;
  border-top: 1px solid var(--line);
  padding-top: 10px;
}
.danger {
  color: var(--danger-ink);
}
.btn.small {
  padding: 4px 10px;
  font-size: 12px;
}
@media (max-width: 640px) {
  /* all four tabs fit on a phone */
  .tabs button {
    flex: 1;
    padding: 10px 4px;
    font-size: 12.5px;
  }
  .count {
    margin-left: 3px;
    padding: 0 4px;
  }
  .tiles {
    grid-template-columns: 1fr 1fr;
  }
  .grid2 {
    grid-template-columns: 1fr;
  }
  .item {
    grid-template-columns: 1fr auto;
  }
  .item-actions {
    grid-column: 1 / -1;
    justify-content: flex-end;
  }
}
</style>
