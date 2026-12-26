<script setup>
import { computed, reactive, ref } from 'vue'
import { useTransactionsStore } from '../stores/transactions'
import { useMpesaStore } from '../stores/mpesa'
import { useUiStore } from '../stores/ui'
import BaseModal from './BaseModal.vue'
import { formatCurrency, formatDate } from '../utils/format'
import { payeeRule } from '../utils/payee'

const props = defineProps({ transaction: { type: Object, required: true } })
const emit = defineEmits(['close'])

const transactions = useTransactionsStore()
const mpesa = useMpesaStore()
const ui = useUiStore()

const DEFAULTS = {
  expense: ['Food', 'Transport', 'Bills', 'Rent', 'Shopping', 'Airtime', 'Send money', 'Family', 'Health', 'Education', 'Entertainment'],
  income: ['Money received', 'Salary', 'Business', 'Family', 'Side hustle', 'Gift'],
}
const t = props.transaction
const isTransfer = t.type === 'transfer'
const form = reactive({ title: t.title || '', category: t.category || '', note: t.note || '', remember: true })
const busy = ref(false)
const confirming = ref(false)
const error = ref('')

const categories = computed(() => {
  const used = transactions.sorted.filter((x) => x.type === t.type).map((x) => x.category)
  return [...new Set([t.category, ...used, ...(DEFAULTS[t.type] || [])].filter(Boolean))].slice(0, 14)
})

// Same payee: teach the app once, and fix the ones already recorded.
const payee = payeeRule(t)
const others = computed(() => (payee
  ? transactions.items.filter((x) => x.id !== t.id && x.source === 'sms' && x.type === t.type && x.title === t.title && x.category !== form.category)
  : []))
const categoryChanged = computed(() => !isTransfer && form.category.trim() && form.category.trim() !== t.category)

async function save() {
  busy.value = true
  error.value = ''
  const category = form.category.trim()
  try {
    const same = categoryChanged.value && form.remember ? [...others.value] : []
    await transactions.update(t, { title: form.title.trim() || t.title, note: form.note.trim(), ...(isTransfer || !category ? {} : { category }) })
    if (categoryChanged.value && form.remember && payee) {
      await mpesa.saveRule({ match_kind: payee.match_kind, match_value: payee.match_value, action: 'categorize', category })
      for (const x of same) await transactions.update(x, { category })
    }
    ui.showToast(same.length ? `Saved, and updated ${same.length} more from ${payee.name}` : 'Saved')
    emit('close')
  } catch (e) {
    error.value = e.message || 'Could not save the changes.'
  } finally {
    busy.value = false
  }
}

async function remove() {
  if (!confirming.value) {
    confirming.value = true
    return
  }
  busy.value = true
  error.value = ''
  try {
    await transactions.remove(t.id)
    if (t.source === 'sms') await mpesa.refresh() // M-Pesa's balance still stands
    emit('close')
  } catch (e) {
    error.value = e.message || 'Could not delete this transaction.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <BaseModal :title="t.title || 'Transaction'" :subtitle="formatDate(t.date)" :prevent-close="busy" @close="emit('close')">
    <form class="edit" @submit.prevent="save">
      <p class="amount mono" :class="t.type">
        {{ t.type === 'income' ? '+' : '−' }}{{ formatCurrency(t.amount) }}
        <small v-if="Number(t.transaction_cost) > 0">+ {{ formatCurrency(t.transaction_cost) }} fee</small>
      </p>

      <div v-if="!isTransfer" class="field">
        <label for="edit-category">Category</label>
        <div class="chips" role="group" aria-label="Category">
          <button v-for="c in categories" :key="c" type="button" :class="{ active: form.category === c }" :aria-pressed="form.category === c" @click="form.category = c">{{ c }}</button>
        </div>
        <input id="edit-category" v-model="form.category" placeholder="Or type your own" maxlength="60" />
      </div>
      <label v-if="payee && categoryChanged" class="remember">
        <input v-model="form.remember" type="checkbox" />
        <span>Always use this for {{ payee.name }}<template v-if="others.length"> and fix {{ others.length }} earlier</template></span>
      </label>

      <div class="field">
        <label for="edit-title">Description</label>
        <input id="edit-title" v-model="form.title" maxlength="200" />
      </div>
      <div class="field">
        <label for="edit-note">Note</label>
        <input id="edit-note" v-model="form.note" maxlength="500" />
      </div>

      <p v-if="confirming" class="warn" role="alert">Delete this transaction? This can’t be undone.</p>
      <p v-if="error" class="warn" role="alert">{{ error }}</p>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost delete" :disabled="busy" @click="remove">{{ confirming ? 'Yes, delete' : 'Delete' }}</button>
        <button type="submit" class="btn btn-primary" :disabled="busy">{{ busy ? 'Saving…' : 'Save' }}</button>
      </div>
    </form>
  </BaseModal>
</template>

<style scoped>
.edit { display: flex; flex-direction: column; gap: 16px; }
.amount { font-size: 24px; font-weight: 700; }
.amount.income { color: var(--success-ink); }
.amount small { margin-left: 6px; color: var(--text-soft); font-size: 12px; font-weight: 500; }
.field { display: flex; flex-direction: column; gap: 7px; margin: 0; }
.field label { font-size: 12px; font-weight: 650; }
.chips { display: flex; flex-wrap: wrap; gap: 7px; }
.chips button { min-height: 36px; padding: 0 13px; border: 1px solid var(--line); border-radius: 999px; background: var(--card); color: var(--text); font-size: 13px; }
.chips button.active { border-color: var(--violet-deep); background: var(--violet-deep); color: #fff; }
.remember { display: flex; align-items: center; gap: 9px; font-size: 13px; }
.warn { color: var(--danger-ink); font-size: 13px; }
.delete { margin-right: auto; color: var(--danger-ink); }
</style>
