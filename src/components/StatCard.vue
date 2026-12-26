<script setup>
import { formatCurrency } from '../utils/format'

const props = defineProps({
  label: { type: String, required: true },
  value: { type: Number, required: true },
  variant: { type: String, default: 'default' }, // 'hero' | 'positive' | 'negative' | 'default'
  delta: { type: String, default: '' },
})
</script>

<template>
  <div class="card stat" :class="variant">
    <span class="card-label">{{ label }}</span>
    <span class="figure mono">{{ formatCurrency(value) }}</span>
    <span v-if="delta" class="delta" :class="value >= 0 ? 'up' : 'down'">{{ delta }}</span>
  </div>
</template>

<style scoped>
.stat {
  display: flex;
  flex-direction: column;
  justify-content: center;
  position: relative;
  overflow: hidden;
  min-height: 132px;
}
.stat:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-lg);
}
.stat::before {
  content: '';
  position: absolute;
  top: 18px;
  right: 18px;
  width: 36px;
  height: 36px;
  border-radius: 11px;
  background: var(--surface-2);
}
.figure {
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--ink);
}
.stat.positive::before {
  background: var(--mint-soft) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2322c47a' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M7 17 17 7M8 7h9v9'/%3E%3C/svg%3E") center / 18px no-repeat;
}
.stat.negative::before {
  background: var(--rose-soft) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23f0506e' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M7 7l10 10M17 8v9H8'/%3E%3C/svg%3E") center / 18px no-repeat;
}
.stat.positive .figure {
  color: var(--success-ink);
}
.stat.negative .figure {
  color: var(--danger-ink);
}

.stat.hero {
  background: var(--hero-bg);
  border-color: transparent;
  box-shadow: 0 18px 40px -16px rgba(59, 47, 208, 0.55);
}
.stat.hero::before {
  top: auto;
  right: -60px;
  bottom: -90px;
  width: 220px;
  height: 220px;
  border-radius: 50%;
  background: transparent;
  border: 1px solid var(--hero-line);
  box-shadow: 0 0 0 30px rgba(255, 255, 255, 0.03), 0 0 0 60px rgba(255, 255, 255, 0.02);
}
.stat.hero .card-label {
  color: var(--hero-soft);
}
.stat.hero .figure {
  font-size: 34px;
  color: var(--hero-ink);
}
.delta {
  display: inline-block;
  margin-top: 12px;
  font-size: 12px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 20px;
  width: fit-content;
  backdrop-filter: blur(6px);
}
.delta.up {
  background: rgba(61, 220, 145, 0.18);
  color: #7cf0b6;
}
.delta.down {
  background: rgba(255, 107, 134, 0.2);
  color: #ffb3c0;
}
</style>
