<script setup>
import { reactive, computed, ref, nextTick } from 'vue'
import { useAccountsStore } from '../stores/accounts'
import { useUiStore } from '../stores/ui'
import { CURRENCIES } from '../utils/currencies'
import { INSTITUTIONS, INSTITUTION_GROUPS, institutionFor, defaultAccountName } from '../utils/institutions'
import BaseModal from './BaseModal.vue'
import Icon from './Icon.vue'
import { GROUP_IMAGES } from '../utils/imagery'

const GROUP_BLURBS = {
  mobile: 'Synced from your SMS',
  bank: 'Import PDF or CSV statements',
  savings: 'Cash, Saccos and money market funds',
  loan: 'Track what you owe',
}

const props = defineProps({
  account: { type: Object, default: null },
})
const emit = defineEmits(['close'])
const accountsStore = useAccountsStore()
const ui = useUiStore()

const editing = computed(() => Boolean(props.account))
const isLoanAccount = props.account?.type === 'loan'

// Step 1 picks the institution; step 2 asks only for what that one needs.
const institution = ref(props.account ? institutionFor(props.account) : null)
const step = ref(institution.value ? 'details' : 'pick')
const query = ref('')
const showMore = ref(false)
const numberInput = ref(null)

const form = reactive({
  name: props.account?.name || '',
  account_number: props.account?.account_number || '',
  // Loans are stored as a negative balance; the form shows the amount owed.
  balance: props.account ? Math.abs(props.account.balance ?? 0) : null,
  currency: props.account?.currency || 'KES',
})

const submitting = computed(() => accountsStore.loading)
const error = computed(() => accountsStore.error)

const groups = computed(() => {
  const q = query.value.trim().toLowerCase()
  return INSTITUTION_GROUPS.map((g) => ({
    ...g,
    items: INSTITUTIONS.filter((i) => i.group === g.key)
      // A loan can't become a wallet (the sign of its balance differs).
      .filter((i) => !editing.value || (i.group === 'loan') === isLoanAccount)
      .filter((i) => !q || i.label.toLowerCase().includes(q) || i.matches?.some((m) => m.includes(q))),
  })).filter((g) => g.items.length)
})

const inst = computed(() => institution.value)
const isLoan = computed(() => inst.value?.group === 'loan')
const autoName = computed(() => defaultAccountName(inst.value, form.account_number))
const title = computed(() => {
  if (step.value === 'pick') return editing.value ? 'Change institution' : 'Add an account'
  return editing.value ? 'Edit account' : `Add ${inst.value?.label || 'account'}`
})
const subtitle = computed(() => (step.value === 'pick' ? 'What are you adding?' : ''))

async function pick(item) {
  accountsStore.error = null
  institution.value = item
  step.value = 'details'
  showMore.value = false
  await nextTick()
  numberInput.value?.focus()
}

function close() {
  accountsStore.error = null
  ui.accountModalOpen = false
  emit('close')
}

async function submit() {
  const i = inst.value
  if (!i) return
  const payload = {
    name: form.name.trim() || autoName.value,
    type: i.group === 'loan' ? 'loan' : i.type,
    provider: i.provider || '',
    lender: i.lender || '',
    institution: i.key,
    account_number: i.noNumber ? null : form.account_number.trim() || null,
    balance: Number(form.balance) || 0,
    currency: form.currency,
  }
  try {
    if (editing.value) await accountsStore.update(props.account.id, payload)
    else await accountsStore.create(payload)
    close()
  } catch {
    // The store holds the message; keep the form open so it can be fixed.
  }
}
</script>

<template>
  <BaseModal :title="title" :subtitle="subtitle" :prevent-close="submitting" @close="close">
    <!-- Step 1: what is it? -->
    <div v-if="step === 'pick'" class="picker">
      <div class="picker-search-wrap">
        <Icon name="search" size="16" />
        <input v-model="query" class="picker-search" type="search" placeholder="Search banks, wallets, lenders" aria-label="Search institutions" />
      </div>
      <section v-for="(g, gi) in groups" :key="g.key" class="picker-group" :style="{ '--i': gi }">
        <header class="group-banner">
          <img :src="GROUP_IMAGES[g.key]" alt="" />
          <div class="group-banner-text">
            <h4>{{ g.label }}</h4>
            <span>{{ GROUP_BLURBS[g.key] }}</span>
          </div>
        </header>
        <div class="tiles">
          <button v-for="item in g.items" :key="item.key" type="button" class="tile" @click="pick(item)">
            <span class="badge" :style="{ '--a': item.colors[0], '--b': item.colors[1] }">{{ item.short }}</span>
            <span class="tile-label">{{ item.label }}</span>
          </button>
        </div>
      </section>
      <p v-if="!groups.length" class="empty">Nothing matches “{{ query }}”. Try “Other bank”.</p>
      <div v-if="editing" class="modal-actions">
        <button type="button" class="btn btn-ghost" @click="step = 'details'">Back</button>
      </div>
    </div>

    <!-- Step 2: only the details that matter for this institution -->
    <form v-else @submit.prevent="submit">
      <div class="chosen">
        <span class="badge" :style="{ '--a': inst.colors[0], '--b': inst.colors[1] }">{{ inst.short }}</span>
        <div class="chosen-text">
          <strong>{{ inst.label }}</strong>
          <small v-if="inst.imports">Import: {{ inst.imports }}</small>
        </div>
        <button type="button" class="link-btn" @click="step = 'pick'">Change</button>
      </div>

      <div v-if="inst.askName" class="field">
        <label for="account-name">Name</label>
        <input id="account-name" v-model="form.name" :placeholder="inst.group === 'loan' ? 'e.g. Zenka' : 'e.g. Stima Sacco'" required />
      </div>

      <div v-if="!inst.noNumber" class="field">
        <label for="account-number">
          {{ inst.numberLabel }}
          <span v-if="!inst.numberRequired" class="optional">Optional</span>
        </label>
        <input
          id="account-number"
          ref="numberInput"
          v-model="form.account_number"
          inputmode="numeric"
          autocomplete="off"
          :placeholder="inst.numberPlaceholder"
          :required="inst.numberRequired"
        />
      </div>

      <div class="field">
        <label for="account-balance">{{ isLoan ? 'Amount you owe now' : 'Current balance' }} <span v-if="!editing" class="optional">Optional</span></label>
        <input id="account-balance" v-model.number="form.balance" type="number" min="0" step="0.01" placeholder="0.00" :disabled="editing" />
        <p v-if="editing" class="field-hint">Balances change through transactions. To correct one, record an adjustment.</p>
        <p v-else-if="inst.imports" class="field-hint">Leave it empty if you'll import a statement; the statement sets it.</p>
      </div>

      <p v-if="inst.hint" class="note">{{ inst.hint }}</p>

      <button type="button" class="more-toggle" :aria-expanded="showMore" @click="showMore = !showMore">
        {{ showMore ? '▾' : '▸' }} More options
      </button>
      <div v-if="showMore" class="more">
        <div v-if="!inst.askName" class="field">
          <label for="account-name-more">Name</label>
          <input id="account-name-more" v-model="form.name" :placeholder="autoName" />
        </div>
        <div class="field">
          <label for="account-currency">Currency</label>
          <select id="account-currency" v-model="form.currency">
            <option v-for="c in CURRENCIES" :key="c.code" :value="c.code">{{ c.code }} · {{ c.name }}</option>
          </select>
        </div>
      </div>

      <p v-if="error" class="field-error" role="alert">{{ error }}</p>

      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" :disabled="submitting" @click="close">Cancel</button>
        <button type="submit" class="btn btn-primary submit-button" :disabled="submitting" :aria-busy="submitting">
          <span v-if="submitting" class="btn-spinner" aria-hidden="true"></span>
          {{ submitting ? 'Saving…' : editing ? 'Save changes' : 'Add account' }}
        </button>
      </div>
    </form>
  </BaseModal>
</template>

<style scoped>
.picker {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.picker-search-wrap {
  position: relative;
  color: var(--text-faint);
}
.picker-search-wrap svg {
  position: absolute;
  left: 13px;
  top: 50%;
  transform: translateY(-50%);
}
.picker-search {
  width: 100%;
  height: 44px;
  padding: 0 14px 0 38px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text);
  font-size: 14px;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
}
.picker-search:focus {
  outline: none;
  border-color: var(--violet);
  background: var(--card);
  box-shadow: var(--ring);
}
.picker-group {
  animation: group-in 0.45s var(--ease) both;
  animation-delay: calc(var(--i) * 60ms);
}
@keyframes group-in {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: none; }
}
/* Photo banner per group; the gradient underneath shows while it loads or offline. */
.group-banner {
  position: relative;
  display: flex;
  align-items: flex-end;
  height: 76px;
  margin-bottom: 10px;
  overflow: hidden;
  border-radius: 14px;
  background: var(--hero-bg);
  isolation: isolate;
}
.group-banner img {
  position: absolute;
  inset: 0;
  z-index: -2;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.6s var(--ease);
}
.picker-group:hover .group-banner img {
  transform: scale(1.05);
}
.group-banner::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(90deg, rgba(20, 15, 60, 0.92) 0%, rgba(20, 15, 60, 0.62) 55%, rgba(20, 15, 60, 0.38) 100%);
}
.group-banner-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 14px 11px;
  color: #fff;
}
.group-banner h4 {
  margin: 0;
  font-family: 'Space Grotesk', sans-serif;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.group-banner span {
  color: rgba(255, 255, 255, 0.75);
  font-size: 11.5px;
}
.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
  gap: 8px;
}
.tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  min-width: 0;
  padding: 12px 6px 10px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--card);
  color: var(--text);
  cursor: pointer;
  transition: border-color 0.2s ease, transform 0.2s var(--ease), box-shadow 0.2s ease, background 0.2s ease;
}
.tile:hover,
.tile:focus-visible {
  border-color: color-mix(in srgb, var(--violet) 55%, var(--line));
  background: var(--surface-2);
  box-shadow: var(--shadow);
  transform: translateY(-2px);
}
.tile:active {
  transform: scale(0.97);
}
.tile-label {
  max-width: 100%;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
}
.badge {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--a), var(--b));
  box-shadow: 0 6px 14px -6px var(--a), inset 0 1px 0 rgba(255, 255, 255, 0.25);
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.02em;
}
.empty {
  margin: 0;
  color: var(--text-soft);
  font-size: 12.5px;
}
.chosen {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--surface-2);
  animation: group-in 0.35s var(--ease) both;
}
.chosen-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}
.chosen-text strong {
  font-size: 14px;
}
.chosen-text small {
  color: var(--text-soft);
  font-size: 11.5px;
}
.link-btn,
.more-toggle {
  border: 0;
  background: none;
  color: var(--violet);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  padding: 4px 0;
}
.more-toggle {
  margin: 0 0 10px;
}
.more {
  padding-left: 12px;
  border-left: 2px solid var(--line);
  margin-bottom: 8px;
}
.note {
  margin: -4px 0 12px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--mint-soft);
  color: var(--success-ink);
  font-size: 12px;
}
.field-hint {
  font-size: 12px;
  color: var(--text-soft);
  margin: 6px 0 0;
}
.optional {
  float: right;
  color: var(--text-faint);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
</style>
