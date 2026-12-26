<script setup>
import { useBudgetsStore } from '../stores/budgets'
import { useTransactionsStore } from '../stores/transactions'
import { useSummaryStore } from '../stores/summary'
import { useAccountsStore } from '../stores/accounts'
import { useUiStore } from '../stores/ui'
import { useAuthStore } from '../stores/auth'
import { formatCurrency } from '../utils/format'
import StatCard from '../components/StatCard.vue'
import BudgetProgressRow from '../components/BudgetProgressRow.vue'
import TransactionRow from '../components/TransactionRow.vue'
import CashFlowChart from '../components/charts/CashFlowChart.vue'
import CategoryDonutChart from '../components/charts/CategoryDonutChart.vue'
import LoadingSpinner from '../components/LoadingSpinner.vue'
import ErrorAlert from '../components/ErrorAlert.vue'
import { useErrorHandler } from '../utils/useErrorHandler'

const budgetsStore = useBudgetsStore()
const transactionsStore = useTransactionsStore()
const summaryStore = useSummaryStore()
const accountsStore = useAccountsStore()
const ui = useUiStore()
const auth = useAuthStore()
const hour = new Date().getHours()
const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
const firstName = (auth.user?.name || '').split(' ')[0]
const { errors, addError, dismissError } = useErrorHandler()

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

    <div class="section-head">
      <div>
        <span class="eyebrow">Dashboard</span>
        <h2>{{ greeting }}{{ firstName ? `, ${firstName}` : '' }} 👋</h2>
        <p>A clear view of where your money stands today.</p>
      </div>
      <button class="btn btn-primary head-add" @click="ui.openTxnModal()">+ Add transaction</button>
    </div>

    <LoadingSpinner v-if="accountsStore.loading || budgetsStore.loading || summaryStore.loading" label="Loading dashboard..." />

    <div v-show="!accountsStore.loading" class="hero-row">
      <StatCard
        class="stat-card-enter-active"
        variant="hero"
        label="Total balance"
        :value="accountsStore.totalBalance"
        :delta="(transactionsStore.balance >= 0 ? '↑ ' : '↓ ') + formatCurrency(Math.abs(transactionsStore.balance)) + ' net this month'"
      />
      <StatCard
        class="stat-card-enter-active"
        variant="positive"
        label="Income this month"
        :value="transactionsStore.totalIncome"
      />
      <StatCard
        class="stat-card-enter-active"
        variant="negative"
        label="Expenses this month"
        :value="transactionsStore.totalExpenses"
      />
    </div>

    <div v-show="!budgetsStore.loading && !summaryStore.loading" class="grid-2">
      <div class="card chart-card chart-enter-active">
        <div class="card-head">
          <h3>Cash flow</h3>
          <span class="eyebrow">Last 6 months</span>
        </div>
        <CashFlowChart :monthly-data="summaryStore.monthlyData" />
      </div>
      <div class="card chart-card chart-enter-active">
        <div class="card-head">
          <h3>Where it goes</h3>
          <span class="eyebrow">By category</span>
        </div>
        <CategoryDonutChart :budgets="budgetsStore.items" />
        <ul class="legend">
          <li v-for="b in budgetsStore.items" :key="b.id">
            <span class="dot" :style="{ background: b.color }"></span>
            {{ b.name }}
            <span class="amt mono">{{ formatCurrency(b.spent) }}</span>
          </li>
        </ul>
      </div>
    </div>

    <div v-show="!accountsStore.loading" class="card content-enter">
      <div class="card-head">
        <h3>Accounts</h3>
        <router-link class="link-btn" to="/accounts">View all</router-link>
      </div>
      <ul class="legend accounts-legend">
        <li v-for="a in accountsStore.items" :key="a.id">
          <span class="dot" :style="{ background: a.color }"></span>
          {{ a.name }}
          <span class="amt mono">{{ formatCurrency(accountsStore.balanceFor(a.id)) }}</span>
        </li>
      </ul>
    </div>

    <div v-show="!budgetsStore.loading" class="card content-enter content-enter--delay-1">
      <div class="card-head">
        <h3>Budgets</h3>
        <router-link class="link-btn" to="/budgets">View all</router-link>
      </div>
      <div class="budget-mini-list">
        <BudgetProgressRow v-for="b in budgetsStore.items.slice(0, 4)" :key="b.id" :budget="b" />
      </div>
    </div>

    <div v-show="!transactionsStore.loading" class="card content-enter content-enter--delay-2">
      <div class="card-head">
        <h3>Recent transactions</h3>
        <router-link class="link-btn" to="/transactions">View all</router-link>
      </div>
      <div class="transaction-table-wrap">
        <table class="txn-table">
          <thead>
            <tr>
              <th>Transaction</th>
              <th>Category</th>
              <th>Account</th>
              <th>Date</th>
              <th style="text-align: right">Amount</th>
            </tr>
          </thead>
          <tbody>
            <TransactionRow
              v-for="t in transactionsStore.recent"
              :key="t.id"
              :transaction="t"
              :category-color="categoryColor(t.category)"
              :account-name="accountName(t.account_id)"
              @edit="ui.openEditTxn"
            />
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<style scoped>
.view {
  display: flex;
  flex-direction: column;
  gap: 22px;
  max-width: 1180px;
  min-width: 0;
  width: 100%;
}
.view > .card,
.grid-2 > .card,
.hero-row > * {
  min-width: 0;
}
.transaction-table-wrap {
  max-width: 100%;
  overflow-x: auto;
}
.hero-row {
  display: grid;
  grid-template-columns: 1.3fr 1fr 1fr;
  gap: 18px;
}

.hero-row .stat-card-enter-active {
  animation: fadeInScale 0.4s ease-out both;
}

.hero-row .stat-card-enter-active:nth-child(1) {
  animation-delay: 0.1s;
}

.hero-row .stat-card-enter-active:nth-child(2) {
  animation-delay: 0.2s;
}

.hero-row .stat-card-enter-active:nth-child(3) {
  animation-delay: 0.3s;
}

.grid-2 {
  display: grid;
  grid-template-columns: 1.4fr 1fr;
  gap: 18px;
  align-items: start;
}
.budget-mini-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.legend {
  list-style: none;
  padding: 14px 0 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.legend li {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--text-soft);
}
.legend .amt {
  margin-left: auto;
  color: var(--text);
}
.section-head .eyebrow {
  display: block;
  margin-bottom: 6px;
}
.chart-card:hover {
  box-shadow: var(--shadow-lg);
}
@media (max-width: 760px) {
  .head-add {
    display: none;
  }
  .section-head h2 {
    font-size: 23px;
  }
}

@media (max-width: 980px) {
  .hero-row {
    grid-template-columns: 1fr;
  }
  .grid-2 {
    grid-template-columns: 1fr;
  }
}
</style>
