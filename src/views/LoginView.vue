<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { lastSignedInEmail, useAuthStore } from '../stores/auth'
import { safeRedirect } from '../router'
import logo from '../assets/Logo.png'
import { isAndroidApp } from '../native/mpesaSms'
import ErrorAlert from '../components/ErrorAlert.vue'
import Icon from '../components/Icon.vue'
import { useUiStore } from '../stores/ui'
import ThemeToggle from '../components/ThemeToggle.vue'
import { AUTH_IMAGE, ONBOARDING_IMAGES } from '../utils/imagery'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const ui = useUiStore()
const mode = ref(route.query.mode === 'register' ? 'register' : 'login')
const isOnboarding = computed(() => route.name === 'onboarding')
const onboardingStep = ref(0)
const onboardingCards = [
  { eyebrow: 'A calmer money routine', title: 'See the full picture.', body: 'Bring your accounts and everyday spending into one clear place.', icon: 'wallet', points: ['Balances across your wallets', 'Recent activity at a glance'], image: ONBOARDING_IMAGES[0] },
  { eyebrow: 'Plan with confidence', title: 'Make a plan that fits.', body: 'Set spending limits, build savings goals, and keep upcoming bills in view.', icon: 'target', points: ['Flexible monthly budgets', 'Goals that show your progress'], image: ONBOARDING_IMAGES[1] },
  { eyebrow: 'Built around your day', title: 'Keep everything close.', body: 'Add transactions quickly or connect M-Pesa to keep your records up to date.', icon: 'mobile', points: ['Quick entry when you need it', 'A clear path to every tool'], image: ONBOARDING_IMAGES[2] },
]
// Slide direction for the card content: forward on Continue, back on Back.
const slideDir = ref('next')
const currentCard = computed(() => onboardingCards[onboardingStep.value])
function goBack() {
  slideDir.value = 'prev'
  onboardingStep.value--
}
// Warm the image cache so the next card's photo is ready when it is shown.
onMounted(() => {
  ;[...ONBOARDING_IMAGES, AUTH_IMAGE].forEach(({ src }) => { const img = new Image(); img.src = src })
})
function continueOnboarding() {
  slideDir.value = 'next'
  if (onboardingStep.value < onboardingCards.length - 1) onboardingStep.value++
  else router.push({ name: 'login', query: { mode: 'register' } })
}
// After a session expires, or on a device someone has signed in on before,
// the email is filled in so only the password is needed.
const form = reactive({
  email: auth.sessionNotice?.email || (mode.value === 'login' ? lastSignedInEmail() : ''),
  password: '',
  name: '',
})
const showPassword = ref(false)
const passwordInput = ref(null)

// Typing again clears the last error instead of leaving it on screen.
watch(() => [form.email, form.password, form.name], () => {
  if (auth.error) auth.error = null
})
const googleReady = ref(false)
// Google blocks its sign-in inside app WebViews, so the Android app uses
// email and password (a native Google sign-in can be added later).
const googleClientId = isAndroidApp() ? '' : import.meta.env.VITE_GOOGLE_CLIENT_ID
const showGoogle = !isAndroidApp()

function handleGoogleCredential(response) {
  auth.googleLogin(response.credential)
    .then(goToApp)
    .catch(() => {})
}

// True from a successful sign-in until the next page is on screen, so the
// button keeps saying "Signing you in…" instead of looking like it failed.
const redirecting = ref(false)
const busy = computed(() => auth.loading || redirecting.value)

// Opens the signed-in app. The next page's code is loaded on demand; if that
// fails (poor connection, or an old copy of the app after a deploy), a full
// page load is used instead of leaving the user on the sign-in screen.
async function goToApp() {
  const target = safeRedirect(route.query.redirect)
  redirecting.value = true
  try {
    await router.replace(target)
  } catch {
    // handled below
  }
  if (router.currentRoute.value.meta.requiresAuth) return
  window.location.replace(target)
}

// Fetch the dashboard's code while the user types, so it opens at once.
onMounted(() => {
  import('./DashboardView.vue').catch(() => {})
})

function loadGoogleSignIn() {
  if (!googleClientId) return
  const initialize = () => {
    window.google.accounts.id.initialize({ client_id: googleClientId, callback: handleGoogleCredential })
    googleReady.value = true
  }
  if (window.google?.accounts?.id) return initialize()
  const script = document.createElement('script')
  script.src = 'https://accounts.google.com/gsi/client'
  script.async = true
  script.defer = true
  script.onload = initialize
  document.head.appendChild(script)
}

function signInWithGoogle() {
  if (!googleClientId) {
    auth.error = 'Google sign-in is not configured.'
    return
  }
  if (googleReady.value) window.google.accounts.id.prompt()
}

onMounted(loadGoogleSignIn)

function togglePassword() {
  showPassword.value = !showPassword.value
  passwordInput.value?.focus()
}

async function submit() {
  try {
    if (mode.value === 'login') await auth.login(form.email, form.password)
    else await auth.register(form.email, form.password, form.name)
  } catch {
    // The auth store exposes its error state to the form.
    return
  }
  await goToApp()
}

function toggleMode() {
  mode.value = mode.value === 'login' ? 'register' : 'login'
  // A new account is for someone new: don't carry over the remembered email.
  if (mode.value === 'register' && form.email === lastSignedInEmail()) form.email = ''
  auth.$patch({ error: null, sessionNotice: null })
}
</script>

<template>
  <div v-if="isOnboarding" class="welcome-screen">
    <div class="welcome-glow" aria-hidden="true"></div>
    <header class="welcome-header">
      <router-link to="/" class="welcome-brand"><img :src="logo" alt="MyPochi" /></router-link>
      <div class="welcome-header-actions">
        <ThemeToggle show-label />
        <router-link to="/login" class="welcome-signin">Sign in</router-link>
      </div>
    </header>
    <main class="welcome-main">
      <div class="welcome-intro">
        <span class="welcome-overline"><Icon name="sparkles" size="14" /> Money, made easier</span>
        <h1>A clearer way to<br class="desktop-break" /> manage <span class="grad-text">your money.</span></h1>
        <p>Everyday finance tools, thoughtfully brought together. M-Pesa, banks, budgets and goals in one calm place.</p>
        <ul class="welcome-proof">
          <li><strong>M-Pesa</strong><span>auto-synced</span></li>
          <li><strong>10+</strong><span>Kenyan banks</span></li>
          <li><strong>100%</strong><span>yours, private</span></li>
        </ul>
      </div>
      <section class="onboarding-card" aria-live="polite">
        <div class="onboarding-media">
          <Transition name="media" mode="default">
            <img :key="onboardingStep" :src="currentCard.image.src" :alt="currentCard.image.alt" class="onboarding-photo" loading="eager" />
          </Transition>
          <div class="onboarding-media-shade" aria-hidden="true"></div>
          <div class="onboarding-progress">
            <span>Getting started</span>
            <span class="mono">{{ String(onboardingStep + 1).padStart(2, '0') }} <i>/ 03</i></span>
          </div>
          <div class="progress-segments"><span v-for="(_, i) in onboardingCards" :key="i" :class="{ complete: i <= onboardingStep }"></span></div>
          <div class="onboarding-icon" aria-hidden="true"><Icon :name="currentCard.icon" size="22" /></div>
          <span class="photo-credit">Photo · {{ currentCard.image.credit }}</span>
        </div>
        <div class="onboarding-body-wrap">
          <Transition :name="`slide-${slideDir}`" mode="out-in">
            <div :key="onboardingStep" class="onboarding-copy">
              <p class="onboarding-eyebrow">{{ currentCard.eyebrow }}</p>
              <h2>{{ currentCard.title }}</h2>
              <p class="onboarding-body">{{ currentCard.body }}</p>
              <ul class="onboarding-points"><li v-for="point in currentCard.points" :key="point"><span><Icon name="check" size="12" /></span>{{ point }}</li></ul>
            </div>
          </Transition>
          <div class="onboarding-actions">
            <button v-if="onboardingStep" class="onboarding-back" @click="goBack">Back</button>
            <button class="btn btn-primary onboarding-next" @click="continueOnboarding">
              {{ onboardingStep === onboardingCards.length - 1 ? 'Create your account' : 'Continue' }}
              <Icon name="arrowRight" size="17" />
            </button>
          </div>
          <p class="onboarding-skip">Already have an account? <router-link to="/login">Sign in</router-link> · <router-link to="/login?mode=register">Skip to sign-up</router-link></p>
        </div>
      </section>
    </main>
    <footer class="welcome-footer"><span>MyPochi</span><span>Simple tools for everyday decisions.</span></footer>
  </div>
  <div v-else class="auth-screen">
    <div class="ambient ambient-one" aria-hidden="true"></div>
    <div class="ambient ambient-two" aria-hidden="true"></div>

    <main v-if="!isOnboarding" class="auth-layout">
      <section class="brand-panel" aria-label="MyPochi introduction">
        <img :src="AUTH_IMAGE.src" alt="" class="brand-photo" />
        <div class="brand-shade" aria-hidden="true"></div>
        <div class="brand-panel-top">
          <img :src="logo" alt="MyPochi" class="brand-logo" />
          <span class="brand-kicker">Personal finance,<br />made clear</span>
        </div>

        <div class="brand-copy">
          <p class="brand-overline">A clearer money routine</p>
          <h2>Know where your money is going.</h2>
          <p>Bring accounts, spending, budgets, and goals into one quiet, useful view.</p>
        </div>

        <div class="balance-preview" aria-hidden="true">
          <div class="preview-topline"><span>Total balance</span><i></i></div>
          <div class="preview-figure mono">Ksh 570,460</div>
          <div class="preview-delta">↑ 12.4% this month</div>
          <div class="preview-grid"><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
        </div>

        <p class="brand-footer"><span></span> Simple tools for everyday decisions.</p>
      </section>

      <section class="auth-content" aria-labelledby="auth-title">
        <ThemeToggle show-label class="auth-theme-toggle" />
        <div class="mobile-hero" aria-hidden="true">
          <img :src="AUTH_IMAGE.src" alt="" class="mobile-hero-photo" />
          <img :src="logo" alt="" class="mobile-logo" />
          <span class="mobile-hero-tag">Personal finance, made clear</span>
        </div>
        <ErrorAlert
          v-if="auth.sessionNotice"
          class="session-notice"
          :title="auth.sessionNotice.title"
          :message="auth.sessionNotice.message"
          :type="auth.sessionNotice.tone"
          :icon="auth.sessionNotice.icon"
          @dismiss="auth.dismissNotice()"
        />

        <div class="auth-heading">
          <p class="auth-kicker">{{ mode === 'login' ? 'Welcome back' : 'Create your account' }}</p>
          <h1 id="auth-title">{{ mode === 'login' ? 'Sign in to MyPochi' : 'Start with a clearer view' }}</h1>
          <p>{{ mode === 'login' ? 'Pick up where you left off.' : 'Set up your account in just a few details.' }}</p>
        </div>

        <form @submit.prevent="submit" class="auth-form">
          <div v-if="mode === 'register'" class="field">
            <label for="name">Full name</label>
            <input id="name" v-model="form.name" autocomplete="name" autocapitalize="words" enterkeyhint="next" placeholder="Enter your full name" required />
          </div>
          <div class="field">
            <label for="email">Email address</label>
            <input
              id="email"
              name="email"
              v-model.trim="form.email"
              type="email"
              inputmode="email"
              autocomplete="email"
              autocapitalize="off"
              spellcheck="false"
              enterkeyhint="next"
              placeholder="you@example.com"
              :aria-invalid="!!auth.error || undefined"
              required
            />
          </div>
          <div class="field">
            <label for="password">Password</label>
            <div class="password-wrap">
              <input
                id="password"
                name="password"
                ref="passwordInput"
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
                enterkeyhint="go"
                placeholder="At least 8 characters"
                :aria-invalid="!!auth.error || undefined"
                aria-describedby="auth-error"
                required
                :minlength="mode === 'register' ? 8 : undefined"
              />
              <button
                type="button"
                class="password-toggle"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
                :aria-pressed="showPassword"
                @click="togglePassword"
              >
                <Icon :name="showPassword ? 'eyeOff' : 'eye'" size="19" />
              </button>
            </div>
          </div>

          <Transition name="auth-error">
            <div v-if="auth.error" id="auth-error" class="auth-error" role="alert">
              <Icon name="alertCircle" size="17" />
              <span>{{ auth.error }}</span>
            </div>
          </Transition>

          <button type="submit" class="btn btn-primary auth-submit submit-button" :disabled="busy" :aria-busy="busy">
            <span v-if="busy" class="btn-spinner" aria-hidden="true"></span>
            {{ busy ? (mode === 'login' ? 'Signing you in…' : 'Creating your account…') : mode === 'login' ? 'Sign in' : 'Create account' }}
            <span v-if="!busy" class="auth-arrow" aria-hidden="true">→</span>
          </button>
        </form>

        <template v-if="showGoogle && googleClientId">
        <div class="auth-divider"><span>or</span></div>

        <button type="button" class="google-btn submit-button" :disabled="busy || (!!googleClientId && !googleReady)" :aria-busy="busy" @click="signInWithGoogle">
          <span v-if="busy" class="btn-spinner" aria-hidden="true"></span>
          <span class="google-mark" aria-hidden="true">G</span>
          {{ busy ? 'Signing in…' : googleReady ? 'Continue with Google' : 'Loading Google…' }}
        </button>
        </template>

        <p class="switch">
          {{ mode === 'login' ? 'New to MyPochi?' : 'Already have an account?' }}
          <button class="link-btn" type="button" @click="toggleMode">
            {{ mode === 'login' ? 'Create an account' : 'Sign in instead' }}
          </button>
        </p>
      </section>
    </main>
  </div>
</template>

<style>
/* ---------- Welcome / onboarding ---------- */
.welcome-screen { position: relative; overflow: hidden; min-height: 100vh; min-height: 100dvh; padding: 24px clamp(22px, 6vw, 96px) 20px; display: flex; flex-direction: column; background: var(--canvas); color: var(--text); }
.welcome-glow { position: absolute; inset: -20% -10% auto auto; width: 70vw; height: 70vw; max-width: 900px; max-height: 900px; pointer-events: none; background: radial-gradient(closest-side, color-mix(in srgb, var(--violet) 22%, transparent), transparent 70%); filter: blur(10px); }
.welcome-glow::after { content: ''; position: absolute; left: -60%; top: 55%; width: 70%; height: 70%; background: radial-gradient(closest-side, color-mix(in srgb, var(--teal) 16%, transparent), transparent 70%); }
.welcome-header, .welcome-main, .welcome-footer { position: relative; z-index: 1; }
.welcome-header { display: flex; align-items: center; justify-content: space-between; min-height: 52px; }
.welcome-brand img { display: block; width: 140px; height: auto; margin: -16px -10px; filter: var(--logo-filter); }
.welcome-header-actions { display: flex; align-items: center; gap: 14px; }
.welcome-signin { display: inline-flex; align-items: center; height: 40px; padding: 0 16px; border-radius: 12px; background: var(--ink); color: var(--card); text-decoration: none; font-size: 13px; font-weight: 650; transition: transform .15s ease, opacity .2s ease; }
.welcome-signin:hover { opacity: .88; }
.welcome-signin:active { transform: scale(.96); }
.welcome-main { width: min(100%, 1080px); margin: auto; padding: 40px 0 48px; display: grid; grid-template-columns: 1fr 430px; align-items: center; gap: clamp(40px, 7vw, 100px); }
.welcome-intro { max-width: 500px; animation: rise .6s var(--ease) both; }
.welcome-overline { display: inline-flex; align-items: center; gap: 7px; padding: 6px 12px; border: 1px solid var(--line); border-radius: 999px; background: var(--card); color: var(--accent-ink); font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; box-shadow: var(--shadow-sm); }
.welcome-intro h1 { margin-top: 20px; font-size: clamp(2.6rem, 5vw, 4.1rem); line-height: 1.02; letter-spacing: -.055em; }
.grad-text { background: linear-gradient(100deg, var(--violet) 10%, var(--teal) 90%); -webkit-background-clip: text; background-clip: text; color: transparent; }
.welcome-intro > p { max-width: 400px; margin-top: 18px; color: var(--text-soft); font-size: 16px; line-height: 1.65; }
.welcome-proof { display: flex; gap: 28px; margin: 30px 0 0; padding: 0; list-style: none; }
.welcome-proof li { display: flex; flex-direction: column; gap: 2px; }
.welcome-proof strong { font-family: 'Space Grotesk', sans-serif; font-size: 20px; color: var(--ink); letter-spacing: -.02em; }
.welcome-proof span { font-size: 12px; color: var(--text-faint); }

.onboarding-card { overflow: hidden; background: var(--card); border: 1px solid var(--line); border-radius: 24px; box-shadow: var(--shadow-lg); animation: rise .7s .08s var(--ease) both; }
.onboarding-media { position: relative; height: 232px; overflow: hidden; background: var(--hero-bg); }
.onboarding-photo { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.onboarding-media-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(10, 9, 30, .55) 0%, rgba(10, 9, 30, .05) 38%, rgba(10, 9, 30, .15) 62%, rgba(10, 9, 30, .7) 100%); }
.media-enter-active { transition: opacity .6s ease, transform 1.2s var(--ease); }
.media-leave-active { transition: opacity .6s ease; }
.media-enter-from { opacity: 0; transform: scale(1.06); }
.media-leave-to { opacity: 0; }
.onboarding-progress { position: absolute; top: 18px; left: 22px; right: 22px; z-index: 1; display: flex; justify-content: space-between; color: rgba(255, 255, 255, .86); font-size: 10.5px; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; }
.onboarding-progress i { font-style: normal; opacity: .6; }
.progress-segments { position: absolute; top: 40px; left: 22px; right: 22px; z-index: 1; display: flex; gap: 5px; }
.progress-segments span { position: relative; height: 3px; flex: 1; overflow: hidden; border-radius: 4px; background: rgba(255, 255, 255, .28); }
.progress-segments span::after { content: ''; position: absolute; inset: 0; background: #fff; transform: scaleX(0); transform-origin: left; transition: transform .5s var(--ease); }
.progress-segments span.complete::after { transform: scaleX(1); }
.onboarding-icon { position: absolute; left: 22px; bottom: 18px; z-index: 1; display: grid; place-items: center; width: 46px; height: 46px; border: 1px solid rgba(255, 255, 255, .3); border-radius: 14px; color: #fff; background: rgba(255, 255, 255, .16); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); }
.photo-credit { position: absolute; right: 14px; bottom: 12px; z-index: 1; color: rgba(255, 255, 255, .6); font-size: 10px; }
.onboarding-body-wrap { padding: 22px 26px 20px; }
.onboarding-copy { min-height: 196px; }
.onboarding-eyebrow { color: var(--accent-ink); font-size: 11px; font-weight: 750; letter-spacing: .1em; text-transform: uppercase; }
.onboarding-card h2 { margin-top: 8px; font-size: 26px; letter-spacing: -.04em; }
.onboarding-body { margin-top: 9px; color: var(--text-soft); font-size: 13.5px; line-height: 1.6; }
.onboarding-points { list-style: none; padding: 16px 0 0; margin: 0; display: grid; gap: 10px; }
.onboarding-points li { display: flex; gap: 10px; align-items: center; color: var(--text); font-size: 13px; }
.onboarding-points li span { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; color: var(--success-ink); background: var(--mint-soft); }
.slide-next-enter-active, .slide-next-leave-active, .slide-prev-enter-active, .slide-prev-leave-active { transition: opacity .22s ease, transform .3s var(--ease); }
.slide-next-enter-from, .slide-prev-leave-to { opacity: 0; transform: translateX(22px); }
.slide-next-leave-to, .slide-prev-enter-from { opacity: 0; transform: translateX(-22px); }
.onboarding-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 18px; }
.onboarding-next { min-height: 46px; justify-content: center; margin-left: auto; padding-inline: 20px; border-radius: 13px; }
.onboarding-next svg { transition: transform .2s var(--ease); }
.onboarding-next:hover svg { transform: translateX(3px); }
.onboarding-back { padding: 10px 4px; border: 0; background: none; color: var(--text-soft); font-weight: 650; }
.onboarding-back:hover { color: var(--text); }
.onboarding-skip { margin-top: 16px; text-align: center; color: var(--text-faint); font-size: 11.5px; }
.onboarding-skip a { color: var(--text-soft); font-weight: 650; }
.welcome-footer { display: flex; justify-content: space-between; color: var(--text-faint); font-size: 11px; }
.welcome-footer span:first-child { color: var(--text-soft); font-weight: 700; }
@keyframes rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
@media (max-width: 860px) {
  .welcome-screen { padding: 14px 18px calc(18px + env(safe-area-inset-bottom)); }
  .welcome-brand img { width: 120px; }
  .welcome-header-actions { gap: 10px; }
  .welcome-main { display: flex; flex-direction: column; align-items: stretch; gap: 26px; padding: 26px 0 26px; }
  .welcome-intro h1 { font-size: clamp(2.2rem, 10.5vw, 3rem); }
  .welcome-intro > p { margin-top: 12px; font-size: 14.5px; }
  .welcome-proof { gap: 22px; margin-top: 20px; }
  .welcome-proof strong { font-size: 17px; }
  .onboarding-media { height: 190px; }
  .onboarding-body-wrap { padding: 20px 20px 18px; }
  .onboarding-copy { min-height: 186px; }
  .onboarding-card h2 { font-size: 23px; }
  .welcome-footer { gap: 15px; font-size: 10px; }
  .desktop-break { display: none; }
}

/* ---------- Sign in / sign up ---------- */
.auth-screen { min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; position: relative; overflow: hidden; padding: 28px; background: var(--canvas); }
.ambient { position: absolute; border-radius: 50%; pointer-events: none; filter: blur(40px); }
.ambient-one { width: 520px; height: 520px; top: -260px; left: -140px; background: color-mix(in srgb, var(--violet) 22%, transparent); }
.ambient-two { width: 420px; height: 420px; right: -180px; bottom: -200px; background: color-mix(in srgb, var(--teal) 16%, transparent); }
.auth-layout { position: relative; z-index: 1; width: min(1040px, 100%); min-height: 600px; display: grid; grid-template-columns: 0.95fr 1.05fr; overflow: hidden; border: 1px solid var(--line); border-radius: 28px; background: var(--card); box-shadow: var(--shadow-lg); animation: rise .6s var(--ease) both; }
.brand-panel { position: relative; display: flex; flex-direction: column; margin: 10px; padding: 30px; overflow: hidden; border-radius: 20px; color: #fff; background: var(--hero-bg); isolation: isolate; }
.brand-photo { position: absolute; inset: 0; z-index: -2; width: 100%; height: 100%; object-fit: cover; animation: slow-zoom 18s ease-out both; }
.brand-shade { position: absolute; inset: 0; z-index: -1; background: linear-gradient(170deg, rgba(23, 18, 70, .86) 0%, rgba(23, 18, 70, .55) 45%, rgba(8, 40, 44, .85) 100%); }
@keyframes slow-zoom { from { transform: scale(1.12); } to { transform: scale(1); } }
.brand-panel-top { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.brand-logo { width: 140px; height: auto; margin: -16px -10px; filter: brightness(0) invert(1); }
.brand-kicker { max-width: 116px; font-size: 10px; line-height: 1.35; text-align: right; color: rgba(232, 235, 255, .7); }
.brand-copy { max-width: 330px; margin-top: 64px; }
.brand-overline, .auth-kicker { margin: 0; font-size: 10.5px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
.brand-overline { color: #c6c0ff; }
.brand-copy h2 { margin: 12px 0 0; color: #fff; font-size: clamp(2rem, 3.1vw, 2.6rem); line-height: 1.04; letter-spacing: -.05em; }
.brand-copy > p:last-child { margin: 14px 0 0; color: rgba(234, 236, 255, .8); font-size: 13.5px; line-height: 1.6; }
.balance-preview { width: 100%; max-width: 290px; margin-top: 30px; padding: 16px 18px; border: 1px solid rgba(255, 255, 255, .18); border-radius: 18px; background: rgba(255, 255, 255, .1); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); box-shadow: 0 20px 40px -20px rgba(0, 0, 0, .5); animation: float 6s ease-in-out infinite; }
@keyframes float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
.preview-topline { display: flex; align-items: center; justify-content: space-between; color: rgba(238, 240, 255, .75); font-size: 11px; }
.preview-topline i { display: block; width: 8px; height: 8px; border-radius: 50%; background: #3fe0c8; box-shadow: 0 0 0 4px rgba(63, 224, 200, .2); }
.preview-figure { margin-top: 6px; font-size: 24px; font-weight: 600; letter-spacing: -.03em; }
.preview-delta { display: inline-block; margin-top: 6px; padding: 3px 9px; border-radius: 999px; background: rgba(61, 220, 145, .2); color: #8af5c0; font-size: 11px; font-weight: 600; }
.preview-grid { display: grid; grid-template-columns: repeat(7, 1fr); align-items: end; gap: 5px; height: 38px; margin-top: 14px; }
.preview-grid span { display: block; border-radius: 5px 5px 2px 2px; background: rgba(255, 255, 255, .28); }
.preview-grid span:last-child { background: linear-gradient(180deg, #a49bff, #6d5efc); }
.preview-grid span:nth-child(1) { height: 35%; }.preview-grid span:nth-child(2) { height: 54%; }.preview-grid span:nth-child(3) { height: 43%; }.preview-grid span:nth-child(4) { height: 73%; }.preview-grid span:nth-child(5) { height: 60%; }.preview-grid span:nth-child(6) { height: 80%; }.preview-grid span:nth-child(7) { height: 100%; }
.brand-footer { display: inline-flex; align-items: center; gap: 8px; margin-top: auto; padding-top: 24px; color: rgba(232, 235, 255, .7); font-size: 11px; }
.brand-footer span { width: 7px; height: 7px; border-radius: 50%; background: var(--mint); }
.auth-content { align-self: center; width: min(100%, 480px); padding: 34px 54px 40px; margin: 0 auto; }
.auth-content .theme-toggle.auth-theme-toggle { display: flex; margin: 0 0 22px auto; }
.mobile-hero { display: none; }
.session-notice { margin-bottom: 22px; }
.auth-heading h1 { margin: 9px 0 0; font-size: clamp(1.9rem, 3vw, 2.3rem); line-height: 1.1; letter-spacing: -.045em; }
.auth-kicker { color: var(--accent-ink); }
.auth-heading > p:last-child { margin: 10px 0 0; color: var(--text-soft); font-size: 13.5px; line-height: 1.5; }
.auth-form { display: flex; flex-direction: column; gap: 16px; margin-top: 28px; }
.auth-form .field { margin: 0; gap: 7px; }
.auth-form .field label { color: var(--text-soft); font-size: 12px; font-weight: 650; }
.auth-form .field input { width: 100%; min-height: 48px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface-2); color: var(--text); font-size: 14px; transition: border-color .18s ease, box-shadow .18s ease, background .18s ease; }
.auth-form .field input:hover { border-color: var(--line-strong); }
.auth-form .field input:focus { outline: none; border-color: var(--violet); background: var(--card); box-shadow: var(--ring); }
.password-wrap { position: relative; }
.password-wrap input { padding-right: 52px; }
.password-toggle { position: absolute; top: 50%; right: 4px; display: grid; place-items: center; width: 42px; height: 42px; border: 0; border-radius: 10px; background: transparent; color: var(--text-faint); transform: translateY(-50%); transition: color .15s ease, background .15s ease; }
.password-toggle:hover, .password-toggle:active { color: var(--accent-ink); background: var(--accent-soft); }
.auth-form .field input[aria-invalid='true'] { border-color: var(--danger-line); }
.auth-form .field input[aria-invalid='true']:focus { box-shadow: 0 0 0 3px var(--rose-soft); }
.auth-error { display: flex; align-items: flex-start; gap: 9px; padding: 11px 13px; border: 1px solid var(--danger-line); border-radius: 12px; background: var(--rose-soft); color: var(--danger-ink); font-size: 13px; font-weight: 600; line-height: 1.45; }
.auth-error svg { flex-shrink: 0; margin-top: 1px; color: var(--rose); }
.auth-error-enter-active { animation: auth-shake .38s ease; }
.auth-error-leave-active { transition: opacity .15s ease; }
.auth-error-leave-to { opacity: 0; }
@keyframes auth-shake { 0% { opacity: 0; transform: translateX(0); } 20% { opacity: 1; transform: translateX(-6px); } 40% { transform: translateX(5px); } 60% { transform: translateX(-3px); } 80% { transform: translateX(2px); } 100% { transform: translateX(0); } }
.auth-submit { display: inline-flex; align-items: center; justify-content: center; gap: 10px; width: 100%; min-height: 50px; margin-top: 4px; border-radius: 13px; font-size: 14.5px; }
.auth-arrow { font-size: 17px; line-height: 0; transition: transform .18s ease; }
.auth-submit:not(:disabled):hover .auth-arrow { transform: translateX(3px); }
.auth-divider { display: flex; align-items: center; gap: 12px; margin: 22px 0 16px; color: var(--text-faint); font-size: 10.5px; font-weight: 600; text-transform: uppercase; letter-spacing: .08em; }
.auth-divider::before, .auth-divider::after { content: ''; flex: 1; height: 1px; background: var(--line); }
.google-btn { display: inline-flex; align-items: center; justify-content: center; gap: 10px; width: 100%; min-height: 48px; border: 1px solid var(--line); border-radius: 13px; background: var(--card); color: var(--text); font-size: 13.5px; font-weight: 700; transition: border-color .18s ease, box-shadow .18s ease, transform .18s ease, background .18s ease; }
.google-btn:not(:disabled):hover { border-color: var(--line-strong); background: var(--surface-2); transform: translateY(-1px); }
.google-btn:disabled { cursor: not-allowed; opacity: .58; }
.google-mark { color: #4285f4; font-family: Georgia, serif; font-size: 18px; font-weight: 700; }
.switch { margin: 20px 0 0; color: var(--text-soft); font-size: 12.5px; text-align: center; }
.auth-content .link-btn { padding: 0; border: 0; background: transparent; color: var(--accent-ink); font: inherit; font-weight: 700; }
/* Phones: a full-screen sign-in with a photo header; fields sized for thumbs,
   16px text so the browser never zooms on focus. */
@media (max-width: 780px) {
  .auth-screen { display: block; padding: 0; background: var(--card); }
  .ambient { display: none; }
  .auth-layout { display: block; width: 100%; min-height: 100vh; min-height: 100dvh; margin: 0; border: 0; border-radius: 0; box-shadow: none; animation: none; }
  .brand-panel { display: none; }
  .auth-content { position: relative; width: 100%; max-width: 520px; padding: 0 22px calc(28px + env(safe-area-inset-bottom)); }
  .auth-content .theme-toggle.auth-theme-toggle { position: absolute; z-index: 2; top: calc(14px + env(safe-area-inset-top)); right: 16px; margin: 0; border-color: rgba(255, 255, 255, .25); background: rgba(255, 255, 255, .14); color: #fff; -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); }
  .mobile-hero { position: relative; isolation: isolate; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; gap: 8px; min-height: 210px; margin: 0 -22px 28px; padding: calc(28px + env(safe-area-inset-top)) 24px 24px; border-radius: 0 0 30px 30px; color: #fff; background: var(--hero-bg); }
  .mobile-hero::before { content: ''; position: absolute; inset: 0; z-index: -1; background: linear-gradient(180deg, rgba(23, 18, 70, .55) 0%, rgba(23, 18, 70, .88) 100%); }
  .mobile-hero-photo { position: absolute; inset: 0; z-index: -2; width: 100%; height: 100%; object-fit: cover; }
  .mobile-logo { display: block; width: 132px; height: auto; margin: -16px -10px -12px; filter: brightness(0) invert(1); }
  .mobile-hero-tag { color: rgba(232, 235, 255, .8); font-size: 12.5px; }
  .auth-heading h1 { font-size: 1.8rem; }
  .auth-heading > p:last-child { font-size: 14px; }
  .auth-form { gap: 16px; margin-top: 24px; }
  .auth-form .field label { font-size: 13px; }
  .auth-form .field input { min-height: 52px; padding: 13px 15px; border-radius: 14px; font-size: 16px; }
  .auth-error { font-size: 14px; padding: 12px 14px; }
  .auth-submit, .google-btn { min-height: 54px; border-radius: 15px; font-size: 16px; }
  .auth-submit:active:not(:disabled), .google-btn:active:not(:disabled) { transform: scale(.98); }
  .switch { margin-top: 22px; font-size: 14px; }
  .auth-content .link-btn { min-height: 44px; padding: 0 4px; }
}
@media (max-width: 360px) {
  .auth-content { padding-left: 18px; padding-right: 18px; }
  .mobile-hero { margin-left: -18px; margin-right: -18px; min-height: 180px; }
  .auth-heading h1 { font-size: 1.55rem; }
}
</style>
