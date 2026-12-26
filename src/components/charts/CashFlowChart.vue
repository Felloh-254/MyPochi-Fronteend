<script setup>
import { computed } from 'vue'
import { Line } from 'vue-chartjs'
import { formatMonth } from '../../utils/format'
import { compactKsh, useChartTheme } from '../../composables/useChartTheme'

const props = defineProps({
  monthlyData: { type: Array, required: true },
})
const theme = useChartTheme()

// Vertical gradient under each line, fading to transparent.
function fade(color) {
  return (ctx) => {
    const { chart } = ctx
    if (!chart.chartArea) return 'transparent'
    const g = chart.ctx.createLinearGradient(0, chart.chartArea.top, 0, chart.chartArea.bottom)
    g.addColorStop(0, color + '40')
    g.addColorStop(1, color + '00')
    return g
  }
}

const chartData = computed(() => {
  const t = theme.value
  const line = (label, key, color) => ({
    label,
    data: props.monthlyData.map((m) => m[key]),
    borderColor: color,
    backgroundColor: fade(color),
    borderWidth: 2.5,
    tension: 0.4,
    fill: true,
    pointRadius: 0,
    pointHoverRadius: 5,
    pointHoverBackgroundColor: color,
    pointHoverBorderColor: t.card,
    pointHoverBorderWidth: 3,
  })
  return {
    labels: props.monthlyData.map((m) => formatMonth(m.month)),
    datasets: [line('Income', 'income', '#22c47a'), line('Expenses', 'expense', t.dark ? '#8b80ff' : '#6d5efc')],
  }
})

const chartOptions = computed(() => {
  const t = theme.value
  return {
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { left: 6, right: 4 } },
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        position: 'bottom',
        labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 6, boxHeight: 6, padding: 16, font: { size: 11.5 }, color: t.label },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        border: { display: false },
        grid: { color: t.grid },
        ticks: { font: { family: 'JetBrains Mono', size: 10.5 }, color: t.tick, callback: compactKsh, maxTicksLimit: 5 },
      },
      x: {
        border: { display: false },
        grid: { display: false },
        ticks: { font: { size: 11.5 }, color: t.label },
      },
    },
  }
})
</script>

<template>
  <div style="height: 230px">
    <Line :data="chartData" :options="chartOptions" />
  </div>
</template>
