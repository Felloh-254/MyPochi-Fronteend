<script setup>
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useUiStore } from '../stores/ui'
import { useMpesaStore } from '../stores/mpesa'
import Icon from './Icon.vue'

// Phone navigation: the four most used places plus a central "Add".
// Everything else, including the account and sign out, is under "More",
// which opens a sheet from the bottom (MoreSheet).
const route = useRoute()
const ui = useUiStore()
const mpesa = useMpesaStore()

const HINT_KEY = 'mypochi_more_hint_seen'
const showHint = ref(false)

const isActive = (path) => route.path === path || (path === '/dashboard' && route.path === '/')

// "More" is active while its sheet is open or one of its pages is showing.
const morePaths = ['/accounts', '/budgets', '/goals', '/recurring', '/insights', '/reports', '/fundraisers', '/phone-sync', '/import', '/settings']
const moreActive = () => ui.moreSheetOpen || morePaths.some((p) => route.path === p || route.path.startsWith(`${p}/`))

function dismissHint() {
  showHint.value = false
  localStorage.setItem(HINT_KEY, '1')
}

function openMore() {
  dismissHint()
  ui.moreSheetOpen = !ui.moreSheetOpen
}

// A one-time pointer for first-time users, shown after the page settles.
onMounted(() => {
  if (localStorage.getItem(HINT_KEY)) return
  setTimeout(() => {
    if (!localStorage.getItem(HINT_KEY) && window.matchMedia('(max-width: 760px)').matches) showHint.value = true
  }, 1200)
})
</script>

<template>
  <nav class="bottom-nav no-print" aria-label="Main">
    <router-link to="/dashboard" :class="{ active: isActive('/dashboard') }" :aria-current="isActive('/dashboard') ? 'page' : undefined">
      <span class="pill"><Icon name="home" size="21" /></span><span class="label">Home</span>
    </router-link>
    <router-link to="/transactions" :class="{ active: isActive('/transactions') }" :aria-current="isActive('/transactions') ? 'page' : undefined">
      <span class="pill"><Icon name="transactions" size="21" /></span><span class="label">Activity</span>
    </router-link>
    <button type="button" class="add" @click="ui.txnModalOpen = true">
      <span class="add-circle" aria-hidden="true"><Icon name="plus" size="24" /></span>
      <span class="label">Add</span>
    </button>
    <router-link to="/inbox" :class="{ active: isActive('/inbox') }" :aria-current="isActive('/inbox') ? 'page' : undefined">
      <span class="pill">
        <Icon name="inbox" size="21" />
        <span v-if="mpesa.reviewCount" class="badge" :aria-label="`${mpesa.reviewCount} to review`">{{ mpesa.reviewCount > 99 ? '99+' : mpesa.reviewCount }}</span>
      </span>
      <span class="label">M-Pesa</span>
    </router-link>
    <button
      type="button"
      :class="{ active: moreActive() }"
      aria-haspopup="dialog"
      :aria-expanded="ui.moreSheetOpen"
      @click="openMore"
    >
      <span class="pill"><Icon name="grid" size="21" /></span><span class="label">More</span>
    </button>

    <Transition name="hint">
      <div v-if="showHint" class="hint" role="status">
        <p><strong>New here?</strong> Tap <b>More</b> for budgets, goals, reports, settings and sign out.</p>
        <button type="button" class="hint-ok" @click="dismissHint">Got it</button>
      </div>
    </Transition>
  </nav>
</template>

<style scoped>
.bottom-nav {
  display: none;
}
@media (max-width: 760px) {
  .bottom-nav {
    position: fixed;
    z-index: 30;
    left: 0;
    right: 0;
    bottom: 0;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    align-items: end;
    padding: 6px 4px calc(6px + env(safe-area-inset-bottom));
    background: var(--glass-card);
    -webkit-backdrop-filter: saturate(1.8) blur(18px);
    backdrop-filter: saturate(1.8) blur(18px);
    border-top: 1px solid var(--line);
    box-shadow: 0 -8px 30px -12px rgba(15, 17, 36, 0.18);
  }
  .bottom-nav a,
  .bottom-nav > button {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    min-height: 56px;
    padding: 4px 0 2px;
    border: none;
    background: none;
    color: var(--text-faint);
    transition: color 0.2s ease;
    font: inherit;
    text-decoration: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .label {
    font-size: 11.5px;
    font-weight: 600;
    line-height: 1.2;
  }
  /* The active tab gets a soft pill behind its icon, not just a colour change. */
  .pill {
    position: relative;
    display: grid;
    place-items: center;
    width: 56px;
    height: 30px;
    border-radius: 99px;
    transition: background 0.25s var(--ease), transform 0.25s var(--ease);
  }
  .bottom-nav .active {
    color: var(--accent-ink);
  }
  .bottom-nav .active .pill {
    background: var(--accent-soft);
    animation: pill-in 0.35s var(--ease);
  }
  @keyframes pill-in {
    from { transform: scaleX(0.6); opacity: 0.4; }
    to { transform: scaleX(1); opacity: 1; }
  }
  .bottom-nav .active .label {
    font-weight: 700;
  }
  .bottom-nav a:active .pill,
  .bottom-nav > button:active .pill {
    background: var(--accent-soft);
    transform: scale(0.94);
  }

  .add {
    color: var(--accent-ink) !important;
  }
  .add-circle {
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    margin-top: -22px;
    border: 4px solid var(--canvas);
    border-radius: 50%;
    background: linear-gradient(135deg, var(--violet), color-mix(in srgb, var(--violet) 60%, var(--teal)));
    color: #fff;
    box-shadow: 0 8px 20px -4px color-mix(in srgb, var(--violet) 60%, transparent);
    transition: transform 0.2s var(--ease);
  }
  .add:active .add-circle {
    transform: scale(0.93);
  }

  .badge {
    position: absolute;
    top: -3px;
    right: 6px;
    min-width: 18px;
    padding: 0 5px;
    border: 2px solid var(--card);
    border-radius: 999px;
    background: var(--rose);
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    line-height: 14px;
    text-align: center;
  }

  /* First-time pointer, anchored above the "More" tab. */
  .hint {
    position: absolute;
    right: 10px;
    bottom: calc(100% + 12px);
    width: min(280px, calc(100vw - 20px));
    padding: 14px;
    border-radius: 14px;
    background: var(--hero-solid);
    color: var(--hero-ink);
    box-shadow: var(--shadow-lg);
  }
  .hint::after {
    content: '';
    position: absolute;
    right: calc(10vw - 17px);
    bottom: -7px;
    width: 14px;
    height: 14px;
    background: var(--hero-solid);
    transform: rotate(45deg);
  }
  .hint p {
    margin: 0;
    font-size: 13.5px;
    line-height: 1.45;
    color: var(--hero-soft);
  }
  .hint strong { color: #fff; }
  .hint b { color: #c9c2ff; }
  .hint-ok {
    display: block;
    min-height: 38px;
    margin: 10px 0 0 auto;
    padding: 0 16px;
    border: 0;
    border-radius: 10px;
    background: var(--violet);
    color: #fff;
    font-size: 13px;
    font-weight: 700;
  }
  .hint-enter-active, .hint-leave-active { transition: opacity 0.2s ease, transform 0.2s ease; }
  .hint-enter-from, .hint-leave-to { opacity: 0; transform: translateY(6px); }
}
</style>
