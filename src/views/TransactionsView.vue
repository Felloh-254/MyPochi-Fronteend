<script setup>
import { ref, computed } from 'vue'
import { useTransactionsStore } from '../stores/transactions'
import { useBudgetsStore } from '../stores/budgets'
import { useAccountsStore } from '../stores/accounts'
import { useUiStore } from '../stores/ui'
import ErrorAlert from '../components/ErrorAlert.vue'
import LoadingSpinner from '../components/LoadingSpinner.vue'
import { useErrorHandler } from '../utils/useErrorHandler'
import TransactionRow from '../components/TransactionRow.vue'

const transactionsStore = useTransactionsStore()
const budgetsStore = useBudgetsStore()
const accountsStore = useAccountsStore()
const ui = useUiStore()
const { errors, addError, dismissError } = useErrorHandler()

const filter = ref('all')

const filtered = computed(() => {
  let list = transactionsStore.sorted
  if (filter.value !== 'all') list = list.filter((t) => t.type === filter.value)
  const q = ui.searchQuery.trim().toLowerCase()
  if (q) list = list.filter((t) => t.title.toLowerCase().includes(q) || (t.category || '').toLowerCase().includes(q))
  return list
})

function categoryColor(catName) {
  const b = budgetsStore.items.find((x) => x.category === catName || x.name === catName)
  return b ? b.color : '#9C9CB4'
}

function accountName(accountId) {
  return accountsStore.items.find((a) => a.id === accountId)?.name ?? ''
}
</script>

<template>
  <div class="view">
    <ErrorAlert
      v-for="error in errors"
      :key="error.id"
      :message="error.message"
      :type="error.type"
      @dismiss="dismissError(error.id)"
    />
    <ErrorAlert
      v-if="transactionsStore.error"
      :message="transactionsStore.error"
      type="error"
    />

    <div class="section-head">
      <div>
        <h2>Transactions</h2>
        <p>See where your money is going, without the busywork.</p>
      </div>
      <button class="btn btn-primary" @click="ui.openTxnModal()">+ Quick entry</button>
    </div>

    <div class="transaction-toolbar content-enter">
      <div class="filter-row">
        <button v-for="f in ['all', 'income', 'expense', 'transfer']" :key="f" :class="{ active: filter === f }" @click="filter = f">
          {{ f }}
        </button>
      </div>
      <span class="transaction-count">{{ filtered.length }} {{ filtered.length === 1 ? 'entry' : 'entries' }}</span>
    </div>

    <LoadingSpinner v-if="transactionsStore.loading" size="small" label="Loading transactions…" />

    <div v-else class="card content-enter content-enter--delay-1 transaction-card">
      <div v-if="filtered.length" class="transaction-table-scroll" role="region" aria-label="Transactions table" tabindex="0">
        <table class="txn-table">
          <thead>
            <tr>
              <th>Transaction</th>
              <th>Category</th>
              <th>Account</th>
              <th>Date</th>
              <th>Note</th>
              <th style="text-align: right">Amount</th>
            </tr>
          </thead>
          <tbody>
            <TransactionRow
              v-for="t in filtered"
              :key="t.id"
              :transaction="t"
              :category-color="categoryColor(t.category)"
              :account-name="accountName(t.account_id)"
              show-note
              @edit="ui.openEditTxn"
              class="table-row-enter-active"
            />
          </tbody>
        </table>
      </div>
      <div class="empty-state" v-else>
        <span class="empty-icon">✦</span>
        <strong>{{ ui.searchQuery || filter !== 'all' ? 'Nothing here yet' : 'Your money story starts here' }}</strong>
        <p>{{ ui.searchQuery || filter !== 'all' ? 'Try another filter or search term.' : 'Add your first transaction and keep your day-to-day spending in view.' }}</p>
        <button v-if="!ui.searchQuery && filter === 'all'" class="btn btn-primary" @click="ui.openTxnModal()">Add your first transaction</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.view {
  display: flex;
  flex-direction: column;
  gap: 22px;
  width: 100%;
  min-width: 0;
  max-width: 1180px;
}

.transaction-card {
  min-width: 0;
  padding: 8px 22px 22px;
}
.transaction-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
.transaction-count { color: var(--text-faint); font-size: 12px; }
.empty-state { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 58px 20px; text-align: center; }
.empty-icon { display: grid; width: 44px; height: 44px; place-items: center; margin-bottom: 4px; border-radius: 14px; background: var(--accent-soft); color: var(--violet); font-size: 20px; }
.empty-state strong { color: var(--ink); font-size: 15px; }
.empty-state p { max-width: 330px; color: var(--text-soft); font-size: 13px; line-height: 1.5; }
.empty-state .btn { margin-top: 8px; }

.transaction-table-scroll {
  max-width: 100%;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  -webkit-overflow-scrolling: touch;
}

.transaction-table-scroll:focus-visible {
  outline: 2px solid var(--violet);
  outline-offset: 2px;
}

.transaction-table-scroll .txn-table {
  min-width: 760px;
}

@media (max-width: 640px) {
  .transaction-toolbar { align-items: flex-start; flex-direction: column; }
  .transaction-card {
    padding: 8px 12px 16px;
  }
}
</style>
