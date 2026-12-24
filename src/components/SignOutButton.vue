<script setup>
import { nextTick, ref } from 'vue'
import Icon from './Icon.vue'
import { useSignOut } from '../composables/useSignOut'

// A sign-out button that asks once before signing out, inline, so a stray
// tap on a phone never ends the session by surprise.
defineProps({
  // 'block' fills its container (sheets, menus); 'inline' sizes to content.
  layout: { type: String, default: 'block' },
  // 'light' on white surfaces, 'dark' on the dark sidebar.
  theme: { type: String, default: 'light' },
})

const signOut = useSignOut()
const confirming = ref(false)
const cancelBtn = ref(null)

async function ask() {
  confirming.value = true
  await nextTick()
  cancelBtn.value?.focus()
}
</script>

<template>
  <div :class="['sign-out', layout, theme]">
    <button v-if="!confirming" type="button" class="sign-out-btn" @click="ask">
      <Icon name="logout" size="18" />
      <span>Sign out</span>
    </button>
    <div v-else class="sign-out-confirm" role="group" aria-label="Confirm sign out">
      <p>Sign out of MyPochi?</p>
      <div class="sign-out-actions">
        <button ref="cancelBtn" type="button" class="cancel" @click="confirming = false">Cancel</button>
        <button type="button" class="confirm" @click="signOut">Sign out</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sign-out.block { width: 100%; }

.sign-out-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  min-height: 48px;
  padding: 0 18px;
  border: 1px solid #f6cdd3;
  border-radius: 12px;
  background: #fff;
  color: #c43a4d;
  font-size: 15px;
  font-weight: 700;
  transition: background 0.15s ease, transform 0.15s ease;
}
.block .sign-out-btn { width: 100%; }
.sign-out-btn:hover { background: #fff4f5; }
.sign-out-btn:active { transform: scale(0.98); }

.sign-out-confirm {
  padding: 14px;
  border: 1px solid #f6cdd3;
  border-radius: 12px;
  background: #fff4f5;
  animation: confirm-in 0.18s ease-out;
}
.sign-out-confirm p {
  margin: 0 0 12px;
  color: #8a2c3b;
  font-size: 14px;
  font-weight: 700;
}
.sign-out-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.sign-out-actions button {
  min-height: 44px;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 700;
}
.cancel { border: 1px solid var(--line); background: #fff; color: var(--text); }
.confirm { border: 0; background: var(--rose); color: #fff; }
.confirm:active, .cancel:active { transform: scale(0.97); }

/* Dark sidebar variant. */
.dark .sign-out-btn {
  justify-content: flex-start;
  min-height: 42px;
  padding: 0 12px;
  border: 0;
  background: transparent;
  color: #b9b9dc;
  font-size: 13.5px;
  font-weight: 500;
}
.dark .sign-out-btn:hover { background: var(--ink-2); color: #fff; }
.dark .sign-out-confirm { border-color: #45456f; background: var(--ink-2); }
.dark .sign-out-confirm p { color: #fff; font-size: 13px; }
.dark .cancel { border-color: #45456f; background: transparent; color: #d6d6f0; }
.dark .sign-out-actions button { min-height: 38px; font-size: 13px; }

@keyframes confirm-in {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}
</style>
