<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { safeRedirect } from '../router'
import logo from '../assets/Logo.png'
import { isAndroidApp } from '../native/mpesaSms'
import ErrorAlert from '../components/ErrorAlert.vue'
import Icon from '../components/Icon.vue'
import ThemeToggle from '../components/ThemeToggle.vue'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()

const isRegister = computed(() => route.meta.authMode === 'register' || route.name === 'register')
const switchTarget = computed(() => ({
  name: isRegister.value ? 'login' : 'register',
  query: route.query.redirect ? { redirect: route.query.redirect } : {},
}))

// After a session expires the email is filled in, so only the password is needed.
const form = reactive({ email: auth.sessionNotice?.email || '', password: '', name: '' })
const showPassword = ref(false)
const passwordInput = ref(null)

// Typing again clears the last error instead of leaving it on screen.
watch(() => [form.email, form.password, form.name], () => {
  if (auth.error) auth.error = null
})

// Clear any stale error or session notice when navigating between sign-in and sign-up.
function clearFeedback() {
  auth.$patch({ error: null, sessionNotice: null })
}

const googleReady = ref(false)
// Google blocks its sign-in inside app WebViews, so the Android app uses
// email and password (a native Google sign-in can be added later).
const googleClientId = isAndroidApp() ? '' : import.meta.env.VITE_GOOGLE_CLIENT_ID
const showGoogle = !isAndroidApp()

function handleGoogleCredential(response) {
  auth.googleLogin(response.credential)
    .then(() => router.replace(safeRedirect(route.query.redirect)))
    .catch(() => {})
}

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

// The app shell switches as soon as Pinia receives the token. Keep the auth
// route in step with that state too, including when sign-in is completed by
// Google or the router guard runs before this component's submit resolves.
watch(() => auth.isAuthenticated, async (signedIn) => {
  if (!signedIn || !['login', 'register'].includes(String(route.name))) return
  await router.replace(safeRedirect(route.query.redirect))
}, { flush: 'post' })

function togglePassword() {
  showPassword.value = !showPassword.value
  passwordInput.value?.focus()
}

async function submit() {
  try {
    if (isRegister.value) await auth.register(form.email, form.password, form.name)
    else await auth.login(form.email, form.password)
    await router.replace(safeRedirect(route.query.redirect))
  } catch {
    // The auth store exposes its error state to the form.
  }
}
</script>

<template>
  <div class="auth-screen">
    <header class="auth-header">
      <router-link to="/login" class="auth-brand" @click="clearFeedback">
        <img :src="logo" alt="MyPochi" />
      </router-link>
      <ThemeToggle show-label />
    </header>

    <main class="auth-main">
      <aside class="auth-story" aria-hidden="true">
        <span class="story-orbit orbit-one"></span><span class="story-orbit orbit-two"></span>
        <span class="story-mark">₭</span>
        <span class="story-kicker">YOUR MONEY, IN VIEW</span>
        <h2>Make room for<br />what matters.</h2>
        <p>One calm place to understand your spending, plan ahead and feel good about progress.</p>
        <div class="story-proof"><span class="proof-dot"></span> A clearer picture starts here</div>
      </aside>
      <div class="auth-card" aria-labelledby="auth-title">
        <ErrorAlert
          v-if="auth.sessionNotice && !isRegister"
          class="session-notice"
          :title="auth.sessionNotice.title"
          :message="auth.sessionNotice.message"
          :type="auth.sessionNotice.tone"
          :icon="auth.sessionNotice.icon"
          @dismiss="auth.dismissNotice()"
        />

        <div class="auth-heading">
          <h1 id="auth-title">{{ isRegister ? 'Create an account' : 'Sign in' }}</h1>
          <p>{{ isRegister ? 'Set up your MyPochi account to track your money.' : 'Enter your email and password to continue.' }}</p>
        </div>

        <form class="auth-form" @submit.prevent="submit">
          <div v-if="isRegister" class="field">
            <label for="name">Full name</label>
            <input
              id="name"
              v-model.trim="form.name"
              autocomplete="name"
              autocapitalize="words"
              enterkeyhint="next"
              placeholder="Amani Otieno"
              required
            />
          </div>

          <div class="field">
            <label for="email">Email address</label>
            <input
              id="email"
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
                ref="passwordInput"
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                :autocomplete="isRegister ? 'new-password' : 'current-password'"
                enterkeyhint="go"
                :placeholder="isRegister ? 'Create a password' : 'Enter your password'"
                :aria-invalid="!!auth.error || undefined"
                :aria-describedby="auth.error ? 'auth-error' : (isRegister ? 'password-hint' : undefined)"
                required
                :minlength="isRegister ? 8 : undefined"
              />
              <button
                type="button"
                class="password-toggle"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
                :aria-pressed="showPassword"
                @click="togglePassword"
              >
                <Icon :name="showPassword ? 'eyeOff' : 'eye'" size="18" />
              </button>
            </div>
            <span v-if="isRegister" id="password-hint" class="field-hint">At least 8 characters.</span>
          </div>

          <Transition name="auth-error">
            <div v-if="auth.error" id="auth-error" class="auth-error" role="alert">
              <Icon name="alertCircle" size="16" />
              <span>{{ auth.error }}</span>
            </div>
          </Transition>

          <button type="submit" class="btn btn-primary auth-submit submit-button" :disabled="auth.loading" :aria-busy="auth.loading">
            <span v-if="auth.loading" class="btn-spinner" aria-hidden="true"></span>
            {{ auth.loading ? (isRegister ? 'Creating account…' : 'Signing in…') : (isRegister ? 'Create account' : 'Sign in') }}
          </button>
        </form>

        <template v-if="showGoogle && googleClientId">
          <div class="auth-divider"><span>or</span></div>

          <button
            type="button"
            class="google-btn submit-button"
            :disabled="auth.loading || !googleReady"
            :aria-busy="auth.loading"
            @click="signInWithGoogle"
          >
            <span v-if="auth.loading" class="btn-spinner" aria-hidden="true"></span>
            <span v-else class="google-mark" aria-hidden="true">G</span>
            {{ auth.loading ? 'Signing in…' : googleReady ? 'Continue with Google' : 'Loading Google…' }}
          </button>
        </template>

        <p class="switch">
          {{ isRegister ? 'Already have an account?' : "Don't have an account?" }}
          <router-link :to="switchTarget" class="link-btn" @click="clearFeedback">
            {{ isRegister ? 'Sign in' : 'Create account' }}
          </router-link>
        </p>
      </div>
    </main>

    <footer class="auth-footer">
      <span>MyPochi</span>
    </footer>
  </div>
</template>

<style scoped>
.auth-screen {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  padding: 0 clamp(16px, 4vw, 32px);
  background: radial-gradient(ellipse at 12% 8%, color-mix(in srgb, var(--violet) 9%, transparent), transparent 40%), var(--canvas);
  color: var(--text);
}

.auth-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 60px;
  padding-top: env(safe-area-inset-top);
}

.auth-brand {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
  border-radius: 8px;
}

.auth-brand img {
  display: block;
  width: 126px;
  height: auto;
  margin: -12px -6px;
  filter: var(--logo-filter);
}

.auth-main {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(32px, 8vw, 120px);
  padding: clamp(12px, 3vh, 32px) 0;
}

.auth-story {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  justify-content: center;
  width: min(42vw, 480px);
  min-height: 440px;
  padding: 52px;
  overflow: hidden;
  border: 1px solid var(--hero-line);
  border-radius: 32px;
  background: var(--hero-bg);
  color: white;
  box-shadow: var(--shadow-lg);
}
.auth-story h2 { margin-top: 28px; color: white; font-size: clamp(36px, 4.4vw, 58px); line-height: 1.02; letter-spacing: -.055em; }
.auth-story p { max-width: 320px; margin-top: 16px; color: var(--hero-soft); font-size: 15px; line-height: 1.65; }
.story-kicker { color: #c9c2ff; font-size: 11px; font-weight: 700; letter-spacing: .16em; }
.story-mark { display: grid; place-items: center; width: 52px; height: 52px; border: 1px solid rgba(255,255,255,.25); border-radius: 17px; background: rgba(255,255,255,.1); color: #fff; font-family: 'Space Grotesk', sans-serif; font-size: 28px; }
.story-proof { display: flex; align-items: center; gap: 9px; margin-top: 36px; color: rgba(255,255,255,.78); font-size: 12px; }
.proof-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--mint); box-shadow: 0 0 0 5px rgba(34,196,122,.16); }
.story-orbit { position: absolute; z-index: -1; width: 270px; height: 270px; border: 1px solid rgba(255,255,255,.1); border-radius: 50%; }
.orbit-one { right: -115px; top: 35px; }
.orbit-two { right: -65px; top: 85px; }

.auth-card {
  width: 100%;
  max-width: 420px;
  padding: 38px 34px 32px;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 26px;
  box-shadow: 0 22px 70px -42px rgba(15,17,36,.3), 0 2px 8px rgba(15,17,36,.03);
}

.session-notice {
  margin-bottom: 18px;
}

.auth-heading h1 {
  font-size: 1.8rem;
  line-height: 1.2;
  letter-spacing: -0.025em;
  color: var(--ink);
}

.auth-heading > p {
  margin-top: 6px;
  color: var(--text-soft);
  font-size: 13.5px;
  line-height: 1.5;
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 22px;
}

.auth-form .field {
  margin: 0;
  gap: 6px;
}

.auth-form .field label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text);
}

.auth-form .field input {
  width: 100%;
  min-height: 50px;
  padding: 10px 13px;
  border: 1px solid var(--line);
  border-radius: 13px;
  background: var(--surface-2);
  color: var(--text);
  font-size: 14px;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
}

.auth-form .field input:hover {
  border-color: var(--line-strong);
}

.auth-form .field input:focus {
  outline: none;
  border-color: var(--violet);
  background: var(--card);
  box-shadow: var(--ring);
}

.auth-form .field input[aria-invalid='true'] {
  border-color: var(--danger-line);
}

.auth-form .field input[aria-invalid='true']:focus {
  box-shadow: 0 0 0 3px var(--rose-soft);
}

.field-hint {
  font-size: 12px;
  color: var(--text-faint);
}

.password-wrap {
  position: relative;
}

.password-wrap input {
  padding-right: 46px;
}

.password-toggle {
  position: absolute;
  top: 50%;
  right: 4px;
  transform: translateY(-50%);
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text-faint);
  transition: color 0.15s ease, background 0.15s ease;
}

.password-toggle:hover,
.password-toggle:active {
  color: var(--accent-ink);
  background: var(--accent-soft);
}

.auth-error {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--danger-line);
  border-radius: 10px;
  background: var(--rose-soft);
  color: var(--danger-ink);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
}

.auth-error svg {
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--rose);
}

.auth-error-enter-active,
.auth-error-leave-active {
  transition: opacity 0.15s ease;
}

.auth-error-enter-from,
.auth-error-leave-to {
  opacity: 0;
}

.auth-submit {
  width: 100%;
  min-height: 52px;
  margin-top: 4px;
  justify-content: center;
  border-radius: 13px;
  font-size: 14px;
}

.auth-divider {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 18px 0 14px;
  color: var(--text-faint);
  font-size: 12px;
}

.auth-divider::before,
.auth-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--line);
}

.google-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  width: 100%;
  min-height: 44px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--text);
  font-size: 13.5px;
  font-weight: 600;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.google-btn:not(:disabled):hover {
  border-color: var(--line-strong);
  background: var(--surface-2);
}

.google-btn:disabled {
  cursor: not-allowed;
  opacity: 0.58;
}

.google-mark {
  color: var(--accent-ink);
  font-family: Georgia, serif;
  font-size: 16px;
  font-weight: 700;
}

.switch {
  margin: 20px 0 0;
  padding-top: 18px;
  border-top: 1px solid var(--line);
  color: var(--text-soft);
  font-size: 13px;
  text-align: center;
}

.switch .link-btn {
  margin-left: 4px;
  color: var(--accent-ink);
  font-size: inherit;
  font-weight: 600;
  text-decoration: none;
}

.switch .link-btn:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.auth-footer {
  padding: 12px 0 calc(14px + env(safe-area-inset-bottom));
  text-align: center;
  color: var(--text-faint);
  font-size: 12px;
}

/* Phones & short screens */
@media (max-width: 520px) {
  .auth-screen {
    padding: 0 18px;
    background: radial-gradient(ellipse at 100% 0%, color-mix(in srgb, var(--violet) 8%, transparent), transparent 38%), var(--card);
  }

  .auth-header {
    min-height: 54px;
  }

  .auth-brand img {
    width: 114px;
  }

  .auth-main {
    align-items: flex-start;
    padding: clamp(14px, 5vh, 40px) 0 16px;
  }

  .auth-story { display: none; }

  .auth-card {
    padding: 12px 0 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }

  .auth-heading h1 {
    font-size: 1.85rem;
  }

  .auth-form {
    gap: 14px;
    margin-top: 20px;
  }

  .auth-form .field input {
    min-height: 48px;
    font-size: 16px;
  }

  .password-toggle {
    width: 42px;
    height: 42px;
  }

  .auth-submit,
  .google-btn {
    min-height: 48px;
    font-size: 15px;
  }

  .switch {
    padding-top: 16px;
    font-size: 13.5px;
  }

  .switch .link-btn {
    display: inline-block;
    padding: 6px 2px;
  }
}

@media (min-width: 901px) {
  .auth-card { flex: 0 0 420px; }
}
@media (max-width: 900px) {
  .auth-story { display: none; }
  .auth-main { gap: 0; }
}

/* Short landscape viewports */
@media (max-height: 620px) and (min-width: 521px) {
  .auth-header {
    min-height: 48px;
  }

  .auth-main {
    padding: 8px 0;
  }

  .auth-card {
    padding: 20px 26px 18px;
  }

  .auth-form {
    gap: 10px;
    margin-top: 14px;
  }

  .switch {
    margin-top: 14px;
    padding-top: 12px;
  }

  .auth-footer {
    padding: 6px 0 8px;
  }
}
</style>
