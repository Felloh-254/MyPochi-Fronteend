<script setup>
import { computed } from 'vue'
import { useMpesaStore } from '../stores/mpesa'

// Follows an M-Pesa statement import running on the server, on every page.
const mpesa = useMpesaStore()
const job = computed(() => mpesa.importJob)
const inboxCount = computed(() => (job.value?.review || 0) + (job.value?.waiting || 0))
</script>

<template>
  <div v-if="job" class="import-banner no-print" :class="job.status" role="status" aria-live="polite">
    <template v-if="mpesa.importActive">
      <div class="row">
        <span class="spinner" aria-hidden="true"></span>
        <strong>Importing M-Pesa statement</strong>
        <span class="count">
          <template v-if="job.status === 'queued'">Starting…</template>
          <template v-else>{{ job.processed }} of {{ job.total }} · {{ mpesa.importPercent }}%</template>
        </span>
      </div>
      <div
        class="bar"
        role="progressbar"
        :aria-valuenow="mpesa.importPercent"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-label="Statement import progress"
      >
        <span :style="{ width: mpesa.importPercent + '%' }"></span>
      </div>
      <small>You can keep using MyPochi; this continues even if you close the page.</small>
    </template>

    <template v-else>
      <div class="row">
        <strong v-if="job.status === 'done'">Statement import finished</strong>
        <strong v-else>Statement import failed</strong>
        <button type="button" class="close" aria-label="Dismiss" @click="mpesa.dismissImport()">×</button>
      </div>
      <p v-if="job.status === 'done'">
        {{ job.posted }} imported · {{ job.duplicate }} already recorded
        <template v-if="job.ignored"> · {{ job.ignored }} ignored by rules</template>
        <template v-if="job.skipped_rows"> · {{ job.skipped_rows }} failed or unreadable rows skipped</template>
        <template v-if="job.failed"> · {{ job.failed }} could not be recorded</template>
      </p>
      <p v-else>{{ job.error || 'Something went wrong. Please upload the statement again.' }}</p>
      <router-link v-if="inboxCount" :to="{ name: 'inbox' }" class="link" @click="mpesa.dismissImport()">
        {{ inboxCount }} {{ inboxCount === 1 ? 'needs' : 'need' }} a quick answer →
      </router-link>
    </template>
  </div>
</template>

<style scoped>
.import-banner {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0 16px 12px;
  padding: 12px 14px 12px 16px;
  border-radius: var(--radius, 14px);
  background: var(--card, #fff);
  border: 1px solid var(--line, #e7e7f1);
  box-shadow: var(--shadow);
  color: var(--text, #17172b);
  font-size: 13px;
}
.import-banner.done { border-color: var(--mint, #37c871); }
.import-banner.failed { border-color: var(--rose, #f0576b); }
.row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.row strong { flex: 1; min-width: 0; }
.count {
  color: var(--text-soft, #6c6c86);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.bar {
  height: 6px;
  border-radius: 999px;
  background: var(--line, #e7e7f1);
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  background: var(--violet, #7c6fee);
  transition: width 400ms ease;
}
small, p { margin: 0; color: var(--text-soft, #6c6c86); font-size: 12px; }
.link {
  color: var(--violet-deep, #5b4fd1);
  font-weight: 600;
  font-size: 12px;
  text-decoration: none;
}
.close {
  border: none;
  background: none;
  color: var(--text-faint, #9c9cb4);
  font-size: 20px;
  line-height: 1;
  padding: 2px 4px;
  cursor: pointer;
}
.spinner {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid var(--line, #e7e7f1);
  border-top-color: var(--violet, #7c6fee);
  animation: spin 0.8s linear infinite;
  flex: none;
}
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .spinner { animation: none; }
  .bar span { transition: none; }
}
</style>
