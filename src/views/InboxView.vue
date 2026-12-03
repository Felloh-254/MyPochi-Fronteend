<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useMpesaStore, splitMessages, effectiveDrift } from '../stores/mpesa'
import { useAccountsStore } from '../stores/accounts'
import { useTransactionsStore } from '../stores/transactions'
import { useUiStore } from '../stores/ui'
import ErrorAlert from '../components/ErrorAlert.vue'
import { useErrorHandler } from '../utils/useErrorHandler'
import { formatCurrency } from '../utils/format'
import { onMounted } from 'vue'
import { phoneSms, isAndroidApp } from '../native/mpesaSms'
import { api } from '../services/api'

const mpesa = useMpesaStore()
const accountsStore = useAccountsStore()
const transactionsStore = useTransactionsStore()
const ui = useUiStore()
const { errors, addError, dismissError } = useErrorHandler()

const KIND_LABELS = {
  received: 'Received',
  sent: 'Sent',
  pochi: 'Pochi la Biashara',
  paybill: 'Paybill',
  till: 'Buy Goods',
  withdrawal: 'Withdrawal',
  deposit: 'Deposit',
  airtime: 'Airtime',
  fuliza_draw: 'Fuliza',
  fuliza_repayment: 'Fuliza repayment',
  to_mshwari: 'To M-Shwari',
  from_mshwari: 'From M-Shwari',
  reversal: 'Reversal',
}
const INFLOW = new Set(['received', 'deposit', 'from_mshwari', 'fuliza_draw'])
const EXPENSE_CATEGORIES = ['Food', 'Transport', 'Bills', 'Rent', 'Shopping', 'Airtime', 'Send money', 'Family', 'Health', 'Entertainment']
const INCOME_CATEGORIES = ['Money received', 'Salary', 'Business', 'Family', 'Side hustle', 'Gift']
// Reasons that apply to every item in review-all mode; shown once, not per card.
const GENERIC_REASON = 'you asked to review every M-Pesa transaction'

const reviewItems = computed(() => mpesa.pending.filter((p) => p.reason === 'review'))
const waitingItems = computed(() => mpesa.pending.filter((p) => p.reason === 'waiting'))
const mpesaAccounts = computed(() => accountsStore.mpesaAccounts)
const driftAccounts = computed(() =>
  mpesaAccounts.value
    .map((a) => ({ account: a, drift: effectiveDrift(accountsStore, mpesa, a.id) }))
    .filter((x) => x.drift != null && Math.abs(x.drift) >= 1),
)
// Suggested category first, then the user's own recent categories, then defaults.
function categoryChoices(p) {
  const inflow = isInflow(p)
  const type = inflow ? 'income' : 'expense'
  const used = transactionsStore.sorted.filter((t) => t.type === type).map((t) => t.category).filter(Boolean)
  const defaults = inflow ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
  const hidden = new Set(['Balance adjustment', 'Savings'])
  return [...new Set([p.suggestion?.category, ...used, ...defaults].filter((c) => c && !hidden.has(c)))].slice(0, 10)
}

// Per-item edit state for the review cards.
const drafts = reactive({})
watch(
  reviewItems,
  (items) => {
    for (const p of items) {
      if (drafts[p.id]) continue
      drafts[p.id] = {
        title: p.suggestion?.title || p.message?.counterparty || '',
        category: p.suggestion?.category || '',
        transfer_account_id: 0,
        account_movement: false,
        fundraiser_id: 0,
        remember: true,
        expanded: false,
        busy: false,
      }
    }
  },
  { immediate: true },
)

function formatWhen(iso) {
  const d = new Date(iso)
  if (isNaN(d)) return ''
  return d.toLocaleString('en-KE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}
function kindLabel(kind) {
  return KIND_LABELS[kind] || kind
}
function isInflow(p) {
  return INFLOW.has(p.kind)
}
function otherAccounts(p) {
  return accountsStore.items.filter((a) => a.id !== p.account_id)
}

// Fundraisers you organise: an M-Pesa item can be recorded there instead
// (money in -> contribution, money out -> expense).
const myFundraisers = ref([])
onMounted(async () => {
  try {
    myFundraisers.value = (await api.getFundraisers()).filter((f) => f.role === 'organizer' && f.status === 'active')
  } catch {
    // optional feature; the inbox works without it
  }
})

async function approve(p) {
  const d = drafts[p.id]
  d.busy = true
  try {
    await mpesa.approve(p.id, {
      title: d.title,
      category: d.transfer_account_id || d.fundraiser_id || d.account_movement ? '' : d.category,
      transfer_account_id: d.fundraiser_id ? 0 : d.transfer_account_id || 0,
      account_movement: d.account_movement ? 'in' : '',
      fundraiser_id: d.fundraiser_id || 0,
      remember: !d.fundraiser_id && d.remember && Boolean(p.message?.counterparty),
    })
    ui.showToast(d.fundraiser_id ? 'Recorded in the fundraiser' : 'Saved')
  } catch (e) {
    addError(e.message || 'Could not save this transaction.')
  } finally {
    d.busy = false
  }
}

async function dismiss(p) {
  try {
    await mpesa.dismiss(p.id)
  } catch (e) {
    addError(e.message || 'Could not dismiss.')
  }
}

const adjusting = ref(0)
async function adjust(account) {
  adjusting.value = account.id
  try {
    const res = await mpesa.adjust(account.id)
    ui.showToast(res.retried ? `Balance matched · ${res.retried} waiting item(s) saved` : 'Balance now matches your M-Pesa SMS')
  } catch (e) {
    addError(e.message || 'Could not adjust the balance.')
  } finally {
    adjusting.value = 0
  }
}

// ---- Android app: messages the server could not read, kept on the phone ----
const native = isAndroidApp()
const phoneReview = ref([])
const phoneStatus = ref(null)
async function loadPhone() {
  if (!native) return
  try {
    ;[phoneReview.value, phoneStatus.value] = await Promise.all([phoneSms.listReview(), phoneSms.status()])
  } catch {
    // plugin unavailable; the page still works with server data
  }
}
onMounted(loadPhone)
async function retryPhone(id) {
  await phoneSms.retryReview(id)
  await loadPhone()
  setTimeout(() => Promise.allSettled([loadPhone(), mpesa.fetch()]), 4000)
}
async function forgetPhone(id) {
  await phoneSms.deleteReview(id)
  await loadPhone()
}

// ---- paste messages (until the Android app sends them automatically) ----
const pasteOpen = ref(false)
const pasteText = ref('')
const pasteAccountId = ref(null)
const processing = ref(false)
const unrecognised = ref([])
const summary = computed(() => {
  const r = mpesa.lastResult?.results || []
  const count = (s) => r.filter((x) => x.status === s).length
  return {
    posted: count('posted') + count('reversed'),
    duplicate: count('duplicate'),
    review: count('review'),
    waiting: count('waiting'),
    unparseable: count('unparseable'),
    ignored: count('ignored') + count('rejected'),
    retried: mpesa.lastResult?.retried || 0,
  }
})

async function processPasted() {
  const bodies = splitMessages(pasteText.value)
  if (!bodies.length) return
  processing.value = true
  try {
    const res = await mpesa.ingest(bodies.map((body) => ({ body })), pasteAccountId.value)
    // Unrecognised messages stay here (on this device) for you to enter manually.
    unrecognised.value = res.results.filter((r) => r.status === 'unparseable').map((r) => bodies[r.index])
    pasteText.value = ''
  } catch (e) {
    addError(e.message || 'Could not process these messages.')
  } finally {
    processing.value = false
  }
}

async function toggleReviewAll(e) {
  try {
    await mpesa.setReviewAll(e.target.checked)
  } catch (err) {
    e.target.checked = !e.target.checked
    addError(err.message || 'Could not save the setting.')
  }
}

function ruleLabel(r) {
  const [name, account] = r.match_value.split('|')
  const who = account ? `${name} (account ${account})` : name
  if (r.action === 'transfer') {
    const target = accountsStore.items.find((a) => a.id === r.target_account_id)
    return { who, what: `Transfer with ${target?.name || 'an account'}` }
  }
  if (r.action === 'ignore') return { who, what: 'Ignore' }
  if (r.action === 'review') return { who, what: 'Always ask me' }
  return { who, what: [r.category, r.title && r.title !== r.category ? `“${r.title}”` : ''].filter(Boolean).join(' · ') }
}

async function removeRule(r) {
  try {
    await mpesa.deleteRule(r.id)
  } catch (e) {
    addError(e.message || 'Could not delete the rule.')
  }
}
</script>

<template>
  <div class="view">
    <ErrorAlert v-for="error in errors" :key="error.id" :message="error.message" :type="error.type" @dismiss="dismissError(error.id)" />

    <div class="section-head">
      <div>
        <h2>M-Pesa inbox</h2>
        <p>Transactions read from your M-Pesa messages. Most are saved automatically; anything unclear waits here for you.</p>
      </div>
      <button class="btn btn-ghost" @click="pasteOpen = !pasteOpen">{{ pasteOpen ? 'Close' : 'Paste messages' }}</button>
    </div>

    <div v-if="!accountsStore.loading && !mpesaAccounts.length" class="card notice content-enter">
      <strong>Add your M-Pesa account first.</strong>
      <p>Create a Mobile money → M-Pesa account with today’s balance, then messages can be recorded against it.</p>
      <router-link to="/accounts" class="btn btn-primary">Go to accounts</router-link>
    </div>

    <div v-for="{ account, drift } in driftAccounts" :key="account.id" class="card drift content-enter">
      <div>
        <strong>{{ account.name }} doesn’t match your phone.</strong>
        <p>
          Counting the items below, the app will show <span class="mono">{{ formatCurrency(account.reported_balance + drift) }}</span>,
          but your latest M-Pesa SMS says <span class="mono">{{ formatCurrency(account.reported_balance) }}</span>.
          {{ drift < 0 ? 'Some money coming in was probably missed' : 'Some spending was probably missed' }}
          (for example, messages from before you started syncing).
        </p>
      </div>
      <button class="btn btn-primary" :disabled="adjusting === account.id" @click="adjust(account)">
        {{ adjusting === account.id ? 'Matching…' : 'Match SMS balance' }}
      </button>
    </div>

    <div v-if="pasteOpen" class="card paste content-enter">
      <label for="paste-box"><strong>Paste M-Pesa messages</strong></label>
      <p class="hint">Copy one or more messages from your SMS app. Only M-Pesa confirmations are read; the text is not stored.</p>
      <textarea id="paste-box" v-model="pasteText" rows="6" placeholder="TKA1B2C3D4 Confirmed. You have received Ksh1,500.00 from …"></textarea>
      <div class="paste-actions">
        <select v-if="mpesaAccounts.length > 1" v-model.number="pasteAccountId">
          <option :value="null" disabled>Which M-Pesa account?</option>
          <option v-for="a in mpesaAccounts" :key="a.id" :value="a.id">{{ a.name }}</option>
        </select>
        <button class="btn btn-primary" :disabled="processing || !pasteText.trim() || (mpesaAccounts.length > 1 && !pasteAccountId)" @click="processPasted">
          {{ processing ? 'Reading…' : 'Read messages' }}
        </button>
      </div>
    </div>

    <div v-if="mpesa.lastResult" class="summary content-enter">
      <span class="chip ok" v-if="summary.posted">{{ summary.posted }} saved</span>
      <span class="chip" v-if="summary.duplicate">{{ summary.duplicate }} already recorded</span>
      <span class="chip warn" v-if="summary.review">{{ summary.review }} to review</span>
      <span class="chip warn" v-if="summary.waiting">{{ summary.waiting }} waiting</span>
      <span class="chip bad" v-if="summary.unparseable">{{ summary.unparseable }} not recognised</span>
      <span class="chip" v-if="summary.ignored">{{ summary.ignored }} skipped</span>
      <span class="chip ok" v-if="summary.retried">{{ summary.retried }} earlier item(s) saved</span>
    </div>

    <router-link v-if="native && phoneStatus && !phoneStatus.configured" to="/phone-sync" class="card notice content-enter link-card">
      <strong>Record M-Pesa automatically</strong>
      <span class="hint">Connect this phone so new M-Pesa messages are saved without pasting →</span>
    </router-link>
    <p v-else-if="native && phoneStatus" class="hint">
      Phone sync is on · {{ phoneStatus.queued }} waiting to upload ·
      <router-link to="/phone-sync">settings</router-link>
    </p>

    <div v-if="phoneReview.length" class="card content-enter">
      <h3 class="card-title">Not recognised yet (on this phone)</h3>
      <p class="hint">
        These M-Pesa messages use a format the app doesn’t know yet. They stay only on this phone.
        Add them with “+”, try again after an app update, or remove them.
      </p>
      <div v-for="m in phoneReview" :key="m.id" class="phone-review">
        <pre class="raw">{{ m.body }}</pre>
        <div class="actions">
          <button class="btn btn-ghost small" @click="forgetPhone(m.id)">Remove</button>
          <button class="btn btn-ghost small" @click="retryPhone(m.id)">Try again</button>
        </div>
      </div>
    </div>

    <div v-if="unrecognised.length" class="card content-enter">
      <h3 class="card-title">Not recognised yet</h3>
      <p class="hint">These look like M-Pesa messages but the format is new to the app. Add them with “Add transaction” if they matter.</p>
      <pre v-for="(body, i) in unrecognised" :key="i" class="raw">{{ body }}</pre>
    </div>

    <section>
      <h3 class="list-title">Needs your review <span v-if="reviewItems.length" class="count">{{ reviewItems.length }}</span></h3>
      <p v-if="reviewItems.length && mpesa.settings.review_all" class="hint">
        You asked to review every new kind of transaction. Pick a category and save; tick “Remember” so the same payee is saved automatically next time.
      </p>
      <div v-if="!reviewItems.length" class="card empty-state">
        <strong>All caught up.</strong>
        <span>New M-Pesa transactions are being saved automatically.</span>
      </div>

      <article v-for="p in reviewItems" :key="p.id" class="card review-card content-enter">
        <header class="review-head">
          <div>
            <span class="kind">{{ kindLabel(p.kind) }}</span>
            <span class="meta">{{ formatWhen(p.occurred_at) }} · {{ p.code }}</span>
          </div>
          <div class="amount mono" :class="isInflow(p) ? 'positive' : 'negative'">
            {{ isInflow(p) ? '+' : '−' }}{{ formatCurrency(p.message.amount) }}
            <small v-if="p.message.fee">+ {{ formatCurrency(p.message.fee) }} fee</small>
          </div>
        </header>
        <p class="who">
          {{ p.message.counterparty || '—' }}
          <span v-if="p.message.account_ref" class="meta">· account {{ p.message.account_ref }}</span>
        </p>
        <p v-if="p.detail && p.detail !== GENERIC_REASON" class="hint">{{ p.detail }}</p>
        <p v-if="p.message.bank_transfer" class="hint">This credit came through a bank. If it was your own account, record it as an unlinked transfer; if someone paid you, leave it as income.</p>

        <div v-if="drafts[p.id]" class="review-form">
          <p v-if="drafts[p.id].fundraiser_id" class="hint">
            Will be recorded as a {{ isInflow(p) ? 'contribution to' : 'payment from' }}
            {{ myFundraisers.find((f) => f.id === drafts[p.id].fundraiser_id)?.title }}.
          </p>
          <div v-else-if="!drafts[p.id].transfer_account_id && !drafts[p.id].account_movement" class="chips" role="group" :aria-label="`Category for ${p.message.counterparty || p.code}`">
            <button
              v-for="c in categoryChoices(p)"
              :key="c"
              type="button"
              :aria-pressed="drafts[p.id].category === c"
              :class="{ active: drafts[p.id].category === c }"
              @click="drafts[p.id].category = c"
            >{{ c }}</button>
          </div>
          <p v-else-if="drafts[p.id].account_movement" class="hint">Saved as an unlinked transfer into this M-Pesa account.</p>
          <p v-else-if="drafts[p.id].transfer_account_id" class="hint">Saved as a transfer {{ isInflow(p) ? 'from' : 'to' }} {{ accountsStore.items.find((a) => a.id === drafts[p.id].transfer_account_id)?.name }}.</p>

          <div v-if="p.message.bank_transfer && !drafts[p.id].transfer_account_id && !drafts[p.id].fundraiser_id" class="bank-movement-choice">
            <label><input v-model="drafts[p.id].account_movement" type="checkbox" /> This was a transfer between my own accounts</label>
            <small>Records the credit on M-Pesa only. The bank statement records its side independently.</small>
          </div>

          <div v-if="drafts[p.id].expanded" class="more">
            <div class="field">
              <label :for="`title-${p.id}`">Description</label>
              <input :id="`title-${p.id}`" v-model="drafts[p.id].title" />
            </div>
            <div v-if="!drafts[p.id].transfer_account_id" class="field">
              <label :for="`cat-${p.id}`">Other category</label>
              <input :id="`cat-${p.id}`" v-model="drafts[p.id].category" placeholder="Type any category" />
            </div>
            <div v-if="myFundraisers.length" class="field">
              <label :for="`fund-${p.id}`">Belongs to a fundraiser?</label>
              <select :id="`fund-${p.id}`" v-model.number="drafts[p.id].fundraiser_id">
                <option :value="0">No</option>
                <option v-for="f in myFundraisers" :key="f.id" :value="f.id">
                  {{ isInflow(p) ? 'Contribution to' : 'Spent for' }} {{ f.title }}
                </option>
              </select>
            </div>
            <div v-if="!drafts[p.id].fundraiser_id" class="field">
              <label :for="`transfer-${p.id}`">Money moved between my own accounts?</label>
              <select :id="`transfer-${p.id}`" v-model.number="drafts[p.id].transfer_account_id">
                <option :value="0">No, it’s {{ isInflow(p) ? 'income' : 'spending' }}</option>
                <option v-for="a in otherAccounts(p)" :key="a.id" :value="a.id">
                  Yes, {{ isInflow(p) ? 'from' : 'to' }} {{ a.name }}
                </option>
              </select>
            </div>
          </div>

          <div class="actions">
            <label v-if="p.message.counterparty && !drafts[p.id].fundraiser_id" class="remember" :title="`Always do this for ${p.message.counterparty}${p.message.account_ref ? ` (${p.message.account_ref})` : ''}`">
              <input v-model="drafts[p.id].remember" type="checkbox" />
              Remember
            </label>
            <button type="button" class="btn btn-ghost small" @click="drafts[p.id].expanded = !drafts[p.id].expanded">
              {{ drafts[p.id].expanded ? 'Less' : 'Edit' }}
            </button>
            <button class="btn btn-ghost small" :disabled="drafts[p.id].busy" @click="dismiss(p)">Dismiss</button>
            <button class="btn btn-primary" :disabled="drafts[p.id].busy" @click="approve(p)">
              {{ drafts[p.id].busy ? 'Saving…' : 'Save' }}
            </button>
          </div>
        </div>
      </article>
    </section>

    <section v-if="waitingItems.length">
      <h3 class="list-title">Waiting for earlier messages <span class="count">{{ waitingItems.length }}</span></h3>
      <p class="hint">
        These would take the app balance below zero, so an earlier transaction is probably missing. They save automatically
        when it arrives, or use “Match SMS balance” above.
      </p>
      <div class="card waiting-list">
        <div v-for="p in waitingItems" :key="p.id" class="waiting-row">
          <span>{{ formatWhen(p.occurred_at) }}</span>
          <span class="who">{{ kindLabel(p.kind) }} · {{ p.message.counterparty || p.code }}</span>
          <span class="mono" :class="isInflow(p) ? 'positive' : 'negative'">{{ isInflow(p) ? '+' : '−' }}{{ formatCurrency(p.message.amount) }}</span>
          <button class="btn btn-ghost small" @click="dismiss(p)">Dismiss</button>
        </div>
      </div>
    </section>

    <section class="card settings-card">
      <h3 class="card-title">How M-Pesa messages are saved</h3>
      <label class="remember">
        <input type="checkbox" :checked="mpesa.settings.review_all" @change="toggleReviewAll" />
        Ask me before saving any new kind of transaction
      </label>
      <p class="hint">When off, transactions are saved straight away with a sensible category, and you can edit them later.</p>

      <h4>Remembered choices</h4>
      <p v-if="!mpesa.rules.length" class="hint">None yet. Tick “Always do this” when reviewing to teach the app.</p>
      <ul class="rules">
        <li v-for="r in mpesa.rules" :key="r.id">
          <span><strong>{{ ruleLabel(r).who }}</strong> → {{ ruleLabel(r).what }}</span>
          <button class="btn btn-ghost small" @click="removeRule(r)">Forget</button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.view {
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 880px;
}
.notice,
.drift {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 18px;
  align-items: center;
  justify-content: space-between;
}
.notice p,
.drift p {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-soft);
}
.drift {
  border-left: 4px solid var(--amber);
}
.paste textarea {
  width: 100%;
  margin-top: 8px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  font: inherit;
  font-size: 13px;
  resize: vertical;
  background: var(--card);
  color: var(--text);
}
.paste-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  margin-top: 10px;
  flex-wrap: wrap;
}
.hint {
  font-size: 12.5px;
  color: var(--text-soft);
  margin: 4px 0;
}
.summary {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  font-size: 12px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--canvas);
  border: 1px solid var(--line);
}
.chip.ok {
  background: var(--mint-soft);
  color: #1d7a44;
  border-color: transparent;
}
.chip.warn {
  background: #fff4e0;
  color: #95600b;
  border-color: transparent;
}
.chip.bad {
  background: var(--rose-soft);
  color: #a3324a;
  border-color: transparent;
}
.link-card {
  flex-direction: column;
  align-items: flex-start;
  text-decoration: none;
  color: inherit;
}
.phone-review + .phone-review {
  margin-top: 10px;
}
.raw {
  white-space: pre-wrap;
  font-size: 12px;
  background: var(--canvas);
  padding: 8px 10px;
  border-radius: 8px;
  margin: 6px 0 0;
}
.list-title {
  font-size: 15px;
  margin: 6px 0 10px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.count {
  font-size: 11px;
  background: var(--violet);
  color: #fff;
  border-radius: 999px;
  padding: 1px 8px;
}
.empty-state {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
  color: var(--text-soft);
}
.empty-state strong {
  color: var(--text);
}
.review-card {
  margin-bottom: 12px;
}
.review-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
}
.kind {
  font-weight: 700;
  font-size: 13px;
  margin-right: 8px;
}
.meta {
  font-size: 12px;
  color: var(--text-faint);
}
.amount {
  font-size: 18px;
  font-weight: 700;
  text-align: right;
}
.amount small {
  display: block;
  font-size: 11px;
  font-weight: 500;
  color: var(--text-soft);
}
.positive {
  color: #1d7a44;
}
.negative {
  color: #a3324a;
}
.who {
  margin: 6px 0 2px;
  font-weight: 600;
  font-size: 14px;
}
.review-form {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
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
.more {
  margin-top: 6px;
}
.remember {
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 13px;
  margin: 4px 0;
}
.actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  margin-top: 8px;
}
.actions .remember {
  margin-right: auto;
}
.waiting-list {
  padding: 6px 16px;
}
.waiting-row {
  display: grid;
  grid-template-columns: 90px 1fr auto auto;
  gap: 10px;
  align-items: center;
  padding: 8px 0;
  font-size: 13px;
  border-bottom: 1px solid var(--line);
}
.waiting-row:last-child {
  border-bottom: none;
}
.btn.small {
  padding: 4px 10px;
  font-size: 12px;
}
.card-title {
  font-size: 15px;
  margin: 0 0 6px;
}
.settings-card h4 {
  font-size: 13px;
  margin: 14px 0 4px;
}
.rules {
  list-style: none;
  padding: 0;
  margin: 0;
}
.rules li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px solid var(--line);
  font-size: 13px;
}
@media (max-width: 560px) {
  .chips {
    flex-wrap: nowrap;
    overflow-x: auto;
    padding-bottom: 4px;
    margin-right: -18px;
    scrollbar-width: none;
  }
  .chips button {
    flex: none;
  }
  .waiting-row {
    grid-template-columns: 1fr auto;
  }
  .waiting-row > span:first-child {
    grid-column: 1 / -1;
    font-size: 11px;
    color: var(--text-faint);
  }
}
</style>
