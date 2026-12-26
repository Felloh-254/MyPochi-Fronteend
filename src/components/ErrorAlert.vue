<script setup>
import { computed, ref } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({
  message: {
    type: String,
    required: true,
  },
  // Optional bold first line, e.g. "Couldn't load this page".
  title: {
    type: String,
    default: '',
  },
  type: {
    type: String,
    default: 'error', // 'error', 'warning', 'info'
  },
  // Overrides the icon chosen from `type`.
  icon: {
    type: String,
    default: undefined,
  },
  dismissible: {
    type: Boolean,
    default: true,
  },
  action: {
    type: Object,
    default: null, // { label: 'Try again', handler: () => {}, busy: false }
  },
})

const emit = defineEmits(['dismiss'])
const dismissed = ref(false)

const iconName = computed(() => props.icon || { error: 'alertCircle', warning: 'alertTriangle', info: 'info' }[props.type] || 'alertCircle')

function handleDismiss() {
  dismissed.value = true
  emit('dismiss')
}

function handleAction() {
  if (props.action?.busy) return
  props.action?.handler?.()
}
</script>

<template>
  <div
    v-if="!dismissed"
    :class="['error-alert', type]"
    :role="type === 'error' ? 'alert' : 'status'"
    :aria-live="type === 'error' ? 'assertive' : 'polite'"
  >
    <span class="alert-icon" aria-hidden="true">
      <Icon :name="iconName" size="18" />
    </span>
    <div class="alert-body">
      <p v-if="title" class="alert-title">{{ title }}</p>
      <p class="alert-text">{{ message }}</p>
      <button
        v-if="action"
        type="button"
        class="btn-action"
        :disabled="action.busy"
        :aria-busy="action.busy || undefined"
        @click="handleAction"
      >
        <span v-if="action.busy" class="action-spinner" aria-hidden="true"></span>
        {{ action.label }}
      </button>
    </div>
    <button v-if="dismissible" type="button" class="btn-dismiss" aria-label="Dismiss" @click="handleDismiss">
      <Icon name="x" size="16" />
    </button>
  </div>
</template>

<style scoped>
.error-alert {
  --tone: var(--rose);
  --tone-bg: var(--rose-soft);
  --tone-line: var(--danger-line);
  --tone-ink: var(--danger-ink);
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 8px 14px 14px;
  border: 1px solid var(--tone-line);
  border-radius: 14px;
  background: var(--tone-bg);
  box-shadow: var(--shadow-sm);
  animation: alert-in 0.28s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.error-alert.warning {
  --tone: #d98a0b;
  --tone-bg: var(--warning-soft);
  --tone-line: var(--warning-line);
  --tone-ink: var(--warning-ink);
}

.error-alert.info {
  --tone: var(--violet-deep);
  --tone-bg: var(--info-soft);
  --tone-line: var(--info-line);
  --tone-ink: var(--info-ink);
}

@keyframes alert-in {
  from { opacity: 0; transform: translateY(-8px); }
  to { opacity: 1; transform: translateY(0); }
}

.alert-icon {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  color: var(--tone);
  background: color-mix(in srgb, var(--tone) 12%, transparent);
}

.alert-body {
  flex: 1;
  min-width: 0;
  padding-top: 1px;
}

.alert-title {
  margin: 0 0 2px;
  color: var(--tone-ink);
  font-size: 14px;
  font-weight: 700;
  line-height: 1.35;
}

.alert-text {
  margin: 0;
  color: var(--tone-ink);
  font-size: 13px;
  line-height: 1.5;
  opacity: 0.92;
  overflow-wrap: anywhere;
}

.alert-title + .alert-text {
  opacity: 0.85;
}

.btn-action {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 36px;
  margin-top: 10px;
  padding: 0 14px;
  border: none;
  border-radius: 10px;
  background: var(--tone);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  transition: filter 0.15s ease, transform 0.15s ease;
}

.btn-action:hover:not(:disabled) { filter: brightness(0.95); }
.btn-action:active:not(:disabled) { transform: scale(0.97); }
.btn-action:disabled { opacity: 0.75; cursor: progress; }

.action-spinner {
  width: 13px;
  height: 13px;
  border: 2px solid rgba(255, 255, 255, 0.45);
  border-top-color: #fff;
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}

@keyframes spin { to { transform: rotate(360deg); } }

/* 40px+ hit area for thumbs, visually small. */
.btn-dismiss {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  margin: -6px 0 -6px -4px;
  border: none;
  border-radius: 10px;
  background: none;
  color: var(--tone-ink);
  opacity: 0.55;
  transition: background 0.15s ease, opacity 0.15s ease;
}

.btn-dismiss:hover,
.btn-dismiss:active {
  opacity: 1;
  background: color-mix(in srgb, var(--tone) 10%, transparent);
}

@media (max-width: 640px) {
  .btn-action {
    min-height: 40px;
    padding: 0 16px;
  }
}
</style>
