<script setup>
import { computed, ref } from 'vue'
import { formatCurrency } from '../utils/format'
import { accountTheme } from '../utils/accountThemes'
import { useAccountsStore } from '../stores/accounts'
import { useMpesaStore, effectiveDrift } from '../stores/mpesa'
import Icon from './Icon.vue'

const props = defineProps({
  account: { type: Object, required: true },
})
const emit = defineEmits(['delete', 'edit'])

const accountsStore = useAccountsStore()
const mpesaStore = useMpesaStore()
const showBalance = ref(true)
const balance = computed(() => accountsStore.balanceFor(props.account.id))
const theme = computed(() => accountTheme(props.account))
const isLoan = computed(() => props.account.type === 'loan')
const drift = computed(() => effectiveDrift(accountsStore, mpesaStore, props.account.id))
const driftLabel = computed(() => {
  if (drift.value == null) return ''
  if (Math.abs(drift.value) < 1) return 'Matches your M-Pesa SMS'
  if (isLoan.value) return `SMS says you owe ${formatCurrency(Math.abs(props.account.reported_balance))}`
  return `${drift.value > 0 ? 'App shows' : 'App is short by'} ${formatCurrency(Math.abs(drift.value))}${drift.value > 0 ? ' more than SMS' : ''}`
})
// Balances kept inside this account: Fuliza owed, amounts invested in
// Ziidi, M-Shwari and similar. Zero balances are left out.
const linked = computed(() => {
  const list = Array.isArray(props.account.linked) ? props.account.linked : []
  const rows = list
    .filter((l) => Number(l.balance) > 0.004)
    .map((l) => ({
      id: l.id,
      label: l.kind === 'loan' ? `${l.name} owed` : `${l.name} invested`,
      amount: Number(l.balance),
      owed: l.kind === 'loan',
    }))
  if (!list.length && Number(props.account.fuliza_outstanding) > 0) {
    rows.push({ id: 'fuliza', label: 'Fuliza owed', amount: Number(props.account.fuliza_outstanding), owed: true })
  }
  return rows.sort((a, b) => Number(b.owed) - Number(a.owed))
})
const balanceSize = computed(() => {
  const absoluteBalance = Math.abs(balance.value)
  if (absoluteBalance >= 10000000) return 'balance-compact'
  if (absoluteBalance >= 1000000) return 'balance-small'
  return ''
})
</script>

<template>
  <div
    class="account-card"
    :class="{ 'has-linked': linked.length }"
    :style="{ '--card-start': theme.colors[0], '--card-end': theme.colors[1], '--card-ink': theme.ink }"
  >
    <div class="card-shine"></div>
    <div class="account-card-head">
      <div class="account-names">
        <span class="issuer-name">{{ theme.label }}</span>
        <span class="account-name">{{ account.name }}</span>
      </div>
      <div class="card-actions">
        <router-link
          v-if="!isLoan"
          class="icon-btn"
          :to="{ path: '/import', query: { account: account.id } }"
          aria-label="Import statement"
          title="Import statement"
        >
          <Icon name="upload" size="15" />
        </router-link>
        <button class="icon-btn" @click="emit('edit', account)" aria-label="Edit account" title="Edit account">
          <Icon name="edit" size="15" />
        </button>
        <button class="icon-btn" @click="emit('delete', account.id)" aria-label="Delete account" title="Delete account">
          <Icon name="trash" size="15" />
        </button>
      </div>
    </div>
    <div class="card-brand-row">
      <div class="card-chip" aria-hidden="true"><span></span><span></span><span></span></div>
      <div class="card-contactless" aria-hidden="true"><i></i><i></i><i></i></div>
    </div>
    <div class="account-number mono">{{ account.account_number || '••••  ••••  ••••' }}</div>
    <div class="balance-block">
      <div class="balance-heading">
        <span class="balance-label">{{ account.currency || 'KES' }} · {{ isLoan ? 'Owed' : 'Available balance' }}</span>
        <button
          type="button"
          class="balance-toggle"
          :aria-label="showBalance ? 'Hide balance' : 'Show balance'"
          :title="showBalance ? 'Hide balance' : 'Show balance'"
          @click="showBalance = !showBalance"
        >
          <Icon :name="showBalance ? 'eye' : 'eyeOff'" size="15" />
        </button>
      </div>
      <div class="account-balance mono" :class="[balanceSize, { negative: balance < 0 && !isLoan }]">
        {{ showBalance ? formatCurrency(isLoan ? Math.abs(balance) : balance) : '******' }}
      </div>
      <ul v-if="linked.length" class="linked-list">
        <li v-for="item in linked" :key="item.id" :class="{ owed: item.owed }">
          <span class="linked-label">{{ item.label }}</span>
          <span class="linked-amount mono">
            {{ showBalance ? (item.owed ? '−' : '') + formatCurrency(item.amount) : '****' }}
          </span>
        </li>
      </ul>
      <span v-if="account.held_balance > 0 && showBalance" class="held-note">
        + {{ formatCurrency(account.held_balance) }} held for fundraisers
      </span>
      <router-link
        v-if="driftLabel"
        to="/inbox"
        class="drift-badge"
        :class="{ ok: Math.abs(drift) < 1 }"
        :title="account.reported_at ? `Last SMS balance: ${formatCurrency(account.reported_balance)}` : ''"
      >
        {{ Math.abs(drift) < 1 ? '✓' : '!' }} {{ driftLabel }}
      </router-link>
    </div>
  </div>
</template>

<style scoped>
.linked-list {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: 6px 0 2px;
  padding: 6px 0 0;
  list-style: none;
  border-top: 1px dashed rgba(255, 255, 255, 0.22);
}
.linked-list li {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
  font-size: 12px;
}
.linked-label {
  overflow: hidden;
  color: rgba(255, 255, 255, 0.8);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.linked-amount {
  flex-shrink: 0;
  font-weight: 600;
}
.linked-list li.owed .linked-amount {
  color: #ffd6dc;
}
.account-card.has-linked {
  aspect-ratio: auto;
}
.held-note {
  font-size: 11px;
  opacity: 0.85;
}
.drift-badge {
  align-self: flex-start;
  margin-top: 6px;
  font-size: 11px;
  font-weight: 600;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  color: #a3324a;
  text-decoration: none;
}
.drift-badge.ok {
  color: #1d7a44;
}
.account-card {
  aspect-ratio: 1.586 / 1;
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-width: 0;
  overflow: hidden;
  min-height: 205px;
  padding: 20px 22px 17px;
  color: var(--card-ink);
  border: 1px solid rgba(255, 255, 255, 0.26);
  border-radius: 16px;
  background:
    radial-gradient(ellipse at 92% 8%, rgba(255, 255, 255, 0.2), transparent 34%),
    linear-gradient(132deg, var(--card-start), var(--card-end));
  box-shadow: 0 12px 24px color-mix(in srgb, var(--card-start) 23%, transparent), inset 0 1px rgba(255, 255, 255, 0.22);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}
.account-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 11px 24px color-mix(in srgb, var(--card-start) 26%, transparent);
}
.card-shine {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: repeating-linear-gradient(145deg, transparent 0 23px, rgba(255, 255, 255, 0.035) 24px 25px, transparent 26px 47px);
}
.account-card > *:not(.card-shine) {
  position: relative;
  z-index: 1;
}
.account-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.account-names {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.3;
}
.account-name {
  overflow: hidden;
  font-weight: 650;
  font-size: 15px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.issuer-name {
  color: rgba(255, 255, 255, 0.78);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.11em;
  text-transform: uppercase;
}
.card-actions {
  display: flex;
  gap: 3px;
  margin-left: auto;
}
.account-number {
  overflow: hidden;
  color: rgba(255, 255, 255, 0.9);
  min-height: 18px;
  font-size: 11.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.icon-btn {
  background: none;
  border: none;
  color: rgba(255, 255, 255, 0.72);
  padding: 4px;
  border-radius: 6px;
  align-self: flex-start;
}
.icon-btn:hover {
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
}
.card-chip {
  position: relative;
  display: flex;
  gap: 0;
  width: 39px;
  height: 28px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.45);
  border-radius: 6px;
  background: linear-gradient(135deg, #f4d88d, #bb8d42);
  box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.7), 0 1px 3px rgba(0, 0, 0, 0.12);
}
.card-chip span {
  width: 33.33%;
  border-right: 1px solid rgba(82, 53, 17, 0.3);
}
.card-chip span:last-child {
  border-right: 0;
}
.card-contactless {
  display: flex;
  align-items: center;
  gap: 0;
  height: 22px;
  transform: rotate(90deg);
}
.card-contactless i {
  width: 8px;
  height: 13px;
  margin-left: -4px;
  border-right: 1.5px solid rgba(255, 255, 255, 0.78);
  border-radius: 50%;
}
.card-brand-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 28px;
}
.balance-block {
  width: 100%;
  min-width: 0;
  padding-top: 4px;
  border-top: 1px solid rgba(255, 255, 255, 0.22);
}
.balance-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.balance-label {
  display: block;
  color: rgba(255, 255, 255, 0.68);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
.balance-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 27px;
  height: 27px;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.06);
  color: rgba(255, 255, 255, 0.82);
}
.balance-toggle:hover {
  background: rgba(255, 255, 255, 0.13);
  color: #fff;
}
.account-balance {
  min-width: 0;
  color: var(--card-ink);
  font-size: clamp(1.35rem, 2vw, 1.7rem);
  font-weight: 600;
  letter-spacing: -0.04em;
  line-height: 1.15;
  overflow-wrap: anywhere;
  word-break: break-word;
}
.account-balance.balance-small {
  font-size: 1.12rem;
}
.account-balance.balance-compact {
  font-size: 0.98rem;
}
.account-balance.negative {
  color: var(--rose);
}

@media (max-width: 520px) {
  .account-card {
    min-height: 190px;
    padding: 18px 18px 15px;
  }
}
</style>
