<script setup>
import { computed } from 'vue'
import { Bar } from 'vue-chartjs'
import { compactKsh, useChartTheme } from '../../composables/useChartTheme'

const props = defineProps({
  // { Mon: 1200, Tue: 300, ... }
  byWeekday: { type: Object, required: true },
})
const theme = useChartTheme()

// The busiest day is drawn in full colour, the rest softened.
const chartData = computed(() => {
  const values = Object.values(props.byWeekday)
  const max = Math.max(...values, 0)
  const v = theme.value.violet
  return {
    labels: Object.keys(props.byWeekday),
    datasets: [
      {
        label: 'Spent',
        data: values,
        backgroundColor: values.map((x) => (x === max && max > 0 ? v : v + '66')),
        hoverBackgroundColor: v,
        borderRadius: 8,
        borderSkipped: false,
        maxBarThickness: 34,
      },
    ],
  }
})

const chartOptions = computed(() => {
  const t = theme.value
  return {
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { left: 6, right: 4 } },
    plugins: { legend: { display: false } },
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
  <div style="height: 200px">
    <Bar :data="chartData" :options="chartOptions" />
  </div>
</template>
