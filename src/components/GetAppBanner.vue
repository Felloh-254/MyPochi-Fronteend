<script setup>
import { ref } from 'vue'
import { APK_URL, isAndroidBrowser } from '../utils/androidApp'

// Shown to Android phones using the website: the app records M-Pesa
// automatically. Dismissal is remembered on this device only.
const KEY = 'mypochi_get_app_dismissed'
let dismissed = false
try {
  dismissed = localStorage.getItem(KEY) === '1'
} catch {
  // storage unavailable: just show the banner
}
const visible = ref(isAndroidBrowser() && !dismissed)

function dismiss() {
  visible.value = false
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    // ignore
  }
}
</script>

<template>
  <div v-if="visible" class="get-app no-print" role="region" aria-label="Get the Android app">
    <div class="text">
      <strong>Get the MyPochi Android app</strong>
      <span>Records your M-Pesa transactions automatically.</span>
    </div>
    <a class="btn btn-primary" :href="APK_URL" download>Download</a>
    <button type="button" class="close" aria-label="Dismiss" @click="dismiss">×</button>
  </div>
</template>

<style scoped>
.get-app {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 16px 12px;
  padding: 12px 12px 12px 16px;
  border-radius: 14px;
  background: var(--hero-bg);
  color: var(--hero-ink);
  box-shadow: var(--shadow);
}
.text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13px;
}
.text span {
  color: var(--hero-soft);
  font-size: 12px;
}
.btn {
  flex: none;
  text-decoration: none;
  padding: 8px 14px;
}
.close {
  flex: none;
  border: none;
  background: none;
  color: var(--hero-soft);
  font-size: 22px;
  line-height: 1;
  padding: 4px;
  cursor: pointer;
}
</style>
