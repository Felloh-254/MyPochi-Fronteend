<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useMpesaStore, splitMessages } from '../stores/mpesa'
import { useAccountsStore } from '../stores/accounts'
import { useTransactionsStore } from '../stores/transactions'
import { useUiStore } from '../stores/ui'
import ErrorAlert from '../components/ErrorAlert.vue'
import { useErrorHandler } from '../utils/useErrorHandler'
import { formatCurrency, formatDate } from '../utils/format'
import { phoneSms, isAndroidApp } from '../native/mpesaSms'

// Everything is recorded automatically. This page only asks what the app
// cannot know, once per payee, and shows what was recorded lately.
const mpesa = useMpesaStore()
const accountsStore = useAccountsStore()
const transactionsStore = useTransactionsStore()
const ui = useUiStore()
const { errors, addError, dismissError } = useErrorHandler()

const INFLOW = new Set(['received', 'deposit', 'from_mshwari', 'fuliza_draw'])
const EXPENSE_CATEGORIES = ['Food', 'Transport', 'Bills', 'Rent', 'Shopping', 'Send money', 'Family', 'Health']
const INCOME_CATEGORIES = ['Money received', 'Salary', 'Business', 'Family', 'Side hustle', 'Gift']

const mpesaAccounts = computed(() => accountsStore.mpesaAccounts)

// ---- questions, grouped so one answer covers every item from a payee ----
const questions = computed(() => {
  const groups = new Map()
  for (const p of mpesa.pending) {
    if (p.reason !== 'review') continue
    const inflow = INFLOW.has(p.kind)
    const name = p.message?.counterparty || ''
    // A paybill is shared by many payees; its account number tells them apart.
    const key = name ? [name.toUpperCase(), p.message.account_ref || '', inflow].join('|') : `#${p.id}`
    if (!groups.has(key)) groups.set(key, { key, name: name || 'M-Pesa', inflow, bank: Boolean(p.message?.bank_transfer), items: [], total: 0 })
    const g = groups.get(key)
    g.items.push(p)
    g.total += Number(p.message?.amount) || 0
  }
  return [...groups.values()]
})
const waiting = computed(() => mpesa.pending.filter((p) => p.reason === 'waiting'))

function categoryChoices(g) {
  const type = g.inflow ? 'income' : 'expense'
  const suggested = g.items[0].suggestion?.category
  const used = transactionsStore.sorted.filter((t) => t.type === type).map((t) => t.category)
  const defaults = g.inflow ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
  return [...new Set([suggested, ...used, ...defaults].filter((c) => c && c !== 'Balance adjustment'))].slice(0, 8)
}

const otherAccounts = (g) => accountsStore.items.filter((a) => a.id !== g.items[0].account_id)

const busy = reactive({})
async function answer(g, choice) {
  if (busy[g.key]) return
  busy[g.key] = true
  const remember = Boolean(g.items[0].message?.counterparty)
  const ids = g.items.map((p) => p.id)
  try {
    for (const id of ids) {
      // The first answer is remembered, so the server usually settles the rest.
      if (!mpesa.pending.some((p) => p.id === id)) continue
      await mpesa.approve(id, { ...choice, remember })
    }
    ui.showToast(remember ? `Saved. ${g.name} won’t be asked about again` : 'Saved')
  } catch (e) {
    addError(e.message || 'Could not save this.')
  } finally {
    delete busy[g.key]
  }
}
async function skip(g) {
  busy[g.key] = true
  try {
    for (const p of [...g.items]) await mpesa.dismiss(p.id)
  } catch (e) {
    addError(e.message || 'Could not skip this.')
  } finally {
    delete busy[g.key]
  }
}

const switching = ref(false)
async function setReviewAll(value) {
  switching.value = true
  try {
    await mpesa.setReviewAll(value)
    if (!value) ui.showToast('Done. M-Pesa is now recorded automatically')
  } catch (e) {
    addError(e.message || 'Could not save the setting.')
  } finally {
    switching.value = false
  }
}

const recent = computed(() => transactionsStore.sorted.filter((t) => t.source === 'sms').slice(0, 8))

// ---- phone sync ----
const native = isAndroidApp()
const phone = ref(null)
const unread = ref([])
async function loadPhone() {
  if (!native) return
  try {
    ;[unread.value, phone.value] = await Promise.all([phoneSms.listReview(), phoneSms.status()])
  } catch {
    // plugin unavailable; the page still works with server data
  }
}
onMounted(loadPhone)
const statusLine = computed(() => {
  if (!native) return 'New M-Pesa transactions are recorded for you.'
  if (!phone.value) return ''
  if (phone.value.queued) return `Recording ${phone.value.queued} new ${phone.value.queued === 1 ? 'message' : 'messages'}…`
  if (!phone.value.lastSyncAt) return 'Phone sync is on.'
  return `Up to date · last checked ${new Date(phone.value.lastSyncAt).toLocaleString('en-KE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`
})
async function retryUnread() {
  await phoneSms.retryReview()
  await loadPhone()
  setTimeout(() => Promise.allSettled([loadPhone(), mpesa._afterChange()]), 5000)
}
async function forgetUnread(id) {
  await phoneSms.deleteReview(id)
  await loadPhone()
}

// ---- paste (for phones without the app) ----
const pasteText = ref('')
const pasteAccountId = ref(null)
const processing = ref(false)
const pasteResult = ref('')
const pasteUnread = ref([])
async function processPasted() {
  const bodies = splitMessages(pasteText.value)
  if (!bodies.length) return
  processing.value = true
  pasteResult.value = ''
  try {
    const { results } = await mpesa.ingest(bodies.map((body) => ({ body })), pasteAccountId.value)
    const count = (...s) => results.filter((r) => s.includes(r.status)).length
    pasteUnread.value = results.filter((r) => r.status === 'unparseable').map((r) => bodies[r.index])
    pasteResult.value = [
      `${count('posted', 'reversed')} recorded`,
      count('duplicate') && `${count('duplicate')} already recorded`,
      count('review', 'waiting') && `${count('review', 'waiting')} to answer above`,
      count('ignored', 'rejected') && `${count('ignored', 'rejected')} were not transactions`,
    ].filter(Boolean).join(' · ')
    pasteText.value = ''
  } catch (e) {
    addError(e.message || 'Could not read these messages.')
  } finally {
    processing.value = false
  }
}

function ruleText(r) {
  if (r.action === 'transfer') return `Transfer with ${accountsStore.items.find((a) => a.id === r.target_account_id)?.name || 'an account'}`
  return { ignore: 'Not recorded', review: 'Always ask me', account_movement: 'My own money' }[r.action] || r.category || r.title
}
async function removeRule(r) {
  try {
    await mpesa.deleteRule(r.id)
  } catch (e) {
    addError(e.message || 'Could not remove this.')
  }
}
</script>

<template>
  <div class="view">
    <ErrorAlert v-for="error in errors" :key="error.id" :message="error.message" :type="error.type" @dismiss="dismissError(error.id)" />

    <header>
      <h2>M-Pesa</h2>
      <p class="hint">{{ statusLine }}</p>
    </header>

    <router-link v-if="!accountsStore.loading && !mpesaAccounts.length" to="/accounts" class="card notice">
      <strong>Add your M-Pesa account to begin →</strong>
      <span class="hint">Your balance and transactions then fill in from your messages.</span>
    </router-link>
    <router-link v-else-if="native && phone && !phone.configured" to="/phone-sync" class="card notice">
      <strong>Turn on automatic recording →</strong>
      <span class="hint">Connect this phone and you never have to type an M-Pesa transaction.</span>
    </router-link>

    <section v-if="mpesa.settings.review_all" class="card notice">
      <strong>You’re being asked about every transaction</strong>
      <span class="hint">MyPochi can record and categorise them for you. You can change any of them later.</span>
      <button class="btn btn-primary" :disabled="switching" @click="setReviewAll(false)">
        {{ switching ? 'Recording…' : questions.length ? `Record all ${mpesa.reviewCount} and stop asking` : 'Record automatically' }}
      </button>
    </section>

    <section v-if="questions.length" aria-label="Quick questions">
      <h3>{{ questions.length === 1 ? 'One quick question' : `${questions.length} quick questions` }}</h3>
      <article v-for="g in questions" :key="g.key" class="card question" :aria-busy="Boolean(busy[g.key])">
        <div class="question-head">
          <div>
            <strong>{{ g.name }}</strong>
            <span class="hint">{{ g.items.length > 1 ? `${g.items.length} transactions` : formatDate(g.items[0].occurred_at) }}</span>
          </div>
          <span class="mono amount" :class="{ in: g.inflow }">{{ g.inflow ? '+' : '−' }}{{ formatCurrency(g.total) }}</span>
        </div>

        <template v-if="g.bank">
          <p>Did you move this from your own bank account?</p>
          <div class="chips">
            <button type="button" :disabled="busy[g.key]" @click="answer(g, { account_movement: 'in' })">Yes, it’s my money</button>
            <button type="button" :disabled="busy[g.key]" @click="answer(g, { category: 'Money received' })">No, someone paid me</button>
            <button type="button" :disabled="busy[g.key]" @click="answer(g, { category: 'Salary' })">It’s my salary</button>
          </div>
        </template>
        <template v-else>
          <p>What was this for?</p>
          <div class="chips">
            <button v-for="c in categoryChoices(g)" :key="c" type="button" :disabled="busy[g.key]" @click="answer(g, { category: c })">{{ c }}</button>
          </div>
          <select v-if="otherAccounts(g).length" :value="0" :disabled="busy[g.key]" :aria-label="`Own account for ${g.name}`" @change="answer(g, { transfer_account_id: Number($event.target.value) })">
            <option :value="0" disabled>It moved {{ g.inflow ? 'from' : 'to' }} my own account…</option>
            <option v-for="a in otherAccounts(g)" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select>
        </template>
        <button type="button" class="text-btn" :disabled="busy[g.key]" @click="skip(g)">Don’t record</button>
      </article>
    </section>

    <section class="card">
      <h3>Recently recorded</h3>
      <p v-if="!recent.length" class="hint">Nothing yet. Transactions appear here as M-Pesa messages arrive.</p>
      <ul v-else class="list">
        <li v-for="t in recent" :key="t.id">
          <button type="button" class="row" @click="ui.openEditTxn(t)">
            <span class="row-main"><strong>{{ t.title }}</strong><span class="hint">{{ t.type === 'transfer' ? 'Transfer' : t.category }} · {{ formatDate(t.date) }}</span></span>
            <span class="mono amount" :class="{ in: t.type === 'income' }">{{ t.type === 'income' ? '+' : '−' }}{{ formatCurrency(t.amount) }}</span>
          </button>
        </li>
      </ul>
      <p v-if="recent.length" class="hint">Wrong category? Tap it and MyPochi remembers for next time. <router-link to="/transactions">See all</router-link></p>
    </section>

    <details v-if="unread.length" class="card">
      <summary>{{ unread.length }} {{ unread.length === 1 ? 'message' : 'messages' }} couldn’t be read yet</summary>
      <p class="hint">They stay on this phone and are tried again by themselves. Your balance is not affected.</p>
      <button class="btn btn-ghost" @click="retryUnread">Try again now</button>
      <div v-for="m in unread" :key="m.id" class="raw">
        <p>{{ m.body }}</p>
        <button type="button" class="text-btn" @click="forgetUnread(m.id)">Remove</button>
      </div>
    </details>

    <details v-if="waiting.length" class="card">
      <summary>{{ waiting.length }} waiting for another account</summary>
      <p class="hint">These move money from an account whose balance here is too low. They record themselves once it is updated.</p>
      <div v-for="p in waiting" :key="p.id" class="raw">
        <p>{{ p.message.counterparty || p.code }} · {{ formatCurrency(p.message.amount) }} · {{ formatDate(p.occurred_at) }}</p>
        <button type="button" class="text-btn" @click="mpesa.dismiss(p.id)">Don’t record</button>
      </div>
    </details>

    <details class="card">
      <summary>Paste messages</summary>
      <p class="hint">For messages from another phone. The text is read and not stored.</p>
      <textarea v-model="pasteText" rows="5" aria-label="M-Pesa messages" placeholder="TKA1B2C3D4 Confirmed. You have received Ksh1,500.00 from …"></textarea>
      <select v-if="mpesaAccounts.length > 1" v-model.number="pasteAccountId" aria-label="M-Pesa account">
        <option :value="null" disabled>Which M-Pesa account?</option>
        <option v-for="a in mpesaAccounts" :key="a.id" :value="a.id">{{ a.name }}</option>
      </select>
      <button class="btn btn-primary" :disabled="processing || !pasteText.trim() || (mpesaAccounts.length > 1 && !pasteAccountId)" @click="processPasted">
        {{ processing ? 'Reading…' : 'Record' }}
      </button>
      <p v-if="pasteResult" role="status">{{ pasteResult }}</p>
      <div v-for="(body, i) in pasteUnread" :key="i" class="raw"><p><strong>Couldn’t read:</strong> {{ body }}</p></div>
    </details>

    <details class="card">
      <summary>Preferences</summary>
      <label class="check">
        <input type="checkbox" :checked="mpesa.settings.review_all" :disabled="switching" @change="setReviewAll($event.target.checked)" />
        Ask me before recording each new payee
      </label>
      <template v-if="mpesa.rules.length">
        <h4>What MyPochi remembers</h4>
        <ul class="list">
          <li v-for="r in mpesa.rules" :key="r.id" class="rule">
            <span><strong>{{ r.match_value.split('|')[0] }}</strong> → {{ ruleText(r) }}</span>
            <button type="button" class="text-btn" @click="removeRule(r)">Forget</button>
          </li>
        </ul>
      </template>
    </details>
  </div>
</template>

<style scoped>
.view { display: flex; flex-direction: column; gap: 16px; max-width: 720px; }
.hint { color: var(--text-soft); font-size: 12.5px; }
.hint a { color: var(--violet); font-weight: 600; }
h3 { font-size: 15px; margin-bottom: 10px; }
h4 { font-size: 13px; margin: 16px 0 4px; }
.card { padding: 18px; }
.notice { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; color: inherit; text-decoration: none; }
.notice .btn { margin-top: 6px; }
.question + .question { margin-top: 10px; }
.question > p { margin: 10px 0 8px; font-size: 13px; }
.question-head { display: flex; justify-content: space-between; gap: 12px; }
.question-head > div, .row-main { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
.amount { flex: none; font-weight: 700; }
.amount.in { color: var(--success-ink); }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chips button { min-height: 40px; padding: 0 14px; border: 1px solid var(--line); border-radius: 999px; background: var(--card); color: var(--text); font-size: 13px; }
.chips button:hover:not(:disabled) { border-color: var(--violet); }
.chips button:disabled { opacity: 0.5; }
.text-btn { min-height: 32px; margin-top: 6px; padding: 0; border: 0; background: none; color: var(--text-soft); font-size: 12.5px; text-decoration: underline; }
.list { margin: 0 0 8px; padding: 0; list-style: none; }
.list li { border-bottom: 1px solid var(--line); }
.list li:last-child { border-bottom: 0; }
.row { display: flex; width: 100%; min-height: 54px; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; }
.row strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rule { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 0; font-size: 13px; }
.rule .text-btn { margin: 0; }
summary { cursor: pointer; font-weight: 600; }
details[open] > summary { margin-bottom: 10px; }
details > .btn { margin-top: 10px; }
textarea, select { width: 100%; margin-top: 10px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: var(--text); font-size: 14px; }
.raw { margin-top: 10px; padding: 10px 12px; border-radius: 8px; background: var(--surface-2); font-size: 12.5px; overflow-wrap: anywhere; }
.check { display: flex; align-items: center; gap: 9px; font-size: 13px; }
</style>
