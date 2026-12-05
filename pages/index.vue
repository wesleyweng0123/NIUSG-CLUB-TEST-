<template>
  <div>
    <section class="card" style="background: linear-gradient(135deg, #1e3a8a, #1d4ed8); color: #fff; border: none;">
      <h1 style="margin: 0 0 8px; font-size: 1.8rem;">國立宜蘭大學學生會社務部系統</h1>
      <p style="margin: 0 0 18px; opacity: 0.92;">
        一站式社團服務入口：系統公告、法規公布欄、社團補助經費申請、器材借用預約、社團活動展示與諮詢預約。
      </p>
      <div style="display: flex; gap: 10px; flex-wrap: wrap;">
        <NuxtLink to="/clubs" class="btn" style="background: #fff; color: #1e3a8a;">瀏覽全校社團與活動</NuxtLink>
        <NuxtLink to="/accounts" class="btn" style="background: rgba(255,255,255,0.18); border-color: rgba(255,255,255,0.4);">申請社團系統帳號</NuxtLink>
        <NuxtLink to="/consultation" class="btn" style="background: rgba(255,255,255,0.18); border-color: rgba(255,255,255,0.4);">創社／行政諮詢預約</NuxtLink>
      </div>
    </section>

    <div class="grid-2">
      <section class="card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
          <h2 style="margin: 0; font-size: 1.2rem;">📢 最新系統公告</h2>
          <NuxtLink to="/announcements">查看全部 →</NuxtLink>
        </div>
        <div v-if="announcements.length === 0" style="color: var(--muted);">目前尚無公告</div>
        <NuxtLink
          v-for="item in announcements.slice(0, 8)"
          :key="item.id"
          :to="{ path: '/announcements', query: { id: item.id } }"
          style="display: flex; align-items: center; gap: 8px; padding: 9px 4px; border-bottom: 1px solid var(--border); color: var(--text); text-decoration: none;"
        >
          <span v-if="item.pinned" class="badge badge-red" style="flex-shrink: 0;">置頂</span>
          <span style="font-family: monospace; font-size: 0.85rem; color: var(--muted); flex-shrink: 0;">{{ item.date }}</span>
          <span style="font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
            【{{ item.category }}】{{ item.title }}
          </span>
        </NuxtLink>
      </section>

      <section class="card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
          <h2 style="margin: 0; font-size: 1.2rem;">🎉 近期社團活動</h2>
          <NuxtLink to="/clubs">查看全部 →</NuxtLink>
        </div>
        <div v-if="events.length === 0" style="color: var(--muted);">目前尚無近期社團活動</div>
        <div v-for="ev in events.slice(0, 5)" :key="ev.event_id" style="padding: 10px 0; border-bottom: 1px solid var(--border);">
          <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 4px;">
            <span class="badge badge-green">{{ ev.club_name }}</span>
            <span style="font-size: 0.82rem; color: var(--muted);">{{ ev.event_date }}</span>
          </div>
          <div style="font-weight: 700;">{{ ev.title }}</div>
          <div style="font-size: 0.86rem; color: var(--muted);">{{ ev.location }}</div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
const { fetchSiteData, fetchAnnouncements } = useStaticData()
const announcements = ref<any[]>([])
const events = ref<any[]>([])

onMounted(async () => {
  const [ann, site] = await Promise.all([fetchAnnouncements(), fetchSiteData()])
  announcements.value = (ann.items || []).sort((a: any, b: any) => {
    if (Number(b.pinned) !== Number(a.pinned)) return Number(b.pinned) - Number(a.pinned)
    const dateCmp = String(b.date || '').localeCompare(String(a.date || ''))
    if (dateCmp !== 0) return dateCmp
    return String(b.createdTime || '').localeCompare(String(a.createdTime || ''))
  })
  events.value = site.events || []
})
</script>
