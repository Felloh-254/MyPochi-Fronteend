import { computed } from 'vue'
import { useUiStore } from '../stores/ui'

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

// Chart colours read from the design tokens, recomputed when the theme flips.
export function useChartTheme() {
  const ui = useUiStore()
  return computed(() => {
    void ui.theme // dependency: re-read the tokens after a theme change
    return {
      grid: cssVar('--chart-grid'),
      tick: cssVar('--chart-tick'),
      label: cssVar('--chart-label'),
      card: cssVar('--card'),
      violet: cssVar('--violet'),
      mint: cssVar('--mint'),
      mintSoft: cssVar('--mint-soft'),
      dark: ui.theme === 'dark',
    }
  })
}

// "Ksh 140K" rather than "Ksh 140000" on value axes.
export function compactKsh(value) {
  return 'Ksh ' + new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}
