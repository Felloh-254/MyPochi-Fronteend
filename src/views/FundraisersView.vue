<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../services/api'
import { useAccountsStore } from '../stores/accounts'
import ErrorAlert from '../components/ErrorAlert.vue'
import BaseModal from '../components/BaseModal.vue'
import { useErrorHandler } from '../utils/useErrorHandler'
import { formatCurrency } from '../utils/format'
import { COLLECTION_METHODS, howToGive } from '../utils/fundraiser'

const router = useRouter()
const accountsStore = useAccountsStore()
const { errors, addError, dismissError } = useErrorHandler()

const funds = ref([])
const loading = ref(true)
const creating = ref(false)
const saving = ref(false)
const form = reactive(blank())

function blank() {
  return { title: '', description: '', target_amount: null, deadline: '', collection_method: 'personal', collection_number: '', collection_account: '', held_in_account_id: 0 }
}

const active = computed(() => funds.value.filter((f) => f.status === 'active'))
const closed = computed(() => funds.value.filter((f) => f.status !== 'active'))
const mpesaAccounts = computed(() => accountsStore.mpesaAccounts)
const method = computed(() => COLLECTION_METHODS.find((m) => m.value === form.collection_method))
const usesOwnMpesa = computed(() => ['personal', 'pochi'].includes(form.collection_method))

async function load() {
  loading.value = true
  try {
    funds.value = await api.getFundraisers()
  } catch (e) {
    addError(e.message || 'Could not load fundraisers.')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  accountsStore.fetch().catch(() => {})
})

function openCreate() {
  Object.assign(form, blank())
  if (mpesaAccounts.value.length === 1) form.held_in_account_id = mpesaAccounts.value[0].id
  creating.value = true
}

async function create() {
  saving.value = true
  try {
    const payload = { ...form, target_amount: Number(form.target_amount) }
    if (!usesOwnMpesa.value) payload.held_in_account_id = 0
    const d = await api.createFundraiser(payload)
    creating.value = false
    router.push(`/fundraisers/${d.fundraiser.id}`)
  } catch (e) {
    addError(e.message || 'Could not create the fundraiser.')
  } finally {
    saving.value = false
  }
}

function pct(f) {
  return Math.min(100, f.stats?.percent_of_target || 0)
}
</script>

<template>
  <div class="view">
    <ErrorAlert v-for="error in errors" :key="error.id" :message="error.message" :type="error.type" @dismiss="dismissError(error.id)" />

    <div class="section-head">
      <div>
        <h2>Fundraisers</h2>
        <p>Run a harambee in the open: pledges, contributions and spending, recorded as they happen.</p>
      </div>
      <button class="btn btn-primary" @click="openCreate">+ New fundraiser</button>
    </div>

    <div v-if="!loading && !funds.length" class="card empty content-enter">
      <h3>No fundraisers yet</h3>
      <p class="hint">
        Collect into your own M-Pesa, Pochi, Till or Paybill as usual. MyPochi never holds the money. It keeps a clear record of
        who pledged, who paid and what the money was spent on, so everyone can trust the numbers.
      </p>
      <button class="btn btn-primary" @click="openCreate">Start a fundraiser</button>
    </div>

    <div class="grid">
      <router-link v-for="f in [...active, ...closed]" :key="f.id" :to="`/fundraisers/${f.id}`" class="card fund-card content-enter">
        <div class="fund-head">
          <h3>{{ f.title }}</h3>
          <span class="tag" :class="f.status">{{ f.status === 'active' ? (f.role === 'treasurer' ? 'Treasurer' : 'Active') : 'Closed' }}</span>
        </div>
        <div class="amounts">
          <span class="mono raised">{{ formatCurrency(f.stats?.raised || 0) }}</span>
          <span class="of">of {{ formatCurrency(f.target_amount) }}</span>
        </div>
        <div class="bar" role="progressbar" :aria-valuenow="pct(f)" aria-valuemin="0" aria-valuemax="100">
          <span :style="{ width: pct(f) + '%' }"></span>
        </div>
        <div class="meta">
          <span>{{ f.stats?.contributors || 0 }} contributors</span>
          <span>Balance {{ formatCurrency(f.stats?.balance || 0) }}</span>
          <span v-if="f.stats?.outstanding">{{ formatCurrency(f.stats.outstanding) }} pledged, unpaid</span>
        </div>
        <div class="give">{{ howToGive(f) }}</div>
      </router-link>
    </div>

    <BaseModal v-if="creating" title="New fundraiser" subtitle="You can change all of this later." @close="creating = false">
      <form @submit.prevent="create">
        <div class="field">
          <label for="f-title">What are you raising money for?</label>
          <input id="f-title" v-model="form.title" required maxlength="120" placeholder="e.g. Mama Wanjiku's hospital bill" />
        </div>
        <div class="field">
          <label for="f-desc">Details <span class="optional">Optional</span></label>
          <textarea id="f-desc" v-model="form.description" rows="3" maxlength="4000"></textarea>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="f-target">Target (KES)</label>
            <input id="f-target" v-model.number="form.target_amount" type="number" min="1" step="1" required inputmode="numeric" />
          </div>
          <div class="field">
            <label for="f-deadline">Deadline <span class="optional">Optional</span></label>
            <input id="f-deadline" v-model="form.deadline" type="date" />
          </div>
        </div>
        <div class="field">
          <label for="f-method">Where do people send money?</label>
          <select id="f-method" v-model="form.collection_method">
            <option v-for="m in COLLECTION_METHODS" :key="m.value" :value="m.value">{{ m.label }}</option>
          </select>
        </div>
        <div v-if="method?.numberLabel" class="field-row">
          <div class="field">
            <label for="f-number">{{ method.numberLabel }}</label>
            <input id="f-number" v-model="form.collection_number" inputmode="numeric" />
          </div>
          <div v-if="form.collection_method === 'paybill'" class="field">
            <label for="f-acct">Account number <span class="optional">Default: the fundraiser code</span></label>
            <input id="f-acct" v-model="form.collection_account" />
          </div>
        </div>
        <div v-if="usesOwnMpesa && mpesaAccounts.length" class="field">
          <label for="f-held">Which of your accounts receives it?</label>
          <select id="f-held" v-model.number="form.held_in_account_id">
            <option :value="0">Don't track automatically</option>
            <option v-for="a in mpesaAccounts" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select>
          <p class="hint">
            With phone sync, money from people who pledged is recorded here automatically, and kept apart from your own money.
          </p>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" @click="creating = false">Cancel</button>
          <button class="btn btn-primary" :disabled="saving">{{ saving ? 'Creating…' : 'Create fundraiser' }}</button>
        </div>
      </form>
    </BaseModal>
  </div>
</template>

<style scoped>
.view {
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 1100px;
}
.empty h3 {
  margin: 0 0 6px;
  font-size: 16px;
}
.hint {
  font-size: 12.5px;
  color: var(--text-soft);
  margin: 4px 0 10px;
  line-height: 1.5;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}
.fund-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  color: inherit;
  text-decoration: none;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}
.fund-card:hover {
  transform: translateY(-2px);
}
.fund-head {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  align-items: flex-start;
}
.fund-head h3 {
  margin: 0;
  font-size: 15px;
  line-height: 1.35;
}
.tag {
  flex: none;
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--mint-soft);
  color: var(--success-ink);
}
.tag.closed {
  background: var(--surface-2);
  color: var(--text-soft);
}
.amounts {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}
.raised {
  font-size: 22px;
  font-weight: 700;
}
.of {
  font-size: 12.5px;
  color: var(--text-soft);
}
.bar {
  height: 8px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--violet), var(--mint));
}
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  font-size: 12px;
  color: var(--text-soft);
}
.give {
  font-size: 12px;
  font-weight: 600;
  padding-top: 8px;
  border-top: 1px dashed var(--line);
}
textarea {
  width: 100%;
  padding: 9px 11px;
  border: 1px solid var(--line);
  border-radius: 9px;
  font: inherit;
  font-size: 13.5px;
  background: var(--card);
  color: var(--text);
  resize: vertical;
}
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 8px;
}
</style>
