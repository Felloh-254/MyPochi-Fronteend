// Photography used on the welcome, sign-up and "Add account" screens.
// All photos are from Unsplash (free to use under the Unsplash License,
// https://unsplash.com/license) and are served from their CDN, which resizes
// and compresses them on the fly. Every place that shows one also paints a
// gradient underneath, so the screen still looks right offline.

function unsplash(id, width = 900, height) {
  const size = height ? `&h=${height}` : ''
  return `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&q=70&w=${width}${size}`
}

// Welcome screen, one per onboarding card (in order).
export const ONBOARDING_IMAGES = [
  {
    // Laptop showing a finance dashboard: "See the full picture"
    src: unsplash('1460925895917-afdab827c52f', 900, 560),
    alt: 'Laptop showing charts of income and spending',
    credit: 'Unsplash',
  },
  {
    // Seedling growing out of coins: "Make a plan that fits"
    src: unsplash('1579621970563-ebec7560ff3e', 900, 560),
    alt: 'A young plant growing out of a pile of coins',
    credit: 'Unsplash',
  },
  {
    // Paying with a phone at a counter: "Keep everything close"
    src: unsplash('1556742049-0cfed4f6a45d', 900, 560),
    alt: 'Customer paying with a mobile phone at a shop counter',
    credit: 'Unsplash',
  },
]

// Sign-in / sign-up brand panel.
export const AUTH_IMAGE = {
  src: unsplash('1563013544-824ae1b704d3', 1000, 1300),
  alt: 'Hand holding a bank card next to a laptop',
}

// "Add an account" picker, one banner per institution group.
export const GROUP_IMAGES = {
  mobile: unsplash('1512428559087-560fa5ceab42', 720, 200),
  bank: unsplash('1554224155-6726b3ff858f', 720, 200),
  savings: unsplash('1567427017947-545c5f8d16ad', 720, 200),
  loan: unsplash('1604594849809-dfedbc827105', 720, 200),
}

// Accounts page, shown when there are no accounts yet.
export const EMPTY_ACCOUNTS_IMAGE = unsplash('1434626881859-194d67b2b86f', 640, 360)
