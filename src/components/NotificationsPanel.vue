<script setup>
import { useNotificationsStore } from '../stores/notifications'
import { useUiStore } from '../stores/ui'
import Icon from './Icon.vue'

const notifications = useNotificationsStore()
const ui = useUiStore()
</script>

<template>
  <div class="panel-overlay" @click="ui.notificationsPanelOpen = false">
    <div class="panel" @click.stop>
      <div class="panel-head">
        <h3>Notifications</h3>
        <span class="eyebrow">{{ notifications.count }} active</span>
      </div>
      <div class="panel-list">
        <div v-for="a in notifications.alerts" :key="a.id" class="alert-row" :class="a.severity">
          <span class="alert-icon"><Icon :name="a.icon" size="14" /></span>
          <span class="alert-text">{{ a.text }}</span>
        </div>
        <p v-if="!notifications.alerts.length" class="empty">You're all caught up.</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.panel-overlay {
  position: fixed;
  inset: 0;
  z-index: 45;
}
.panel {
  position: absolute;
  top: 70px;
  right: 36px;
  width: 320px;
  max-width: calc(100vw - 32px);
  background: var(--card);
  border-radius: 14px;
  border: 1px solid var(--line);
  box-shadow: var(--shadow-lg);
  padding: 16px;
  transform-origin: top right;
  animation: panel-in 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}
.panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 10px;
}
.panel-head h3 {
  font-size: 14.5px;
}
.panel-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 340px;
  max-height: min(340px, calc(100dvh - 160px));
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
}
.alert-row {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 9px 10px;
  border-radius: 9px;
  font-size: 12.5px;
  background: var(--surface-2);
}
.alert-icon {
  flex-shrink: 0;
  margin-top: 1px;
}
.alert-row.danger {
  background: var(--rose-soft);
  color: var(--rose);
}
.alert-row.warning {
  background: var(--warning-soft);
  color: var(--warning-ink);
}
.alert-row.info {
  background: var(--info-soft);
  color: var(--violet-deep);
}
@keyframes panel-in {
  from {
    opacity: 0;
    transform: translateY(-4px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@media (max-width: 760px) {
  .panel {
    top: calc(64px + env(safe-area-inset-top, 0px));
    right: 16px;
    left: 16px;
    width: auto;
    max-width: none;
  }
  .panel-list {
    /* leave room for the top bar above and the bottom navigation below */
    max-height: min(420px, calc(100dvh - 240px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)));
  }
}
</style>
