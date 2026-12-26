import {
  Chart as ChartJS,
  LineElement,
  PointElement,
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  Filler,
  Legend,
  Tooltip,
} from 'chart.js'

ChartJS.register(LineElement, PointElement, ArcElement, BarElement, CategoryScale, LinearScale, Filler, Legend, Tooltip)

// Shared look: rounded tooltips on a dark surface, smooth easing.
ChartJS.defaults.font.family = 'Inter, system-ui, sans-serif'
ChartJS.defaults.animation.duration = 700
ChartJS.defaults.animation.easing = 'easeOutQuart'
Object.assign(ChartJS.defaults.plugins.tooltip, {
  backgroundColor: '#17153a',
  titleColor: '#ffffff',
  bodyColor: 'rgba(233, 231, 255, 0.85)',
  borderColor: 'rgba(255, 255, 255, 0.12)',
  borderWidth: 1,
  padding: 10,
  cornerRadius: 10,
  boxPadding: 4,
  usePointStyle: true,
})
