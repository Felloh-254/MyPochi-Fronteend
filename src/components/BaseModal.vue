<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Icon from './Icon.vue'
import { isTopModal, popModal, pushModal } from '../composables/useScrollLock'

const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  // Block backdrop-click, Escape and the ✕ button from closing the modal —
  // used while a request is in flight so a stray click can't discard it.
  preventClose: { type: Boolean, default: false },
})
const emit = defineEmits(['close'])

const modalId = Symbol('modal')
const overlayEl = ref(null)
const bodyEl = ref(null)
const scrolled = ref(false)
// Inline size for the overlay while the on-screen keyboard shrinks the visible
// area, for browsers where 100dvh doesn't follow the keyboard (e.g. iOS Safari).
const viewportStyle = ref({})
let focusTimer = null

function requestClose() {
  if (props.preventClose) return
  emit('close')
}

function onKeydown(event) {
  if (event.key === 'Escape' && isTopModal(modalId)) {
    event.stopPropagation()
    requestClose()
  }
}

function onBodyScroll() {
  scrolled.value = (bodyEl.value?.scrollTop || 0) > 2
}

// Keep a focused field visible above the keyboard and the sticky action bar.
function revealField(field) {
  const body = bodyEl.value
  if (!body || !field || !body.contains(field)) return
  const fieldBox = field.getBoundingClientRect()
  const bodyBox = body.getBoundingClientRect()
  const vv = window.visualViewport
  const footer = body.querySelector('.modal-actions')
  const footerHeight = footer && !footer.contains(field) ? footer.offsetHeight : 0
  const visibleBottom = Math.min(bodyBox.bottom, vv ? vv.offsetTop + vv.height : window.innerHeight) - footerHeight
  if (fieldBox.top < bodyBox.top || fieldBox.bottom > visibleBottom) {
    field.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }
}

function onFocusIn(event) {
  if (!event.target.matches?.('input, select, textarea')) return
  clearTimeout(focusTimer)
  // Wait for the keyboard to finish sliding in before measuring.
  focusTimer = setTimeout(() => revealField(event.target), 320)
}

function syncViewport() {
  const vv = window.visualViewport
  if (!vv) return
  const keyboardOpen = vv.scale <= 1.01 && window.innerHeight - vv.height > 80
  viewportStyle.value = keyboardOpen ? { top: `${vv.offsetTop}px`, height: `${vv.height}px` } : {}
  const active = document.activeElement
  if (keyboardOpen && active && bodyEl.value?.contains(active)) revealField(active)
}

// The parent removes the modal with v-if, so a <Transition> in here never gets
// to play a leave animation. Instead, leave a non-interactive snapshot of the
// overlay behind that fades out and then removes itself.
function playLeaveAnimation() {
  const overlay = overlayEl.value
  if (!overlay || !overlay.isConnected) return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const ghost = overlay.cloneNode(true)
  ghost.setAttribute('aria-hidden', 'true')
  ghost.setAttribute('inert', '')
  ghost.removeAttribute('id')
  ghost.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'))
  ghost.classList.add('is-leaving')
  document.body.appendChild(ghost)
  const ghostBody = ghost.querySelector('.modal-body')
  if (ghostBody && bodyEl.value) ghostBody.scrollTop = bodyEl.value.scrollTop
  let removed = false
  const remove = () => {
    if (removed) return
    removed = true
    ghost.remove()
  }
  ghost.addEventListener('animationend', (event) => { if (event.target === ghost) remove() })
  setTimeout(remove, 400)
}

onMounted(() => {
  pushModal(modalId)
  document.addEventListener('keydown', onKeydown)
  window.visualViewport?.addEventListener('resize', syncViewport)
  window.visualViewport?.addEventListener('scroll', syncViewport)
  syncViewport()
})

onBeforeUnmount(() => {
  playLeaveAnimation()
  clearTimeout(focusTimer)
  popModal(modalId)
  document.removeEventListener('keydown', onKeydown)
  window.visualViewport?.removeEventListener('resize', syncViewport)
  window.visualViewport?.removeEventListener('scroll', syncViewport)
})
</script>

<template>
  <!-- Teleported so no transformed/animated ancestor can break position: fixed. -->
  <Teleport to="body">
    <div ref="overlayEl" class="modal-overlay" :style="viewportStyle" @click.self="requestClose">
      <div class="modal" role="dialog" aria-modal="true" :aria-label="title">
        <div class="modal-head" :class="{ scrolled }">
          <div class="modal-heading">
            <h3>{{ title }}</h3>
            <p v-if="subtitle" class="modal-subtitle">{{ subtitle }}</p>
          </div>
          <button class="icon-btn" @click="requestClose" :disabled="preventClose" aria-label="Close">
            <Icon name="close" size="16" />
          </button>
        </div>
        <div ref="bodyEl" class="modal-body" @scroll.passive="onBodyScroll" @focusin="onFocusIn">
          <slot />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.modal-overlay {
  --modal-pad-x: 24px;
  --modal-pad-bottom: 24px;
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 100vh;
  height: 100dvh;
  background: rgba(20, 20, 43, 0.48);
  -webkit-backdrop-filter: blur(5px);
  backdrop-filter: blur(5px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 50;
  padding: 24px 16px;
  overflow: hidden;
  overscroll-behavior: contain;
  animation: overlay-in 0.2s ease-out;
}
.modal {
  position: relative;
  display: flex;
  flex-direction: column;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 16px;
  width: min(520px, 100%);
  min-width: 0;
  max-height: 100%;
  overflow: hidden;
  box-shadow: 0 20px 56px rgba(20, 20, 43, 0.2), 0 3px 10px rgba(20, 20, 43, 0.05);
  animation: modal-in 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}
.modal-head {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 24px var(--modal-pad-x) 16px;
  border-bottom: 1px solid transparent;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.modal-head.scrolled {
  border-bottom-color: var(--line);
  box-shadow: 0 6px 12px -10px rgba(20, 20, 43, 0.25);
}
.modal-head h3 {
  font-size: 20px;
  line-height: 1.15;
  color: var(--ink);
}
.modal-heading { min-width: 0; }
.modal-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  padding: 4px var(--modal-pad-x) var(--modal-pad-bottom);
  /* Leave room for the sticky action bar when fields scroll into view. */
  scroll-padding-top: 12px;
  scroll-padding-bottom: 96px;
}
.modal :deep(.field-row) { grid-template-columns: repeat(2, minmax(0, 1fr)); min-width: 0; }
.modal :deep(.field-row > *) { min-width: 0; }
.modal :deep(.field-row) { gap: 10px; }
.modal :deep(input), .modal :deep(select), .modal :deep(textarea) { max-width: 100%; min-width: 0; }
/* The action bar is pinned to the bottom of the scrolling body so the primary
   button stays reachable however long the form gets. */
.modal-body :deep(.modal-actions) {
  position: sticky;
  /* Sticky offsets are measured inside the body's padding; cancel it so the
     bar sits flush with the bottom edge. */
  bottom: calc(-1 * var(--modal-pad-bottom));
  z-index: 1;
  flex-wrap: wrap;
  margin: 20px calc(-1 * var(--modal-pad-x)) calc(-1 * var(--modal-pad-bottom));
  padding: 14px var(--modal-pad-x) var(--modal-pad-bottom);
  background: var(--card);
  border-top: 1px solid var(--line);
}
.modal-subtitle { margin-top: 7px; color: var(--text-soft); font-size: 13px; line-height: 1.5; }
.icon-btn {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--canvas);
  border: 1px solid var(--line);
  color: var(--text-faint);
  padding: 0;
  border-radius: 9px;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}
.icon-btn:hover {
  background: var(--rose-soft);
  border-color: transparent;
  color: var(--rose);
}
.icon-btn:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
.icon-btn:disabled:hover {
  background: var(--canvas);
  border-color: var(--line);
  color: var(--text-faint);
}

/* Snapshot left behind on close (see playLeaveAnimation). */
.modal-overlay.is-leaving {
  pointer-events: none;
  animation: overlay-out 0.18s ease-in forwards;
}
.modal-overlay.is-leaving .modal {
  animation: modal-out 0.18s ease-in forwards;
}

@keyframes overlay-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes overlay-out {
  from { opacity: 1; }
  to { opacity: 0; }
}
@keyframes modal-in {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@keyframes modal-out {
  from {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  to {
    opacity: 0;
    transform: translateY(8px) scale(0.985);
  }
}
@keyframes sheet-in {
  from { transform: translateY(100%); }
  to { transform: translateY(0); }
}
@keyframes sheet-out {
  from { transform: translateY(0); }
  to { transform: translateY(100%); }
}

@media (max-height: 720px) {
  .modal-overlay { --modal-pad-bottom: 18px; padding-top: 16px; padding-bottom: 16px; }
  .modal-head { padding-top: 18px; padding-bottom: 12px; }
  .modal :deep(.field) { margin-bottom: 9px; gap: 4px; }
  .modal :deep(.field input), .modal :deep(.field select), .modal :deep(.field textarea) { min-height: 38px; padding-top: 8px; padding-bottom: 8px; }
  .modal-body :deep(.modal-actions) { margin-top: 12px; padding-top: 12px; }
}

/* Phones: a bottom sheet that clears the home indicator and the keyboard. */
@media (max-width: 640px) {
  .modal-overlay {
    --modal-pad-x: 18px;
    --modal-pad-bottom: calc(16px + env(safe-area-inset-bottom, 0px));
    align-items: flex-end;
    padding: max(12px, env(safe-area-inset-top, 0px)) 0 0;
  }
  .modal {
    width: 100%;
    border-bottom: 0;
    border-radius: 20px 20px 0 0;
    box-shadow: 0 -12px 40px rgba(20, 20, 43, 0.18);
    animation: sheet-in 0.3s cubic-bezier(0.22, 1, 0.36, 1);
  }
  /* Grab handle — decorative, signals a sheet. */
  .modal::before {
    content: '';
    position: absolute;
    top: 8px;
    left: 50%;
    width: 36px;
    height: 4px;
    margin-left: -18px;
    border-radius: 4px;
    background: var(--line);
  }
  .modal-head {
    padding-top: 22px;
    padding-bottom: 12px;
  }
  .modal-head h3 { font-size: 18px; }
  .modal-overlay.is-leaving .modal {
    animation: sheet-out 0.2s ease-in forwards;
  }
}
</style>
