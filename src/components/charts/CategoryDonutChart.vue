<script setup>
import { computed } from 'vue'
import { Doughnut } from 'vue-chartjs'
import { useChartTheme } from '../../composables/useChartTheme'

const props = defineProps({
  budgets: { type: Array, required: true },
})

const theme = useChartTheme()

const chartData = computed(() => ({
  labels: props.budgets.map((b) => b.name),
  datasets: [
    {
      data: props.budgets.map((b) => b.spent),
      backgroundColor: props.budgets.map((b) => b.color),
      borderWidth: 3,
      borderColor: theme.value.card,
      borderRadius: 6,
      hoverOffset: 6,
      spacing: 2,
    },
  ],
}))

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: '72%',
  plugins: { legend: { display: false } },
}
</script>

<template>
  <div style="height: 200px">
    <Doughnut :data="chartData" :options="chartOptions" />
  </div>
</template>
