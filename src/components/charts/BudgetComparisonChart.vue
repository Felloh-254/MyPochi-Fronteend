<script setup>
import { computed } from 'vue'
import { Bar } from 'vue-chartjs'
import { formatPeriodShort } from '../../utils/period'
import { compactKsh, useChartTheme } from '../../composables/useChartTheme'

const props = defineProps({
  history: { type: Array, required: true }, // [{ month, income, expense }]
})
const theme = useChartTheme()

const chartData = computed(() => ({
  labels: props.history.map((h) => formatPeriodShort(h.month)),
  datasets: [
    {
      label: 'Income',
      data: props.history.map((h) => h.income),
      backgroundColor: theme.value.dark ? '#3ddc91' : '#22c47a',
      borderRadius: 6,
      borderSkipped: false,
      maxBarThickness: 22,
    },
    {
      label: 'Expenses',
      data: props.history.map((h) => h.expense),
      backgroundColor: theme.value.violet,
      borderRadius: 6,
      borderSkipped: false,
      maxBarThickness: 22,
    },
  ],
}))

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
    <Bar :data="chartData" :options="chartOptions" />
  </div>
</template>
