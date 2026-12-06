<template>
  <div>
    <div class="page-header">
      <h1>全校社團簡介與近期活動</h1>
      <p>本頁面讀取靜態建置資料，提供全校同學快速瀏覽各社團簡介與近期活動。</p>
    </div>

    <div class="tabs">
      <button class="tab-btn" :class="{ active: tab === 'events' }" @click="tab = 'events'">
        <AppIcon name="calendar" :size="16" />
        <span>近期活動 ({{ events.length }})</span>
      </button>
      <button class="tab-btn" :class="{ active: tab === 'clubs' }" @click="tab = 'clubs'">
        <AppIcon name="building" :size="16" />
        <span>社團名錄 ({{ clubs.length }})</span>
      </button>
    </div>

    <div v-if="tab === 'events'">
      <div v-if="events.length === 0" class="card">目前尚無公開社團活動。</div>
      <div class="grid-2">
        <article v-for="ev in events" :key="ev.event_id" class="card">
          <img
            v-if="ev.image_url"
            :src="ev.image_url"
            :alt="ev.title"
            style="width: 100%; max-height: 220px; object-fit: cover; border-radius: 8px; margin-bottom: 12px;"
          />
          <div style="display: flex; gap: 8px; margin-bottom: 6px;">
            <span class="badge badge-green">{{ ev.club_name }}</span>
            <span class="badge">{{ ev.event_date }}</span>
          </div>
          <h3 style="margin: 0 0 6px;">{{ ev.title }}</h3>
          <div v-if="ev.location" style="font-size: 0.88rem; color: var(--muted); margin-bottom: 8px;">地點：{{ ev.location }}</div>
          <p style="margin: 0; white-space: pre-line; font-size: 0.92rem;">{{ ev.desc }}</p>
        </article>
      </div>
    </div>

    <div v-if="tab === 'clubs'">
      <div v-if="clubs.length === 0" class="card">目前尚無社團資料。</div>
      <div class="grid-3">
        <article v-for="club in clubs" :key="club.club_id" class="card">
          <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 10px;">
            <img
              v-if="club.logo_url"
              :src="club.logo_url"
              :alt="club.club_name"
              style="width: 52px; height: 52px; border-radius: 50%; object-fit: cover; border: 1px solid var(--border);"
            />
            <div>
              <h3 style="margin: 0; font-size: 1.05rem;">{{ club.club_name }}</h3>
              <span class="badge badge-blue">{{ club.category || '未分類' }}</span>
            </div>
          </div>
          <p style="font-size: 0.9rem; color: var(--muted); white-space: pre-line;">{{ club.intro || '社團尚未填寫簡介。' }}</p>
        </article>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const { fetchSiteData } = useStaticData()
const tab = ref<'events' | 'clubs'>('events')
const clubs = ref<any[]>([])
const events = ref<any[]>([])

onMounted(async () => {
  const site = await fetchSiteData()
  clubs.value = site.clubs || []
  events.value = site.events || []
})
</script>
