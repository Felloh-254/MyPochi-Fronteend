<script setup>
import { reactive, computed, onMounted, ref, watch } from 'vue'
import { useTransactionsStore } from '../stores/transactions'
import { useBudgetsStore } from '../stores/budgets'
import { useAccountsStore } from '../stores/accounts'
import { useUiStore } from '../stores/ui'
import BaseModal from './BaseModal.vue'
import Icon from './Icon.vue'
import { accountTheme } from '../utils/accountThemes'

const transactionsStore = useTransactionsStore()
const budgetsStore = useBudgetsStore()
const accountsStore = useAccountsStore()
const ui = useUiStore()
const dateInput = (date = new Date()) => {
  const local = new Date(date)
  local.setMinutes(local.getMinutes() - local.getTimezoneOffset())
  return local.toISOString().slice(0, 10)
}
const today = () => dateInput()
const yesterday = () => dateInput(new Date(Date.now() - 86400000))

function emptyForm() {
  const first = accountsStore.items[0]?.id ?? null
  return { type: 'expense', amount: null, account_id: first, from_account_id: first, to_account_id: accountsStore.items.length > 1 ? accountsStore.items[1].id : null, title: '', category: '', date: today(), transaction_cost: null, note: '' }
}

const form = reactive(emptyForm())
const showDetails = ref(false)
const dateMode = ref('today')
const status = ref('idle')
const directionError = ref(false)
const error = computed(() => transactionsStore.error)
const isTransfer = computed(() => form.type === 'transfer')
const isBusy = computed(() => status.value !== 'idle')
const selectedAccount = computed(() => accountsStore.items.find((account) => account.id === (isTransfer.value ? form.from_account_id : form.account_id)))
const amountCurrency = computed(() => selectedAccount.value?.currency || 'KES')
const categorySuggestions = computed(() => {
  const fromBudgets = budgetsStore.items.map((budget) => budget.category)
  const fromTransactions = transactionsStore.items.map((transaction) => transaction.category).filter(Boolean)
  return [...new Set([...fromBudgets, ...fromTransactions])].sort()
})
const popularCategories = computed(() => categorySuggestions.value.slice(0, 5))
const actionLabel = computed(() => form.type === 'income' ? 'Save income' : form.type === 'transfer' ? 'Move money' : 'Save expense')
const dateDescription = computed(() => form.date === today() ? 'Today' : form.date === yesterday() ? 'Yesterday' : 'Custom date')

onMounted(() => { if (accountsStore.items.length === 0) accountsStore.fetch() })
watch(() => accountsStore.items, (accounts) => {
  if (!accounts.length) return
  if (!form.account_id) form.account_id = accounts[0].id
  if (!form.from_account_id) form.from_account_id = accounts[0].id
  if (!form.to_account_id && accounts.length > 1) form.to_account_id = accounts[1].id
}, { deep: true })

function chooseType(type) { form.type = type; directionError.value = false }
function chooseCategory(category) { form.category = form.category === category ? '' : category }
function accountColor(account) { return accountTheme(account).colors[0] }
function chooseDate(mode) {
  dateMode.value = mode
  if (mode === 'today') form.date = today()
  if (mode === 'yesterday') form.date = yesterday()
}
function reset() { Object.assign(form, emptyForm()); showDetails.value = false; dateMode.value = 'today'; directionError.value = false }
function close() { if (!isBusy.value) ui.txnModalOpen = false }

async function submit() {
  if (!form.type || (isTransfer.value && (!form.from_account_id || !form.to_account_id))) { directionError.value = true; return }
  if (!isTransfer.value && !form.account_id) { transactionsStore.error = 'Choose an account for this transaction.'; return }
  if (!form.amount || Number(form.amount) <= 0 || isBusy.value) return
  status.value = 'submitting'
  try {
    const payload = {
      type: form.type,
      amount: Number(form.amount),
      ...(isTransfer.value
        ? { from_account_id: form.from_account_id, to_account_id: form.to_account_id, ...(form.transaction_cost ? { transaction_cost: Number(form.transaction_cost) } : {}) }
        : { account_id: form.account_id, ...(form.category.trim() ? { category: form.category.trim() } : {}), ...(form.type === 'expense' && form.transaction_cost ? { transaction_cost: Number(form.transaction_cost) } : {}) }),
      ...(form.title.trim() ? { title: form.title.trim() } : {}),
      ...(form.date ? { date: form.date } : {}),
      ...(form.note.trim() ? { note: form.note.trim() } : {}),
    }
    await transactionsStore.create(payload)
    status.value = 'success'
    setTimeout(() => { reset(); status.value = 'idle'; ui.txnModalOpen = false }, 500)
  } catch { status.value = 'idle' }
}
</script>

<template>
  <BaseModal title="Add a transaction" subtitle="Keep it simple. You can always add more later." :prevent-close="isBusy" @close="close">
    <form class="txn-form" @submit.prevent="submit">
      <fieldset class="txn-fieldset" :disabled="isBusy">
        <div class="type-picker" role="group" aria-label="What kind of transaction is this?">
          <button type="button" :class="{ active: form.type === 'expense' }" @click="chooseType('expense')"><span class="type-icon expense-icon">−</span><span>Spent</span></button>
          <button type="button" :class="{ active: form.type === 'income' }" @click="chooseType('income')"><span class="type-icon income-icon">+</span><span>Received</span></button>
          <button type="button" :class="{ active: form.type === 'transfer' }" @click="chooseType('transfer')"><Icon name="repeat" size="15" /><span>Moved</span></button>
        </div>

        <div class="amount-card">
          <label for="transaction-amount">How much?</label>
          <div class="amount-input-wrap"><span class="currency-prefix">{{ amountCurrency }}</span><input id="transaction-amount" v-model.number="form.amount" type="number" min="0.01" step="0.01" placeholder="0.00" inputmode="decimal" autofocus required /></div>
        </div>

        <div v-if="!isTransfer" class="field primary-field">
          <div class="field-heading"><label>Which account?</label><span class="helper-text">{{ selectedAccount?.name || 'Choose one' }}</span></div>
          <div class="account-picker" role="group" aria-label="Choose an account">
            <button v-for="account in accountsStore.items" :key="account.id" type="button" :class="{ active: form.account_id === account.id }" @click="form.account_id = account.id">
              <span class="account-dot" :style="{ background: accountColor(account) }"></span>
              <span>{{ account.name }}</span>
              <Icon v-if="form.account_id === account.id" name="check" size="14" />
            </button>
          </div>
          <select id="transaction-account" v-model.number="form.account_id" required class="sr-only"><option :value="null" disabled>Choose an account</option><option v-for="account in accountsStore.items" :key="account.id" :value="account.id">{{ account.name }}</option></select>
        </div>
        <div v-else class="transfer-fields">
          <div class="field"><label for="transfer-from">From</label><select id="transfer-from" v-model.number="form.from_account_id" required><option v-for="account in accountsStore.items" :key="account.id" :value="account.id">{{ account.name }}</option></select></div>
          <div class="transfer-arrow" aria-hidden="true">→</div>
          <div class="field"><label for="transfer-to">To</label><select id="transfer-to" v-model.number="form.to_account_id" required><option v-for="account in accountsStore.items" :key="account.id" :value="account.id">{{ account.name }}</option></select></div>
        </div>

        <div class="quick-field-row">
          <div class="quick-field">
            <div class="field-heading"><label>When did it happen?</label><span class="helper-text">{{ dateDescription }}</span></div>
            <div class="date-picker" role="group" aria-label="Transaction date">
              <button type="button" :class="{ active: dateMode === 'today' }" @click="chooseDate('today')">Today</button>
              <button type="button" :class="{ active: dateMode === 'yesterday' }" @click="chooseDate('yesterday')">Yesterday</button>
              <button type="button" :class="{ active: dateMode === 'custom' }" @click="chooseDate('custom')">Choose date</button>
            </div>
            <input v-if="dateMode === 'custom'" id="transaction-date" v-model="form.date" class="custom-date" type="date" :max="today()" aria-label="Choose transaction date" />
          </div>
          <div v-if="isTransfer || form.type === 'expense'" class="quick-field fee-field">
            <div class="field-heading"><label for="transaction-cost">Fee <span class="helper-text">Optional</span></label><span class="helper-text">Service charge</span></div>
            <div class="fee-input-wrap"><span class="currency-prefix">{{ amountCurrency }}</span><input id="transaction-cost" v-model.number="form.transaction_cost" type="number" min="0" step="0.01" placeholder="0.00" inputmode="decimal" /></div>
          </div>
        </div>

        <div v-if="!isTransfer && popularCategories.length" class="quick-categories">
          <div class="field-heading"><label>What was it for?</label><span class="helper-text">Optional</span></div>
          <div class="category-picker">
            <button v-for="category in popularCategories" :key="category" type="button" :class="{ active: form.category === category }" @click="chooseCategory(category)">{{ category }}</button>
          </div>
        </div>

        <button type="button" class="details-toggle" :aria-expanded="showDetails" @click="showDetails = !showDetails"><span>{{ showDetails ? 'Hide extra details' : 'Add a note or details' }}</span><span class="details-toggle-icon">{{ showDetails ? '−' : '+' }}</span></button>
        <div v-if="showDetails" class="details-panel">
          <div class="field-row">
            <div class="field"><label for="transaction-title">Description <span>Optional</span></label><input id="transaction-title" v-model="form.title" placeholder="e.g. Groceries" autocomplete="off" /></div>
            <div v-if="!isTransfer" class="field"><label for="transaction-category">Category <span>Optional</span></label><input id="transaction-category" v-model="form.category" list="category-options" placeholder="e.g. Food" /><datalist id="category-options"><option v-for="category in categorySuggestions" :key="category" :value="category" /></datalist></div>
          </div>
          <div class="field"><label for="transaction-note">Note <span>Optional</span></label><input id="transaction-note" v-model="form.note" placeholder="Anything worth remembering?" /></div>
        </div>

        <p v-if="directionError" class="field-error" role="alert">Choose a transaction type and complete the account details.</p>
        <p v-if="error" class="field-error" role="alert">{{ error }}</p>
        <div class="modal-actions"><button type="button" class="btn btn-ghost" @click="close">Cancel</button><button type="submit" class="btn btn-primary btn-submit" :disabled="isBusy" :aria-busy="status === 'submitting'"><span v-if="status === 'submitting'" class="btn-spinner" aria-hidden="true"></span><Icon v-else-if="status === 'success'" name="check" size="15" /><span>{{ status === 'submitting' ? 'Saving…' : status === 'success' ? 'Saved' : actionLabel }}</span></button></div>
      </fieldset>
    </form>
  </BaseModal>
</template>

<style scoped>
.txn-form { padding-top: 2px; }
.txn-fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
.type-picker { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 18px; padding: 5px; border: 1px solid var(--line); border-radius: 13px; background: var(--surface-2); }
.type-picker button { display: flex; min-height: 42px; align-items: center; justify-content: center; gap: 7px; border: 1px solid transparent; border-radius: 9px; background: transparent; color: var(--text-soft); font-size: 12px; font-weight: 650; }
.type-picker button.active { border-color: var(--line); background: var(--card); color: var(--ink); box-shadow: var(--shadow-sm); }
.type-picker button.active :deep(svg) { color: var(--violet); }
.type-icon { display: grid; width: 22px; height: 22px; place-items: center; border-radius: 50%; font-size: 17px; line-height: 1; }
.expense-icon { background: var(--rose-soft); color: var(--rose); }
.income-icon { background: var(--mint-soft); color: var(--success-ink); }
.amount-card { padding: 16px; border: 1px solid var(--line); border-radius: 13px; background: var(--accent-soft); }
.amount-card label, .field label { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: var(--text-soft); font-size: 12px; font-weight: 650; }
.amount-input-wrap { display: flex; min-height: 52px; align-items: center; margin-top: 7px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); }
.amount-input-wrap:focus-within { border-color: var(--violet); box-shadow: var(--ring); }
.currency-prefix { padding-left: 13px; color: var(--text-soft); font-size: 12px; font-weight: 700; }
.amount-input-wrap input { width: 100%; min-width: 0; border: 0; background: transparent; box-shadow: none !important; font-size: 21px; font-weight: 700; font-variant-numeric: tabular-nums; }
.amount-input-wrap input:focus { outline: none; }
.primary-field, .transfer-fields { margin-top: 16px; }
.quick-field-row { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(145px, .65fr); gap: 12px; margin-top: 18px; }
.quick-field { min-width: 0; }
.field-heading { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
.field-heading label { margin: 0; }
.helper-text { color: var(--text-faint); font-size: 11px; }
.account-picker { display: flex; flex-wrap: wrap; gap: 8px; }
.account-picker button { display: inline-flex; min-height: 42px; align-items: center; gap: 7px; padding: 0 11px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-2); color: var(--text-soft); font-size: 12px; font-weight: 600; transition: border-color .15s ease, background .15s ease, color .15s ease, transform .1s ease; }
.account-picker button:hover { border-color: var(--line-strong); background: var(--card); }
.account-picker button:active { transform: scale(.98); }
.account-picker button.active { border-color: var(--violet); background: var(--accent-soft); color: var(--ink); box-shadow: var(--ring); }
.account-picker button :deep(svg) { color: var(--violet); }
.account-dot { width: 8px; height: 8px; border-radius: 50%; }
.date-picker { display: flex; flex-wrap: wrap; gap: 6px; }
.date-picker button { min-height: 36px; padding: 0 10px; border: 1px solid var(--line); border-radius: 9px; background: var(--card); color: var(--text-soft); font-size: 11px; font-weight: 600; }
.date-picker button:hover, .date-picker button.active { border-color: var(--violet); background: var(--accent-soft); color: var(--accent-ink); }
.custom-date { width: 100%; min-height: 38px; margin-top: 7px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 9px; background: var(--card); color: var(--text); font-size: 12px; }
.custom-date:focus { border-color: var(--violet); box-shadow: var(--ring); outline: none; }
.fee-input-wrap { display: flex; min-height: 36px; align-items: center; border: 1px solid var(--line); border-radius: 9px; background: var(--card); }
.fee-input-wrap:focus-within { border-color: var(--violet); box-shadow: var(--ring); }
.fee-input-wrap .currency-prefix { padding-left: 10px; font-size: 11px; }
.fee-input-wrap input { width: 100%; min-width: 0; padding: 8px 9px 8px 5px; border: 0; background: transparent; font-size: 12px; }
.fee-input-wrap input:focus { outline: none; }
.quick-categories { margin-top: 16px; }
.category-picker { display: flex; flex-wrap: wrap; gap: 7px; }
.category-picker button { min-height: 32px; padding: 0 11px; border: 1px solid var(--line); border-radius: 18px; background: var(--card); color: var(--text-soft); font-size: 11px; font-weight: 600; }
.category-picker button:hover, .category-picker button.active { border-color: var(--violet); background: var(--accent-soft); color: var(--accent-ink); }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.field { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.field label span { color: var(--text-faint); font-size: 11px; font-weight: 500; }
.field input, .field select { min-height: 44px; border-color: var(--line); border-radius: 10px; background: var(--card); font-size: 13px; }
.field input:focus, .field select:focus { border-color: var(--violet); box-shadow: var(--ring); }
.transfer-fields { display: grid; grid-template-columns: 1fr auto 1fr; align-items: end; gap: 9px; }
.transfer-arrow { padding-bottom: 13px; color: var(--violet); font-size: 18px; font-weight: 700; }
.details-toggle { display: flex; width: 100%; align-items: center; justify-content: space-between; margin-top: 18px; padding: 12px 0; border: 0; border-top: 1px dashed var(--line); background: transparent; color: var(--violet-deep); font-size: 12px; font-weight: 650; text-align: left; }
.details-toggle-icon { display: grid; width: 22px; height: 22px; place-items: center; border: 1px solid var(--line); border-radius: 50%; font-size: 16px; }
.details-panel { display: flex; flex-direction: column; gap: 14px; padding: 4px 0 2px; animation: panel-in 0.16s ease-out; }
.field-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.field-error { margin-top: 14px; padding: 10px 12px; border: 1px solid var(--danger-line); border-radius: 9px; background: var(--rose-soft); color: var(--danger-ink); font-size: 12px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; padding-top: 17px; border-top: 1px solid var(--line); }
.btn-submit { min-width: 130px; min-height: 42px; justify-content: center; gap: 8px; border-radius: 10px; }
.btn-submit:disabled { cursor: not-allowed; opacity: 0.8; }
.txn-fieldset:disabled .field input, .txn-fieldset:disabled .field select, .txn-fieldset:disabled button { cursor: not-allowed; opacity: 0.65; }
@keyframes panel-in { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: translateY(0); } }
@media (max-width: 560px) { .type-picker button { gap: 4px; font-size: 11px; } .type-icon { width: 20px; height: 20px; } .field-row, .quick-field-row { grid-template-columns: 1fr; } .transfer-fields { grid-template-columns: 1fr; gap: 8px; } .transfer-arrow { display: none; } .modal-actions .btn { flex: 1; justify-content: center; } .account-picker button { flex: 1 1 calc(50% - 8px); justify-content: center; } }
@media (prefers-reduced-motion: reduce) { .details-panel { animation: none; } }
</style>
