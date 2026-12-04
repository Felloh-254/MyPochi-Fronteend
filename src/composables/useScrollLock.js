// Page scroll lock shared by every open modal.
//
// Modals can stack (e.g. a confirm on top of a form), so the lock is reference
// counted: the page is frozen when the first modal opens and restored only when
// the last one closes. The stack also tells a modal whether it is the topmost
// one, so Escape only closes the modal the user is looking at.

const stack = []
let saved = null

function lockPage() {
  const html = document.documentElement
  const body = document.body
  // Keep the layout from shifting sideways when a desktop scrollbar disappears.
  const scrollbar = window.innerWidth - html.clientWidth
  saved = {
    htmlOverflow: html.style.overflow,
    bodyOverflow: body.style.overflow,
    bodyPaddingRight: body.style.paddingRight,
  }
  html.style.overflow = 'hidden'
  body.style.overflow = 'hidden'
  if (scrollbar > 0) {
    const current = parseFloat(getComputedStyle(body).paddingRight) || 0
    body.style.paddingRight = `${current + scrollbar}px`
  }
}

function unlockPage() {
  if (!saved) return
  const html = document.documentElement
  const body = document.body
  html.style.overflow = saved.htmlOverflow
  body.style.overflow = saved.bodyOverflow
  body.style.paddingRight = saved.bodyPaddingRight
  saved = null
}

export function pushModal(id) {
  if (typeof document === 'undefined') return
  if (!stack.length) lockPage()
  stack.push(id)
}

export function popModal(id) {
  if (typeof document === 'undefined') return
  const index = stack.lastIndexOf(id)
  if (index === -1) return
  stack.splice(index, 1)
  if (!stack.length) unlockPage()
}

export function isTopModal(id) {
  return stack[stack.length - 1] === id
}
