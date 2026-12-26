<script setup>
import { ref, computed, watch, reactive } from 'vue'
import { useRoute } from 'vue-router'
import { useTransactionsStore } from '../stores/transactions'
import { useAccountsStore } from '../stores/accounts'
import { useMpesaStore } from '../stores/mpesa'
import ErrorAlert from '../components/ErrorAlert.vue'
import { useErrorHandler } from '../utils/useErrorHandler'
import { mpesaIdempotencyKey, mpesaRowsFromRecords, genericRowsFromRecords, looksLikeGeneric } from '../utils/csvImport'
import { STATEMENT_ACCEPT, statementKind, readStatementFile, isMpesaHeaders, tableRecords } from '../utils/statementTable'
import { ROLE_LABELS, autoMapping, savedMapping, saveMapping, mappingComplete, parseBankTable } from '../utils/bankStatement'
import { institutionFor, detectInstitution } from '../utils/institutions'
import { api } from '../services/api'
import { formatCurrency, formatDate } from '../utils/format'

const route = useRoute()
const transactionsStore = useTransactionsStore()
const accountsStore = useAccountsStore()
const mpesaStore = useMpesaStore()
const { errors, addError, dismissError } = useErrorHandler()

// ---- step 1: account + file ----
const importable = computed(() => accountsStore.items.filter((a) => a.type !== 'loan'))
const accountId = ref(Number(route.query.account) || null)
const account = computed(() => accountsStore.items.find((a) => a.id === accountId.value) || null)
const inst = computed(() => institutionFor(account.value))
const isMpesa = computed(() => account.value?.provider === 'mpesa')

watch(importable, (list) => {
  if (!accountId.value && list.length === 1) accountId.value = list[0].id
}, { immediate: true })

const file = ref(null)
const fileInput = ref(null)
const password = ref('')
const needsPassword = ref(false)
const reading = ref(false)
const mismatch = ref('')

const helpText = computed(() => {
  if (!account.value) return 'Choose the account this statement belongs to.'
  if (isMpesa.value) return 'Upload the M-Pesa statement, PDF or CSV (from the M-Pesa app or *334#). A PDF’s password is the code Safaricom sent you.'
  const name = inst.value?.label || account.value.name
  return `Upload a ${name} statement as PDF or CSV, downloaded from internet banking or the app.`
})

function chooseFile(e) {
  const f = e.target.files[0] || null
  mismatch.value = ''
  needsPassword.value = false
  if (f && !statementKind(f)) {
    addError('Choose a PDF or CSV statement.')
    e.target.value = ''
    file.value = null
    return
  }
  file.value = f
  resetPreview()
}

function resetFile() {
  file.value = null
  password.value = ''
  needsPassword.value = false
  if (fileInput.value) fileInput.value.value = ''
}

async function readStatement() {
  if (!file.value || !account.value) return
  reading.value = true
  mismatch.value = ''
  try {
    if (isMpesa.value && statementKind(file.value) === 'pdf') {
      // M-Pesa PDFs are imported by the server in the background; the
      // progress banner follows them on every page.
      await mpesaStore.importStatement(file.value, password.value, account.value.id)
      resetFile()
      return
    }
    const table = await readStatementFile(file.value, { password: password.value })
    needsPassword.value = false
    if (isMpesa.value && isMpesaHeaders(table.headers)) {
      // Same columns as the PDF, so the server reads it the same way.
      await mpesaStore.importStatement(file.value, '', account.value.id)
      resetFile()
      return
    }
    interpret(table)
  } catch (e) {
    if (/password/i.test(e.message || '')) needsPassword.value = true
    addError(e.message || 'Could not read this statement.')
    if (e.status === 409) mpesaStore.resumeImport()
  } finally {
    reading.value = false
  }
}

// ---- step 2: understand the table ----
const table = ref(null)
const mapping = ref(null)
const mapperOpen = ref(false)
const draft = reactive({ date: null, details: null, ref: null, debit: null, credit: null, amount: null, balance: null })

const rows = ref([])
const format = ref(null)
const importFrom = ref(`${new Date().getFullYear()}-01-01`)
const opening = ref(null)
const closing = ref(null)
const closingDate = ref(null)

function resetPreview() {
  table.value = null
  rows.value = []
  format.value = null
  mapperOpen.value = false
  importedCount.value = 0
  failedCount.value = 0
}

function interpret(t) {
  table.value = t
  const detected = detectInstitution([...(t.preamble || []), file.value?.name].join(' '))
  if (detected && inst.value && detected.key !== inst.value.key && !inst.value.key.startsWith('other_')) {
    mismatch.value = `This looks like a ${detected.label} statement, but you chose ${account.value.name}. Check the account before importing.`
  }
  if (isMpesaHeaders(t.headers)) {
    rows.value = mpesaRowsFromRecords(tableRecords(t))
    format.value = 'mpesa'
    return
  }
  const m = savedMapping(t.headers) || autoMapping(t.headers, inst.value?.key)
  if (mappingComplete(m)) {
    mapping.value = m
    parseBank()
    return
  }
  if (looksLikeGeneric(t.headers)) {
    rows.value = genericRowsFromRecords(tableRecords(t))
    format.value = 'generic'
    return
  }
  openMapper(m)
}

function parseBank() {
  const result = parseBankTable(table.value, mapping.value, {
    institution: inst.value?.key || '',
    label: inst.value?.key === 'equity' ? 'Equity' : inst.value?.label || account.value?.name || 'Bank',
    own: accountsStore.mpesaAccounts.map((a) => a.account_number),
    from: importFrom.value || null,
  })
  rows.value = result.rows
  format.value = 'bank'
  opening.value = result.opening
  closing.value = result.closing
  closingDate.value = result.closingDate
  if (!result.rows.length) addError('No transactions were found with these columns. Check the column choices.')
}

watch(importFrom, () => {
  if (format.value === 'bank') parseBank()
})

function openMapper(m = mapping.value) {
  const base = m || autoMapping(table.value.headers, inst.value?.key)
  Object.assign(draft, { ...base, details: base.details?.[0] ?? null })
  mapperOpen.value = true
}

const draftComplete = computed(() => mappingComplete({ ...draft, details: [] }))

function applyMapper() {
  const m = { ...draft, details: draft.details === null ? [] : [draft.details] }
  saveMapping(table.value.headers, m)
  mapping.value = m
  mapperOpen.value = false
  parseBank()
}

const sampleRows = computed(() => (table.value?.rows || []).slice(0, 4))

// ---- step 3: import ----
const importing = ref(false)
const importedCount = ref(0)
const failedCount = ref(0)
const importTotal = ref(0)

const round2 = (v) => Math.round(v * 100) / 100
const includedRows = computed(() => rows.value.filter((r) => r.include))
const totalIncome = computed(() => includedRows.value.filter((r) => r.type === 'income').reduce((s, r) => s + r.amount, 0))
const totalExpense = computed(() => includedRows.value.filter((r) => r.type === 'expense').reduce((s, r) => s + r.amount + (r.transaction_cost || 0), 0))
const totalMovement = computed(() => includedRows.value.filter((r) => r.movement).reduce((s, r) => s + (r.movement === 'in' ? r.amount : -r.amount), 0))
const bankCheck = computed(() => {
  if (format.value !== 'bank' || opening.value === null || closing.value === null) return null
  const calculated = round2(opening.value + totalIncome.value - totalExpense.value + totalMovement.value)
  return { calculated, diff: round2(calculated - closing.value) }
})
const formatLabel = computed(() => {
  if (format.value === 'mpesa') return 'M-Pesa statement'
  if (format.value === 'bank') return `${inst.value?.label || 'Bank'} statement`
  return 'Generic CSV'
})

async function runImport() {
  if (!account.value || !includedRows.value.length) return
  importing.value = true
  importedCount.value = 0
  failedCount.value = 0
  const target = account.value.id
  const toImport = [...includedRows.value]
  importTotal.value = toImport.length
  let firstError = null
  // Start the account at the statement's balance just before the first
  // imported row. The server refuses once the account has transactions.
  if (format.value === 'bank' && opening.value !== null) {
    try {
      await api.setOpeningBalance(target, opening.value)
    } catch (e) {
      addError(`Opening balance not changed: ${e.message}`)
    }
  }
  // Oldest first. Every row has a stable idempotency key, so importing the
  // same statement twice (or a PDF after its Excel export) never duplicates.
  for (const row of toImport) {
    const { include, code, key, hint, ownTransfer, beforeStart, movement, ...fields } = row
    if (movement) fields.movement = movement
    const payload = { ...fields, account_id: target, source: 'csv' }
    if (payload.type !== 'expense' || !payload.transaction_cost) delete payload.transaction_cost
    try {
      await transactionsStore.create(payload, {
        idempotencyKey: key || mpesaIdempotencyKey(code) || crypto.randomUUID(),
        notify: false,
        refreshAccounts: false,
      })
      row.include = false
      importedCount.value += 1
    } catch (e) {
      failedCount.value += 1
      firstError ??= e.message || 'Request failed.'
    }
  }
  await transactionsStore._refreshAccounts()
  rows.value = rows.value.filter((r) => r.include)
  if (failedCount.value) {
    addError(`${failedCount.value} row(s) were not imported and are still selected below. First error: ${firstError}`)
  } else {
    resetFile()
  }
  importing.value = false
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
        <h2>Import</h2>
        <p>Bring in a statement for any account: M-Pesa, KCB, Equity or any other bank.</p>
      </div>
    </div>

    <div class="card statement-card content-enter">
      <div class="statement-fields">
        <label>
          <span>1. Account</span>
          <select v-model.number="accountId" @change="resetPreview">
            <option :value="null" disabled>Select account…</option>
            <option v-for="a in importable" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select>
        </label>
        <label class="file-field">
          <span>2. Statement file</span>
          <input ref="fileInput" type="file" :accept="STATEMENT_ACCEPT" @change="chooseFile" />
        </label>
        <label>
          <span>PDF password <small>{{ needsPassword ? '(required)' : '(if any)' }}</small></span>
          <input v-model="password" type="password" autocomplete="off" maxlength="128" :class="{ attention: needsPassword }" placeholder="Leave empty if none" />
        </label>
        <button
          class="btn btn-primary statement-submit"
          :disabled="!file || !account || reading || (isMpesa && mpesaStore.importActive)"
          :aria-busy="reading"
          @click="readStatement"
        >
          <span v-if="reading" class="btn-spinner" aria-hidden="true"></span>
          {{ reading ? 'Reading…' : isMpesa && mpesaStore.importActive ? 'Import in progress…' : 'Read statement' }}
        </button>
      </div>
      <p class="statement-help">{{ helpText }}</p>
      <p v-if="!importable.length" class="statement-help">
        You have no accounts yet. <router-link to="/accounts">Add an account</router-link> first.
      </p>
      <p v-if="mismatch" class="mismatch" role="status">{{ mismatch }}</p>
    </div>

    <p v-if="importedCount && !importing" class="success-banner content-enter">
      Imported {{ importedCount }} transactions into {{ account?.name }}. Rows already recorded earlier were skipped automatically.
    </p>

    <!-- Column mapper: for layouts we don't recognise, asked once per layout. -->
    <div v-if="mapperOpen && table" class="card mapper content-enter">
      <div>
        <h3>Which column is which?</h3>
        <p class="statement-help">We didn't recognise all the columns in this statement. Match them once; we'll remember this layout next time.</p>
      </div>
      <div class="mapper-grid">
        <label v-for="(label, role) in ROLE_LABELS" :key="role">
          <span>{{ label }}<small v-if="role === 'date'"> (required)</small></span>
          <select v-model="draft[role]">
            <option :value="null">— none —</option>
            <option v-for="(h, i) in table.headers" :key="i" :value="i">{{ h || `Column ${i + 1}` }}</option>
          </select>
        </label>
      </div>
      <p class="statement-help">Use <strong>Money in</strong> and <strong>Money out</strong> when the statement has two amount columns, or <strong>Amount</strong> when one column holds both (negative = out).</p>
      <div class="sample-wrap">
        <table class="sample">
          <thead><tr><th v-for="(h, i) in table.headers" :key="i">{{ h || `Column ${i + 1}` }}</th></tr></thead>
          <tbody>
            <tr v-for="(r, ri) in sampleRows" :key="ri"><td v-for="(c, ci) in table.headers" :key="ci">{{ r[ci] }}</td></tr>
          </tbody>
        </table>
      </div>
      <div class="mapper-actions">
        <button v-if="mapping" type="button" class="btn btn-ghost" @click="mapperOpen = false">Cancel</button>
        <button type="button" class="btn btn-primary" :disabled="!draftComplete" @click="applyMapper">Use these columns</button>
      </div>
    </div>

    <template v-if="rows.length">
      <div class="card preview-head content-enter content-enter--delay-1">
        <div>
          <span class="format-tag">{{ formatLabel }}</span>
          <button v-if="format === 'bank'" type="button" class="link-btn" @click="openMapper()">Columns look wrong?</button>
          <p class="preview-summary">
            {{ includedRows.length }} of {{ rows.length }} rows selected for <strong>{{ account?.name }}</strong> —
            <span class="mono positive">{{ formatCurrency(totalIncome) }}</span> in,
            <span class="mono negative">{{ formatCurrency(totalExpense) }}</span> out
          </p>
        </div>
        <div class="preview-actions">
          <label v-if="format === 'bank'" class="from-field">
            <span>Import from</span>
            <input v-model="importFrom" type="date" />
          </label>
          <button class="btn btn-primary submit-button" :disabled="!account || importing || !includedRows.length" :aria-busy="importing" @click="runImport">
            <span v-if="importing" class="btn-spinner" aria-hidden="true"></span>
            {{ importing ? `Importing ${importedCount + failedCount}/${importTotal}…` : `Import ${includedRows.length} transactions` }}
          </button>
        </div>
      </div>

      <div v-if="bankCheck" class="card bank-check content-enter content-enter--delay-1" role="status">
        <p class="bank-check-help">This check uses only this statement. Transfers to your M-Pesa are recorded here; import the M-Pesa statement separately to update that wallet.</p>
        <dl>
          <div><dt>Opening balance (before {{ formatDate(importFrom) }})</dt><dd class="mono">{{ formatCurrency(opening) }}</dd></div>
          <div><dt>Balance after this import</dt><dd class="mono">{{ formatCurrency(bankCheck.calculated) }}</dd></div>
          <div><dt>Statement balance on {{ formatDate(closingDate) }}</dt><dd class="mono">{{ formatCurrency(closing) }}</dd></div>
        </dl>
        <p v-if="Math.abs(bankCheck.diff) < 0.01" class="bank-check-ok">✓ Matches the statement.</p>
        <p v-else class="bank-check-warn">
          Off by {{ formatCurrency(Math.abs(bankCheck.diff)) }}. Check rows you unticked, or whether the columns are right.
        </p>
      </div>

      <div class="card content-enter content-enter--delay-2" style="padding: 8px 22px 22px">
        <table class="txn-table">
          <thead>
            <tr>
              <th></th>
              <th>Date</th>
              <th>Title</th>
              <th>Category</th>
              <th>Type</th>
              <th style="text-align: right">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in rows" :key="i" class="table-row-enter-active">
              <td><input type="checkbox" v-model="r.include" /></td>
              <td class="txn-date">{{ formatDate(r.date) }}</td>
              <td class="txn-title">
                {{ r.title }}
                <small v-if="r.hint" class="row-hint">{{ r.hint }}</small>
              </td>
              <td class="txn-date"><input class="mini-input" v-model="r.category" /></td>
              <td class="txn-date">{{ r.type }}</td>
              <td class="txn-amt mono" :class="r.type === 'income' || r.movement === 'in' ? 'positive' : 'negative'">
                {{ r.type === 'income' || r.movement === 'in' ? '+' : '−' }}{{ formatCurrency(r.amount) }}
                <span v-if="r.transaction_cost" class="fee-note">+ {{ formatCurrency(r.transaction_cost) }} fee</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>

<style scoped>
.view {
  display: flex;
  flex-direction: column;
  gap: 22px;
  max-width: 1180px;
}
.row-hint {
  display: block;
  color: var(--text-faint);
  font-size: 11px;
  font-weight: 400;
}
.fee-note {
  display: block;
  font-size: 11px;
  color: var(--text-soft);
}
.statement-card,
.mapper {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.mapper h3 {
  margin: 0;
  font-size: 15px;
}
.statement-help {
  margin: 0;
  color: var(--text-soft);
  font-size: 12px;
}
.mismatch {
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--rose-soft);
  color: var(--rose);
  font-size: 12px;
  font-weight: 600;
}
.statement-fields {
  display: grid;
  grid-template-columns: minmax(170px, 1fr) minmax(200px, 1.4fr) minmax(150px, 1fr) auto;
  align-items: end;
  gap: 12px;
}
.statement-fields label,
.mapper-grid label {
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-size: 12px;
  font-weight: 600;
}
.statement-fields small,
.mapper-grid small {
  color: var(--text-soft);
  font-weight: 400;
}
.statement-fields input,
.statement-fields select,
.mapper-grid select {
  width: 100%;
  min-width: 0;
  padding: 9px 10px;
  border: 1px solid var(--line);
  border-radius: 9px;
  font-size: 13px;
}
.file-field input {
  padding: 6px;
}
.attention {
  border-color: var(--rose) !important;
}
.statement-submit {
  min-height: 38px;
  white-space: nowrap;
}
.mapper-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 10px;
}
.sample-wrap {
  overflow-x: auto;
  border: 1px solid var(--line);
  border-radius: 9px;
}
.sample {
  border-collapse: collapse;
  font-size: 11.5px;
  min-width: 100%;
}
.sample th,
.sample td {
  padding: 6px 8px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sample th {
  background: var(--surface-2);
  font-weight: 700;
}
.mapper-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
.link-btn {
  margin-left: 8px;
  border: 0;
  background: none;
  color: var(--violet);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.success-banner {
  background: var(--mint-soft);
  color: var(--success-ink);
  font-size: 12.5px;
  padding: 10px 14px;
  border-radius: 9px;
}
.preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.format-tag {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--violet);
  background: var(--info-soft);
  padding: 3px 8px;
  border-radius: 20px;
}
.preview-summary {
  font-size: 12.5px;
  color: var(--text-soft);
  margin-top: 8px;
}
.preview-actions {
  display: flex;
  gap: 10px;
  align-items: center;
}
.from-field {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 11px;
  color: var(--text-soft);
}
.from-field input {
  padding: 7px 10px;
  border-radius: 9px;
  border: 1px solid var(--line);
  font-size: 13px;
}
.bank-check {
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 12.5px;
}
.bank-check dl {
  display: grid;
  gap: 6px;
  margin: 0;
}
.bank-check dl div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid var(--line);
  padding-bottom: 6px;
}
.bank-check dt { color: var(--text-soft); }
.bank-check dd { margin: 0; font-weight: 600; }
.bank-check-help { margin: 0; color: var(--text-soft); }
.bank-check-ok { margin: 0; color: var(--mint); font-weight: 600; }
.bank-check-warn { margin: 0; color: var(--rose); font-weight: 600; }
.mini-input {
  border: 1px solid transparent;
  background: transparent;
  font-size: 12.5px;
  color: var(--text-soft);
  width: 100px;
  padding: 3px 5px;
  border-radius: 5px;
}
.mini-input:hover,
.mini-input:focus {
  border-color: var(--line);
  background: var(--card);
}
@media (max-width: 900px) {
  .statement-fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 560px) {
  .statement-fields {
    grid-template-columns: 1fr;
  }
  .preview-actions {
    width: 100%;
    flex-wrap: wrap;
  }
}
</style>
