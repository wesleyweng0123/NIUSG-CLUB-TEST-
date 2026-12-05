<template>
  <div>
    <!-- 頂部導覽列永遠保留 -->
    <header class="navbar">
      <div class="container navbar-inner">
        <div style="display: flex; align-items: center; gap: 10px;">
          <button
            v-if="showSidebar"
            type="button"
            class="btn btn-outline btn-sm portal-mobile-btn"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            ☰
          </button>
          <NuxtLink to="/" class="brand">
            <span>🏛️ 宜大學生會社務部</span>
          </NuxtLink>
        </div>

        <nav class="nav-links">
          <NuxtLink to="/announcements" class="nav-link">公告與核銷</NuxtLink>
          <NuxtLink to="/bulletin" class="nav-link">公開公布欄</NuxtLink>
          <NuxtLink to="/clubs" class="nav-link">社團與活動</NuxtLink>
          <NuxtLink to="/accounts" class="nav-link">帳號申請</NuxtLink>
          <NuxtLink to="/consultation" class="nav-link">諮詢預約</NuxtLink>
          <NuxtLink v-if="isClub" to="/club/subsidy" class="nav-link">補助經費</NuxtLink>
          <NuxtLink v-if="isClub" to="/club/equipment" class="nav-link">器材借用</NuxtLink>
          <NuxtLink v-if="isClub" to="/club/manage" class="nav-link">社團專區</NuxtLink>
          <NuxtLink v-if="isAdmin" to="/admin" class="nav-link" style="color: #dc2626; font-weight: 700;">管理後台</NuxtLink>
        </nav>

        <div style="display: flex; align-items: center; gap: 10px; margin-left: auto;">
          <template v-if="loading">
            <span class="badge">驗證中...</span>
          </template>
          <template v-else-if="isLoggedIn && user && (user.club || user.isAdmin)">
            <span class="badge badge-blue">
              {{ user.club ? user.club.club_name : '社務部管理員' }}
            </span>
            <button class="btn btn-outline btn-sm" @click="logout">登出</button>
          </template>
          <div v-else ref="gisBtnRef"></div>
        </div>
      </div>
    </header>

    <!-- 僅管理後台 (/admin) 與社團專區 (/club/*) 使用左側選單 -->
    <div v-if="showSidebar" class="portal-body">
      <div
        class="portal-drawer-backdrop"
        :class="{ show: mobileMenuOpen }"
        @click="mobileMenuOpen = false"
      ></div>

      <aside
        class="portal-sidebar"
        :class="{ collapsed: sidebarCollapsed, 'mobile-open': mobileMenuOpen }"
      >
        <div class="portal-collapse-row">
          <button
            type="button"
            class="portal-collapse-btn"
            :title="sidebarCollapsed ? '展開選單' : '收合選單'"
            @click="sidebarCollapsed = !sidebarCollapsed"
          >
            {{ sidebarCollapsed ? '»' : '«' }}
          </button>
        </div>

        <template v-if="isAdminSidebar">
          <div v-if="!sidebarCollapsed" class="portal-nav-group">社務部管理後台</div>
          <NuxtLink
            v-for="item in adminNavItems"
            :key="item.to"
            :to="item.to"
            class="portal-nav-item"
            :class="{ active: isAdminNavActive(item.tab) }"
            :title="item.label"
            @click="mobileMenuOpen = false"
          >
            <span>{{ item.icon }}</span>
            <span v-if="!sidebarCollapsed">{{ item.label }}</span>
          </NuxtLink>
        </template>

        <template v-else-if="isClubSidebar">
          <div v-if="!sidebarCollapsed" class="portal-nav-group">社團專區</div>
          <NuxtLink
            v-for="item in clubNavItems"
            :key="item.to"
            :to="item.to"
            class="portal-nav-item"
            :class="{ active: route.path === item.to }"
            :title="item.label"
            @click="mobileMenuOpen = false"
          >
            <span>{{ item.icon }}</span>
            <span v-if="!sidebarCollapsed">{{ item.label }}</span>
          </NuxtLink>
        </template>
      </aside>

      <div class="portal-main">
        <main class="portal-content">
          <div
            v-if="authError"
            class="alert alert-error"
            style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;"
          >
            <span>{{ authError }}</span>
            <button
              type="button"
              class="btn btn-sm"
              style="background: transparent; color: #991b1b; border: 1px solid #fecaca; padding: 2px 8px;"
              @click="authError = ''"
            >
              ✕
            </button>
          </div>
          <slot />
        </main>

        <footer class="footer">
          <div class="container" style="display: flex; justify-content: space-between; flex-wrap: wrap; gap: 12px;">
            <div>© {{ new Date().getFullYear() }} 國立宜蘭大學學生會社務部</div>
            <div style="display: flex; gap: 16px;">
              <NuxtLink to="/privacy">隱私權政策</NuxtLink>
              <NuxtLink to="/terms">服務條款</NuxtLink>
            </div>
          </div>
        </footer>
      </div>
    </div>

    <!-- 其餘頁面維持原單欄居中佈局 -->
    <template v-else>
      <main class="main-content">
        <div class="container">
          <div
            v-if="authError"
            class="alert alert-error"
            style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;"
          >
            <span>{{ authError }}</span>
            <button
              type="button"
              class="btn btn-sm"
              style="background: transparent; color: #991b1b; border: 1px solid #fecaca; padding: 2px 8px;"
              @click="authError = ''"
            >
              ✕
            </button>
          </div>
          <slot />
        </div>
      </main>

      <footer class="footer">
        <div class="container" style="display: flex; justify-content: space-between; flex-wrap: wrap; gap: 12px;">
          <div>© {{ new Date().getFullYear() }} 國立宜蘭大學學生會社務部</div>
          <div style="display: flex; gap: 16px;">
            <NuxtLink to="/privacy">隱私權政策</NuxtLink>
            <NuxtLink to="/terms">服務條款</NuxtLink>
          </div>
        </div>
      </footer>
    </template>
  </div>
</template>

<script setup lang="ts">
const route = useRoute()
const { user, loading, authError, isLoggedIn, isClub, isAdmin, verifySession, renderGoogleButton, logout } = useAuth()
const gisBtnRef = ref<HTMLElement | null>(null)
const sidebarCollapsed = ref(false)
const mobileMenuOpen = ref(false)

const isAdminSidebar = computed(() => route.path.startsWith('/admin') && isAdmin.value)
const isClubSidebar = computed(() => route.path.startsWith('/club') && isClub.value)
const showSidebar = computed(() => isAdminSidebar.value || isClubSidebar.value)

const clubNavItems = [
  { to: '/club/subsidy', icon: '💰', label: '補助經費' },
  { to: '/club/equipment', icon: '🧰', label: '器材借用' },
  { to: '/club/manage', icon: '✨', label: '社團簡介與活動' }
]

const adminNavItems = [
  { to: '/admin?tab=accounts', tab: 'accounts', icon: '⏳', label: '帳號申請審核' },
  { to: '/admin?tab=subsidies', tab: 'subsidies', icon: '💰', label: '補助經費管理' },
  { to: '/admin?tab=loans', tab: 'loans', icon: '🧰', label: '器材借用與庫存' },
  { to: '/admin?tab=consults', tab: 'consults', icon: '📅', label: '諮詢預約與日曆' },
  { to: '/admin?tab=clubs', tab: 'clubs', icon: '🏛️', label: '社團與活動管理' },
  { to: '/admin?tab=admins', tab: 'admins', icon: '👮', label: '管理員設定' },
  { to: '/admin?tab=usage', tab: 'usage', icon: '📊', label: '系統用量與清理' },
  { to: '/admin?tab=guide', tab: 'guide', icon: '📖', label: 'Notion 維護指南' }
]

function isAdminNavActive(tabName: string) {
  const qTab = String(route.query.tab || 'accounts')
  return qTab === tabName
}

onMounted(async () => {
  await verifySession()
  if (!isLoggedIn.value) {
    renderGoogleButton(gisBtnRef.value)
  }
})

watch(isLoggedIn, (loggedIn) => {
  if (!loggedIn) {
    nextTick(() => renderGoogleButton(gisBtnRef.value))
  }
})
</script>
