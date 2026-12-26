<script setup>
import { useUiStore } from '../stores/ui'
import Icon from './Icon.vue'

// Sun/moon switch with a label on wide layouts. The click position is passed
// on so the new theme grows out of the button.
defineProps({ showLabel: { type: Boolean, default: false } })
const ui = useUiStore()
</script>

<template>
  <button
    type="button"
    class="theme-toggle"
    :class="{ 'with-label': showLabel }"
    :aria-label="`Switch to ${ui.theme === 'dark' ? 'light' : 'dark'} mode`"
    :title="`Switch to ${ui.theme === 'dark' ? 'light' : 'dark'} mode`"
    @click="ui.toggleTheme($event)"
  >
    <span class="icons" :data-theme="ui.theme" aria-hidden="true">
      <Icon name="sun" size="17" class="sun" />
      <Icon name="moon" size="16" class="moon" />
    </span>
    <span v-if="showLabel" class="label">{{ ui.theme === 'dark' ? 'Light' : 'Dark' }} mode</span>
  </button>
</template>

<style scoped>
.theme-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 40px;
  height: 40px;
  padding: 0 11px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  color: var(--text-soft);
  font-size: 12.5px;
  font-weight: 600;
  transition: color 0.2s ease, border-color 0.2s ease, background 0.2s ease, transform 0.12s ease;
}
.theme-toggle:hover {
  color: var(--text);
  border-color: var(--line-strong);
  background: var(--surface-2);
}
.theme-toggle:active {
  transform: scale(0.94);
}
.icons {
  position: relative;
  display: grid;
  width: 18px;
  height: 18px;
}
.icons > * {
  grid-area: 1 / 1;
  place-self: center;
  transition: transform 0.45s var(--ease), opacity 0.3s ease;
}
.icons[data-theme='light'] .sun,
.icons[data-theme='dark'] .moon {
  opacity: 0;
  transform: rotate(-90deg) scale(0.4);
}
.icons[data-theme='dark'] .sun {
  color: var(--amber);
}
@media (max-width: 760px) {
  .label {
    display: none;
  }
}
</style>
