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
  // 僅限已登記於白名單的社團帳號（社務部管理員不視為一般社團帳號，須由 /admin 管理全校社團與活動）
  const isClub = computed(() => !!user.value?.club)
  const isAdmin = computed(() => !!user.value?.isAdmin)

  function clearSessionToken() {
    user.value = null
    if (import.meta.client) {
      sessionStorage.removeItem('niu_sa_id_token')
      ;(window as any).google?.accounts?.id?.disableAutoSelect?.()
    }
  }

  async function verifySession(idToken?: string) {
    const token = idToken || (import.meta.client ? sessionStorage.getItem('niu_sa_id_token') : '')
    if (!token) return
    loading.value = true
    authError.value = ''
    try {
      const res = await callGas<{ ok: boolean; user: AuthUser }>('whoami', {}, token)
      if (!res.user?.isAdmin && !res.user?.club) {
        clearSessionToken()
        authError.value = `拒絕登入：此 Google 帳號（${res.user?.email || ''}）未登記於社團白名單或社務部管理員名單。若代表社團請先至「帳號申請」登記；一般同學與創社諮詢免登入即可使用。`
        return
      }
      user.value = res.user
      if (import.meta.client) {
        sessionStorage.setItem('niu_sa_id_token', token)
      }
    } catch (err: any) {
      authError.value = err.message || '拒絕登入：登入驗證失敗或帳號無系統權限。'
      clearSessionToken()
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
    authError.value = ''
    clearSessionToken()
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
