export function useGasApi() {
  const config = useRuntimeConfig()
  const apiUrl = config.public.gasApiUrl

  async function callGas<T = any>(action: string, payload: Record<string, any> = {}, idToken?: string): Promise<T> {
    const token = idToken ?? (import.meta.client ? sessionStorage.getItem('niu_sa_id_token') || '' : '')
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({ action, payload, idToken: token })
    })
    if (!res.ok) {
      throw new Error(`後端伺服器連線失敗 (HTTP ${res.status})`)
    }
    const data = await res.json()
    if (!data.ok) {
      throw new Error(data.error || '操作失敗')
    }
    return data as T
  }

  return { callGas, apiUrl }
}
