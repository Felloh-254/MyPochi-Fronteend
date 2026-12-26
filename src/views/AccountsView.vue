<script setup>
import { useAccountsStore } from '../stores/accounts'
import { useUiStore } from '../stores/ui'
import AccountCard from '../components/AccountCard.vue'
import NewAccountModal from '../components/NewAccountModal.vue'
import LoadingSpinner from '../components/LoadingSpinner.vue'
import ErrorAlert from '../components/ErrorAlert.vue'
import { useErrorHandler } from '../utils/useErrorHandler'
import { ref } from 'vue'
import { EMPTY_ACCOUNTS_IMAGE } from '../utils/imagery'
import { formatCurrency } from '../utils/format'

const accountsStore = useAccountsStore()
const ui = useUiStore()
const editingAccount = ref(null)
const { errors, addError, dismissError } = useErrorHandler()

function handleDelete(id) {
  accountsStore.remove(id)
}

function openNewAccount() {
  editingAccount.value = null
  ui.openAccountModal()
}

function openEditAccount(account) {
  editingAccount.value = account
  ui.openAccountModal()
}

function closeAccountModal() {
  editingAccount.value = null
}
</script>

<template>
  <div class="view">
    <ErrorAlert
      v-for="error in errors"
      :key="error.id"
      :message="error.message"
      :type="error.type"
      :action="error.action"
      @dismiss="dismissError(error.id)"
    />

    <div class="section-head">
      <div>
        <h2>Accounts</h2>
        <p>M-Pesa, bank, cash, savings — every wallet your money moves through.</p>
      </div>
      <button class="btn btn-primary" @click="openNewAccount">+ New account</button>
    </div>

    <div v-if="!accountsStore.loading && accountsStore.items.length" class="net-strip">
      <div><span class="eyebrow">Net worth</span><strong class="mono">{{ formatCurrency(accountsStore.totalBalance) }}</strong></div>
      <div><span class="eyebrow">Accounts</span><strong class="mono">{{ accountsStore.items.length }}</strong></div>
      <div v-if="accountsStore.totalOwed > 0"><span class="eyebrow">Owed</span><strong class="mono owed">{{ formatCurrency(accountsStore.totalOwed) }}</strong></div>
    </div>

    <LoadingSpinner v-if="accountsStore.loading" label="Loading your accounts..." />

    <div v-show="!accountsStore.loading" class="account-grid">
      <AccountCard
        v-for="a in accountsStore.items"
        :key="a.id"
        :account="a"
        class="card-grid-enter-active"
        @delete="handleDelete"
        @edit="openEditAccount"
      />
    </div>

    <div v-if="!accountsStore.loading && accountsStore.items.length === 0" class="empty-accounts card">
      <div class="empty-photo"><img :src="EMPTY_ACCOUNTS_IMAGE" alt="" loading="lazy" /></div>
      <div class="empty-copy">
        <h3>Add your first account</h3>
        <p>Start with M-Pesa or your bank. Linking transactions to where the money actually is makes every balance add up.</p>
        <button class="btn btn-primary" @click="openNewAccount">+ Add an account</button>
      </div>
    </div>
  </div>

  <NewAccountModal v-if="ui.accountModalOpen" :account="editingAccount" @close="closeAccountModal" />
</template>

<style scoped>
.view {
  display: flex;
  flex-direction: column;
  gap: 22px;
  max-width: 1180px;
}

.account-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
}

.account-grid .card-grid-enter-active {
  animation: fadeInUp 0.5s ease-out both;
}

.account-grid .card-grid-enter-active:nth-child(1) {
  animation-delay: 0s;
}

.account-grid .card-grid-enter-active:nth-child(2) {
  animation-delay: 0.08s;
}

.account-grid .card-grid-enter-active:nth-child(3) {
  animation-delay: 0.16s;
}

.account-grid .card-grid-enter-active:nth-child(4) {
  animation-delay: 0.24s;
}

.account-grid .card-grid-enter-active:nth-child(5) {
  animation-delay: 0.32s;
}

.account-grid .card-grid-enter-active:nth-child(6) {
  animation-delay: 0.4s;
}

.account-grid .card-grid-enter-active:nth-child(n + 7) {
  animation-delay: 0.48s;
}

.net-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 36px;
  padding: 14px 20px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  box-shadow: var(--shadow-sm);
  animation: fadeInUp 0.4s var(--ease) both;
}
.net-strip > div {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.net-strip strong {
  font-size: 18px;
  font-weight: 600;
  color: var(--ink);
}
.net-strip .owed {
  color: var(--danger-ink);
}
.empty-accounts {
  display: grid;
  grid-template-columns: 300px 1fr;
  align-items: center;
  gap: 28px;
  padding: 14px;
  animation: fadeInUp 0.45s var(--ease) both;
}
.empty-photo {
  height: 190px;
  overflow: hidden;
  border-radius: 12px;
  background: var(--hero-bg);
}
.empty-photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.empty-copy h3 {
  font-size: 20px;
}
.empty-copy p {
  max-width: 420px;
  margin: 8px 0 18px;
  color: var(--text-soft);
  font-size: 13.5px;
  line-height: 1.6;
}
@media (max-width: 640px) {
  .empty-accounts {
    grid-template-columns: 1fr;
    gap: 16px;
  }
  .empty-copy {
    padding: 0 8px 8px;
  }
}
</style>
