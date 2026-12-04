export interface AuthUser {
  email: string
  name: string
  picture?: string
  isAdmin: boolean
  adminRole?: string | null
  club?: { club_id: string; club_name: string } | null
}

export function useAuth() {
  const config = useRuntimeConfig()
  const { callGas } = useGasApi()

  const user = useState<AuthUser | null>('auth_user', () => null)
  const loading = useState<boolean>('auth_loading', () => false)
  const authError = useState<string>('auth_error', () => '')

  const isLoggedIn = computed(() => !!user.value)
  const isClub = computed(() => !!(user.value?.club || user.value?.isAdmin))
  const isAdmin = computed(() => !!user.value?.isAdmin)

  async function verifySession(idToken?: string) {
    const token = idToken || (import.meta.client ? sessionStorage.getItem('niu_sa_id_token') : '')
    if (!token) return
    loading.value = true
    authError.value = ''
    try {
      const res = await callGas<{ ok: boolean; user: AuthUser }>('whoami', {}, token)
      user.value = res.user
      if (import.meta.client) {
        sessionStorage.setItem('niu_sa_id_token', token)
      }
    } catch (err: any) {
      authError.value = err.message || '登入驗證失敗'
      user.value = null
      if (import.meta.client) {
        sessionStorage.removeItem('niu_sa_id_token')
      }
    } finally {
      loading.value = false
    }
  }

  function renderGoogleButton(containerEl: HTMLElement | null) {
    if (!import.meta.client || !containerEl) return
    const tryRender = () => {
      const g = (window as any).google
      if (!g?.accounts?.id) {
        setTimeout(tryRender, 250)
        return
      }
      g.accounts.id.initialize({
        client_id: config.public.oauthClientId,
        callback: async (response: { credential: string }) => {
          if (response?.credential) {
            await verifySession(response.credential)
          }
        }
      })
      containerEl.innerHTML = ''
      g.accounts.id.renderButton(containerEl, {
        theme: 'outline',
        size: 'medium',
        text: 'signin_with',
        shape: 'rectangular',
        locale: 'zh-TW'
      })
    }
    tryRender()
  }

  function logout() {
    user.value = null
    authError.value = ''
    if (import.meta.client) {
      sessionStorage.removeItem('niu_sa_id_token')
    }
  }

  return {
    user,
    loading,
    authError,
    isLoggedIn,
    isClub,
    isAdmin,
    verifySession,
    renderGoogleButton,
    logout
  }
}
