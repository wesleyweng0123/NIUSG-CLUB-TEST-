<template>
  <div>
    <section class="editorial-hero">
      <div class="eyebrow">NIU STUDENT ASSOCIATION · CLUB AFFAIRS</div>
      <h1>國立宜蘭大學學生會社務部</h1>
      <p class="editorial-hero-sub">
        彙整全校社團公告、法規文件、補助經費申請、器材借用與創社行政諮詢，為社團幹部與同學提供清楚穩定的服務入口。
      </p>
      <div class="editorial-hero-actions">
        <NuxtLink to="/clubs" class="btn">
          <AppIcon name="users" :size="16" />
          <span>瀏覽全校社團與活動</span>
        </NuxtLink>
        <NuxtLink to="/accounts" class="btn btn-outline">
          <AppIcon name="key" :size="16" />
          <span>申請社團系統帳號</span>
        </NuxtLink>
        <NuxtLink to="/consultation" class="btn btn-outline">
          <AppIcon name="calendar" :size="16" />
          <span>預約創社／行政諮詢</span>
        </NuxtLink>
      </div>
    </section>

    <div class="editorial-grid">
      <section class="card">
        <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid var(--border);">
          <h2 style="margin: 0; font-size: 1.24rem; display: flex; align-items: center; gap: 8px;">
            <AppIcon name="megaphone" :size="18" style="color: var(--primary);" />
            <span>最新系統公告</span>
          </h2>
          <NuxtLink to="/announcements" style="font-size: 0.88rem; font-weight: 600; display: inline-flex; align-items: center; gap: 4px;">
            <span>查看全部</span>
            <AppIcon name="arrow-right" :size="14" />
          </NuxtLink>
        </div>

        <div v-if="announcements.length === 0" style="color: var(--muted); padding: 14px 0;">目前尚無公告</div>
        <NuxtLink
          v-for="item in announcements.slice(0, 8)"
          :key="item.id"
          :to="{ path: '/announcements', query: { id: item.id } }"
          class="bulletin-row"
        >
          <span v-if="item.pinned" class="badge badge-accent" style="flex-shrink: 0;">置頂</span>
          <span class="tabular" style="font-size: 0.84rem; color: var(--muted); flex-shrink: 0;">{{ item.date }}</span>
          <span style="font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
            <span style="color: var(--primary); font-weight: 600;">[{{ item.category }}]</span> {{ item.title }}
          </span>
        </NuxtLink>
      </section>

      <div>
        <section class="card">
          <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid var(--border);">
            <h2 style="margin: 0; font-size: 1.2rem; display: flex; align-items: center; gap: 8px;">
              <AppIcon name="calendar" :size="18" style="color: var(--primary);" />
              <span>近期社團活動</span>
            </h2>
            <NuxtLink to="/clubs" style="font-size: 0.88rem; font-weight: 600; display: inline-flex; align-items: center; gap: 4px;">
              <span>全部社團</span>
              <AppIcon name="arrow-right" :size="14" />
            </NuxtLink>
          </div>
          <div v-if="events.length === 0" style="color: var(--muted); padding: 10px 0;">目前尚無近期社團活動</div>
          <div v-for="ev in events.slice(0, 5)" :key="ev.event_id" style="padding: 10px 0; border-bottom: 1px solid var(--border);">
            <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 4px; flex-wrap: wrap;">
              <span class="badge badge-blue">{{ ev.club_name }}</span>
              <span class="tabular" style="font-size: 0.82rem; color: var(--muted);">{{ ev.event_date }}</span>
            </div>
            <div style="font-weight: 600;">{{ ev.title }}</div>
            <div v-if="ev.location" style="font-size: 0.85rem; color: var(--muted);">{{ ev.location }}</div>
          </div>
        </section>

        <section class="card">
          <h2 style="margin: 0 0 12px; font-size: 1.12rem;">常用社務服務</h2>
          <div style="display: grid; gap: 8px;">
            <NuxtLink to="/bulletin" class="quick-service-item">
              <div style="display: flex; align-items: center; gap: 10px;">
                <AppIcon name="folder" :size="17" style="color: var(--primary);" />
                <div>
                  <div style="font-weight: 600; font-size: 0.92rem;">公開文件公布欄</div>
                  <div style="font-size: 0.8rem; color: var(--muted);">社團法規、表格與補助範本</div>
                </div>
              </div>
              <AppIcon name="arrow-right" :size="15" style="color: var(--muted);" />
            </NuxtLink>
            <NuxtLink to="/accounts" class="quick-service-item">
              <div style="display: flex; align-items: center; gap: 10px;">
                <AppIcon name="key" :size="17" style="color: var(--primary);" />
                <div>
                  <div style="font-weight: 600; font-size: 0.92rem;">帳號申請與登記名單</div>
                  <div style="font-size: 0.8rem; color: var(--muted);">新學期幹部權限綁定申請</div>
                </div>
              </div>
              <AppIcon name="arrow-right" :size="15" style="color: var(--muted);" />
            </NuxtLink>
            <NuxtLink to="/consultation" class="quick-service-item">
              <div style="display: flex; align-items: center; gap: 10px;">
                <AppIcon name="clock" :size="17" style="color: var(--primary);" />
                <div>
                  <div style="font-weight: 600; font-size: 0.92rem;">諮詢預約與行事曆</div>
                  <div style="font-size: 0.8rem; color: var(--muted);">創社輔導與社團行政諮詢</div>
                </div>
              </div>
              <AppIcon name="arrow-right" :size="15" style="color: var(--muted);" />
            </NuxtLink>
          </div>
        </section>
      </div>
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
