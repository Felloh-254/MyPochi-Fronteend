<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useUiStore } from '../stores/ui'
import { isTopModal, popModal, pushModal } from '../composables/useScrollLock'
import Icon from './Icon.vue'
import SignOutButton from './SignOutButton.vue'

// Phone menu: everything not on the bottom bar, as labelled tiles with a
// one-line description, plus the user's account and sign out. It slides up
// from the bottom, where the "More" button that opens it is.
const route = useRoute()
const auth = useAuthStore()
const ui = useUiStore()

const sections = [
  {
    title: 'Plan your money',
    items: [
      { to: '/accounts', label: 'Accounts', hint: 'Balances & wallets', icon: 'wallet', tone: 'violet' },
      { to: '/budgets', label: 'Budgets', hint: 'Spending limits', icon: 'budgets', tone: 'teal' },
      { to: '/goals', label: 'Goals', hint: 'Save for something', icon: 'target', tone: 'mint' },
      { to: '/recurring', label: 'Recurring', hint: 'Bills & salary', icon: 'repeat', tone: 'amber' },
    ],
  },
  {
    title: 'See how you are doing',
    items: [
      { to: '/insights', label: 'Insights', hint: 'Spending patterns', icon: 'trending', tone: 'violet' },
      { to: '/reports', label: 'Reports', hint: 'Export & print', icon: 'fileText', tone: 'teal' },
    ],
  },
  {
    title: 'Tools',
    items: [
      { to: '/fundraisers', label: 'Fundraisers', hint: 'Harambee & groups', icon: 'users', tone: 'rose' },
      { to: '/phone-sync', label: 'Phone sync', hint: 'Auto-record M-Pesa', icon: 'mobile', tone: 'mint' },
      { to: '/import', label: 'Import', hint: 'Bank statements', icon: 'upload', tone: 'amber' },
      { to: '/settings', label: 'Settings', hint: 'Account & app', icon: 'settings', tone: 'slate' },
    ],
  },
]

const sheetId = Symbol('more-sheet')
const sheetEl = ref(null)

const isActive = (to) => route.path === to || route.path.startsWith(`${to}/`)

function close() {
  ui.moreSheetOpen = false
}

function onKeydown(event) {
  if (event.key === 'Escape' && isTopModal(sheetId)) close()
}

watch(
  () => ui.moreSheetOpen,
  async (open) => {
    if (open) {
      pushModal(sheetId)
      document.addEventListener('keydown', onKeydown)
      await nextTick()
      sheetEl.value?.focus()
    } else {
      popModal(sheetId)
      document.removeEventListener('keydown', onKeydown)
    }
  },
)

// Any navigation (including the phone's back button) closes the sheet.
watch(() => route.fullPath, close)

onBeforeUnmount(() => {
  popModal(sheetId)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="more">
      <div v-if="ui.moreSheetOpen" class="more-overlay no-print" @click.self="close">
        <section
          ref="sheetEl"
          class="more-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="more-title"
          tabindex="-1"
        >
          <div class="grab" aria-hidden="true"></div>

          <header class="more-head">
            <div class="account">
              <img
                v-if="auth.user?.avatar || auth.user?.avatar_url || auth.user?.picture"
                :src="auth.user.avatar || auth.user.avatar_url || auth.user.picture"
                alt=""
                class="avatar"
              />
              <span v-else class="avatar initials" aria-hidden="true">{{ auth.initials }}</span>
              <div class="who">
                <h2 id="more-title">{{ auth.user?.name || 'Your account' }}</h2>
                <p>{{ auth.user?.email }}</p>
              </div>
            </div>
            <button type="button" class="close" aria-label="Close menu" @click="close">
              <Icon name="close" size="20" />
            </button>
          </header>

          <div class="more-body">
            <nav v-for="section in sections" :key="section.title" class="section" :aria-label="section.title">
              <h3>{{ section.title }}</h3>
              <div class="tiles">
                <router-link
                  v-for="item in section.items"
                  :key="item.to"
                  :to="item.to"
                  :class="['tile', `tone-${item.tone}`, { active: isActive(item.to) }]"
                  :aria-current="isActive(item.to) ? 'page' : undefined"
                  @click="close"
                >
                  <span class="tile-icon"><Icon :name="item.icon" size="20" /></span>
                  <span class="tile-text">
                    <strong>{{ item.label }}</strong>
                    <small>{{ item.hint }}</small>
                  </span>
                </router-link>
              </div>
            </nav>

            <SignOutButton class="more-signout" />
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.more-overlay {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: var(--overlay);
}

.more-sheet {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 560px;
  max-height: calc(100dvh - 48px);
  border-radius: 24px 24px 0 0;
  background: var(--canvas);
  box-shadow: var(--shadow-lg);
  outline: none;
}

.grab {
  width: 40px;
  height: 5px;
  margin: 10px auto 0;
  border-radius: 99px;
  background: var(--line-strong);
}

.more-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px 14px 20px;
}
.account {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
  min-width: 0;
}
.avatar {
  width: 46px;
  height: 46px;
  flex-shrink: 0;
  border-radius: 50%;
  object-fit: cover;
}
.initials {
  display: grid;
  place-items: center;
  background: var(--mint);
  color: var(--ink);
  font-family: 'Space Grotesk', sans-serif;
  font-size: 16px;
  font-weight: 700;
}
.who { min-width: 0; }
.who h2 {
  overflow: hidden;
  font-size: 17px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.who p {
  overflow: hidden;
  margin-top: 2px;
  color: var(--text-soft);
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.close {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border: 0;
  border-radius: 50%;
  background: var(--card);
  color: var(--text-soft);
  box-shadow: var(--shadow-sm);
}

.more-body {
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0 16px calc(20px + env(safe-area-inset-bottom));
}

.section + .section { margin-top: 16px; }
.section h3 {
  margin: 0 4px 8px;
  color: var(--text-soft);
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.tiles {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.tile {
  --tone: var(--violet-deep);
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 64px;
  padding: 10px 10px 10px 10px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--card);
  color: var(--text);
  text-decoration: none;
  transition: transform 0.12s ease, border-color 0.15s ease;
}
.tile:active { transform: scale(0.97); }
.tile.active { border-color: color-mix(in srgb, var(--tone) 55%, transparent); box-shadow: 0 0 0 1px color-mix(in srgb, var(--tone) 35%, transparent); }
.tile-icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 11px;
  color: var(--tone);
  background: color-mix(in srgb, var(--tone) 14%, transparent);
}
.tile-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.tile-text strong { font-size: 14.5px; font-weight: 700; line-height: 1.25; }
.tile-text small { color: var(--text-soft); font-size: 12px; line-height: 1.3; }

.tone-violet { --tone: var(--violet-deep); }
.tone-teal { --tone: var(--teal); }
.tone-mint { --tone: var(--mint); }
.tone-amber { --tone: var(--amber); }
.tone-rose { --tone: var(--rose); }
.tone-slate { --tone: var(--text-soft); }

.more-signout { margin-top: 18px; }

.more-enter-active, .more-leave-active { transition: background 0.25s ease; }
.more-enter-active .more-sheet { animation: sheet-up 0.32s cubic-bezier(0.22, 1, 0.36, 1); }
.more-leave-active .more-sheet { animation: sheet-up 0.2s ease-in reverse; }
.more-enter-from, .more-leave-to { background: transparent; }

@keyframes sheet-up {
  from { transform: translateY(100%); }
  to { transform: translateY(0); }
}

@media (max-width: 360px) {
  .tile { gap: 8px; padding: 9px 8px; }
  .tile-icon { width: 34px; height: 34px; }
  .tile-text strong { font-size: 13.5px; }
  .tile-text small { font-size: 11.5px; }
}
</style>
