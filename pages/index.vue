<template>
  <!-- 已登入：Portal 總覽佈局（置中歡迎卡 + 可收合重要通知 + 6格常用功能卡片 + 近期活動） -->
  <div v-if="isLoggedIn && user && (user.club || user.isAdmin)">
    <section class="card" style="text-align: center; padding: 26px 20px;">
      <h1 style="margin: 0 0 6px; font-size: 1.55rem; color: var(--primary-dark);">
        {{ isAdmin ? '歡迎使用社務部管理員服務入口' : `歡迎使用社務部社團服務入口（${user.club?.club_name}）` }}
      </h1>
      <p style="margin: 0; color: var(--muted); font-size: 0.94rem;">
        請從左側選單選擇一個分類，或點擊下方常用項目快速進入
      </p>
    </section>

    <section class="card" style="border-left: 4px solid var(--primary); background: #f8fafc;">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px;">
        <div style="display: flex; align-items: center; gap: 10px;">
          <strong style="font-size: 1.05rem;">📢 重要通知（最新系統公告）</strong>
          <NuxtLink to="/announcements" style="font-size: 0.88rem;">查看全部 →</NuxtLink>
        </div>
        <button
          type="button"
          class="btn btn-outline btn-sm"
          style="padding: 2px 10px;"
          :title="noticeExpanded ? '收合' : '展開'"
          @click="noticeExpanded = !noticeExpanded"
        >
          {{ noticeExpanded ? '−' : '+' }}
        </button>
      </div>

      <div v-if="noticeExpanded" style="margin-top: 12px;">
        <div v-if="announcements.length === 0" style="color: var(--muted);">目前尚無公告</div>
        <NuxtLink
          v-for="item in announcements.slice(0, 6)"
          :key="item.id"
          :to="{ path: '/announcements', query: { id: item.id } }"
          style="display: flex; align-items: center; gap: 8px; padding: 8px 4px; border-bottom: 1px solid var(--border); color: var(--text); text-decoration: none;"
        >
          <span v-if="item.pinned" class="badge badge-red" style="flex-shrink: 0;">置頂</span>
          <span style="font-family: monospace; font-size: 0.85rem; color: var(--muted); flex-shrink: 0;">{{ item.date }}</span>
          <span style="font-weight: 500;">【{{ item.category }}】{{ item.title }}</span>
        </NuxtLink>
      </div>
    </section>

    <section style="margin-bottom: 22px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
        <h2 style="margin: 0; font-size: 1.1rem;">★ 您最常用的項目</h2>
        <span class="badge badge-blue">{{ quickItems.length }} 項</span>
      </div>
      <div class="quick-grid">
        <NuxtLink v-for="q in quickItems" :key="q.to" :to="q.to" class="quick-card">
          <div class="quick-icon-box" :style="{ background: q.bg, color: q.color }">
            {{ q.icon }}
          </div>
          <span>{{ q.title }}</span>
        </NuxtLink>
      </div>
    </section>

    <section class="card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
        <h2 style="margin: 0; font-size: 1.12rem;">🎉 近期社團活動</h2>
        <NuxtLink to="/clubs">查看全部 →</NuxtLink>
      </div>
      <div v-if="events.length === 0" style="color: var(--muted);">目前尚無近期社團活動</div>
      <div v-for="ev in events.slice(0, 4)" :key="ev.event_id" style="padding: 9px 0; border-bottom: 1px solid var(--border);">
        <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 3px;">
          <span class="badge badge-green">{{ ev.club_name }}</span>
          <span style="font-size: 0.82rem; color: var(--muted);">{{ ev.event_date }}</span>
        </div>
        <div style="font-weight: 700;">{{ ev.title }}</div>
      </div>
    </section>
  </div>

  <!-- 未登入訪客：維持原公開首頁佈局 -->
  <div v-else>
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
const { user, isLoggedIn, isAdmin } = useAuth()
const { fetchSiteData, fetchAnnouncements } = useStaticData()

const announcements = ref<any[]>([])
const events = ref<any[]>([])
const noticeExpanded = ref(true)

const quickItems = computed(() => {
  if (isAdmin.value) {
    return [
      { to: '/admin?tab=accounts', icon: '⏳', title: '帳號申請審核', bg: '#dbeafe', color: '#1d4ed8' },
      { to: '/admin?tab=subsidies', icon: '💰', title: '補助經費管理', bg: '#d1fae5', color: '#059669' },
      { to: '/admin?tab=loans', icon: '🧰', title: '器材借用與庫存', bg: '#fef3c7', color: '#d97706' },
      { to: '/admin?tab=consults', icon: '📅', title: '諮詢預約與日曆', bg: '#ede9fe', color: '#6d28d9' },
      { to: '/admin?tab=clubs', icon: '🏛️', title: '社團與活動管理', bg: '#fce7f3', color: '#be185d' },
      { to: '/admin?tab=usage', icon: '📊', title: '系統用量與清理', bg: '#e0f2fe', color: '#0369a1' }
    ]
  }
  return [
    { to: '/club/subsidy', icon: '💰', title: '社團補助經費', bg: '#d1fae5', color: '#059669' },
    { to: '/club/equipment', icon: '🧰', title: '社團器材借用', bg: '#fef3c7', color: '#d97706' },
    { to: '/club/manage', icon: '✨', title: '社團簡介與活動', bg: '#dbeafe', color: '#1d4ed8' },
    { to: '/consultation', icon: '📅', title: '行政諮詢預約', bg: '#ede9fe', color: '#6d28d9' },
    { to: '/announcements', icon: '📢', title: '公告與核銷說明', bg: '#fce7f3', color: '#be185d' },
    { to: '/bulletin', icon: '📂', title: '公開文件公布欄', bg: '#e0f2fe', color: '#0369a1' }
  ]
})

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
