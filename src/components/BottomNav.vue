<script setup>
import { useRoute } from 'vue-router'
import { useUiStore } from '../stores/ui'
import { useMpesaStore } from '../stores/mpesa'
import Icon from './Icon.vue'

// Phone navigation: the four most used destinations plus a central "Add".
// Everything else stays one tap away under "More" (the sidebar drawer).
const route = useRoute()
const ui = useUiStore()
const mpesa = useMpesaStore()

const isActive = (path) => route.path === path || (path === '/dashboard' && route.path === '/')
</script>

<template>
  <nav class="bottom-nav no-print" aria-label="Main">
    <router-link to="/dashboard" :class="{ active: isActive('/dashboard') }">
      <Icon name="dashboard" size="20" /><span>Home</span>
    </router-link>
    <router-link to="/transactions" :class="{ active: isActive('/transactions') }">
      <Icon name="transactions" size="20" /><span>Activity</span>
    </router-link>
    <button type="button" class="add" aria-label="Add a transaction" @click="ui.txnModalOpen = true">
      <span aria-hidden="true">+</span>
    </button>
    <router-link to="/inbox" :class="{ active: isActive('/inbox') }">
      <span class="icon-wrap">
        <Icon name="inbox" size="20" />
        <span v-if="mpesa.reviewCount" class="badge">{{ mpesa.reviewCount }}</span>
      </span>
      <span>M-Pesa</span>
    </router-link>
    <button type="button" :class="{ active: ui.mobileNavOpen }" @click="ui.mobileNavOpen = !ui.mobileNavOpen">
      <Icon name="menu" size="20" /><span>More</span>
    </button>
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
    align-items: center;
    padding: 6px 6px calc(6px + env(safe-area-inset-bottom));
    background: var(--card);
    border-top: 1px solid var(--line);
    box-shadow: 0 -6px 20px rgba(20, 20, 50, 0.06);
  }
  .bottom-nav a,
  .bottom-nav button {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 6px 0;
    border: none;
    background: none;
    color: var(--text-faint);
    font: inherit;
    font-size: 10.5px;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
  }
  .bottom-nav .active {
    color: var(--violet);
  }
  .bottom-nav .add {
    justify-self: center;
    width: 50px;
    height: 50px;
    margin-top: -18px;
    padding: 0;
    border-radius: 50%;
    background: var(--violet);
    color: #fff;
    font-size: 28px;
    font-weight: 400;
    line-height: 1;
    box-shadow: 0 6px 16px rgba(108, 92, 231, 0.4);
    justify-content: center;
  }
  .icon-wrap {
    position: relative;
    display: inline-flex;
  }
  .badge {
    position: absolute;
    top: -5px;
    right: -9px;
    min-width: 16px;
    padding: 0 4px;
    border-radius: 999px;
    background: var(--rose);
    color: #fff;
    font-size: 10px;
    line-height: 16px;
    text-align: center;
  }
}
</style>
