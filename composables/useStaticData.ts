export function useStaticData() {
  const config = useRuntimeConfig()
  const base = (config.app.baseURL || '/').replace(/\/$/, '')

  async function fetchSiteData() {
    const res = await fetch(`${base}/data/site-data.json?t=${Date.now()}`)
    if (!res.ok) return { bulletinFolderId: '', whitelist: [], clubs: [], events: [] }
    return await res.json()
  }

  async function fetchAnnouncements() {
    const res = await fetch(`${base}/data/announcements.json?t=${Date.now()}`)
    if (!res.ok) return { items: [] }
    return await res.json()
  }

  return { fetchSiteData, fetchAnnouncements }
}
