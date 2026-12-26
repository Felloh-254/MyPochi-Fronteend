import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './services/chartSetup'
import './styles/tokens.css'

const theme = localStorage.getItem('mypochi_theme') === 'dark' ? 'dark' : 'light'
document.documentElement.dataset.theme = theme
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0a0b12' : '#f4f5fa')

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')
