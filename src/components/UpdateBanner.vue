<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { isAndroidApp } from '../native/mpesaSms'
import { APK_URL } from '../utils/androidApp'
import { findUpdate } from '../utils/appUpdate'

// Android app only: the website is always current. "Later" hides the notice
// for that version until the app is next started.
const CHECK_EVERY = 6 * 60 * 60 * 1000
const version = ref(null)
let checkedAt = 0
let dismissed = null

async function check() {
  if (!isAndroidApp() || document.visibilityState !== 'visible' || Date.now() - checkedAt < CHECK_EVERY) return
  checkedAt = Date.now()
  try {
    const found = await findUpdate()
    version.value = found === dismissed ? null : found
  } catch {
    checkedAt = 0 // offline: try again next time the app is opened
  }
}
function later() {
  dismissed = version.value
  version.value = null
}

onMounted(() => {
  check()
  document.addEventListener('visibilitychange', check)
})
onBeforeUnmount(() => document.removeEventListener('visibilitychange', check))
</script>

<template>
  <div v-if="version" class="update no-print" role="status">
    <div class="text">
      <strong>Update available</strong>
      <span>Version {{ version }}. Installs over this one; nothing is lost.</span>
    </div>
    <button type="button" class="btn btn-ghost" @click="later">Later</button>
    <a class="btn btn-primary" :href="APK_URL" target="_blank" rel="noopener">Update</a>
  </div>
</template>

<style scoped>
.update { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0 16px 12px; padding: 12px 14px; border: 1px solid var(--violet); border-radius: var(--radius); background: var(--card); }
.text { display: flex; flex: 1 1 190px; flex-direction: column; gap: 2px; font-size: 13px; }
.text span { color: var(--text-soft); }
.btn-primary { text-decoration: none; }
</style>
