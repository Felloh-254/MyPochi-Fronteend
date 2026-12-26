<script setup>
import { formatCurrency, formatDate } from '../utils/format'

const props = defineProps({
  transaction: { type: Object, required: true },
  categoryColor: { type: String, default: '#9C9CB4' },
  accountName: { type: String, default: '' },
  showNote: { type: Boolean, default: false },
})

const emit = defineEmits(['edit'])

const categoryDisplay = () => {
  // For transfers, show "Transfer" instead of category
  if (props.transaction.type === 'transfer') {
    return 'Transfer'
  }
  return props.transaction.category || '—'
}
const titleDisplay = () => props.transaction.title || props.transaction.category || (props.transaction.type === 'income' ? 'Money received' : props.transaction.type === 'transfer' ? 'Money moved' : 'Everyday spending')
</script>

<template>
  <tr class="txn-row" @click="emit('edit', transaction)">
    <td class="txn-title">
      <button type="button" class="txn-open" :aria-label="`Edit ${titleDisplay()}`" @click.stop="emit('edit', transaction)">{{ titleDisplay() }}</button>
      <span v-if="transaction.source === 'sms'" class="src-badge" :title="transaction.external_ref ? `From M-Pesa SMS ${transaction.external_ref}` : 'From M-Pesa SMS'">SMS</span>
    </td>
    <td>
      <span class="txn-cat"><span class="dot" :style="{ background: categoryColor }"></span>{{ categoryDisplay() }}</span>
    </td>
    <td class="txn-date">{{ accountName || '—' }}</td>
    <td class="txn-date">{{ formatDate(transaction.date) }}</td>
    <td v-if="showNote" class="txn-date">{{ transaction.note || '—' }}</td>
    <td class="txn-amt mono" :class="transaction.type === 'income' ? 'positive' : 'negative'">
      {{ transaction.type === 'income' ? '+' : '−' }}{{ formatCurrency(transaction.amount) }}
      <span v-if="Number(transaction.transaction_cost) > 0" class="txn-cost">
        +{{ formatCurrency(transaction.transaction_cost) }} fee
      </span>
    </td>
  </tr>
</template>

<style scoped>
.txn-row {
  cursor: pointer;
}
.txn-row:hover {
  background: var(--surface-2);
}
.txn-open {
  border: 0;
  padding: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
}
.txn-title {
  font-weight: 600;
}
.src-badge {
  margin-left: 6px;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--mint-soft);
  color: var(--success-ink);
  vertical-align: middle;
}
.txn-cat {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-soft);
}
.txn-cat .dot {
  width: 7px;
  height: 7px;
}
.txn-amt {
  font-weight: 600;
  text-align: right;
}
.txn-amt.positive {
  color: var(--mint);
}
.txn-amt.negative {
  color: var(--rose);
}
.txn-cost {
  display: block;
  margin-top: 3px;
  color: var(--text-faint);
  font-family: system-ui, sans-serif;
  font-size: 10px;
  font-weight: 500;
}
.txn-date {
  color: var(--text-soft);
}
</style>
