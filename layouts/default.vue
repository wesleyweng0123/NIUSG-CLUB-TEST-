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
            aria-label="開啟功能選單"
            @click="togglePortalSidebar"
          >
            <AppIcon name="menu" :size="16" />
          </button>
          <NuxtLink to="/" class="brand">
            <AppIcon name="building" :size="19" />
            <span>宜大學生會社務部</span>
          </NuxtLink>
        </div>

        <nav class="nav-links" :class="{ 'mobile-open': topNavOpen }">
          <NuxtLink to="/announcements" class="nav-link" @click="topNavOpen = false">公告與核銷</NuxtLink>
          <NuxtLink to="/bulletin" class="nav-link" @click="topNavOpen = false">公開公布欄</NuxtLink>
          <NuxtLink to="/clubs" class="nav-link" @click="topNavOpen = false">社團與活動</NuxtLink>
          <NuxtLink to="/accounts" class="nav-link" @click="topNavOpen = false">帳號申請</NuxtLink>
          <NuxtLink to="/consultation" class="nav-link" @click="topNavOpen = false">諮詢預約</NuxtLink>
          <NuxtLink v-if="isClub" to="/club/manage" class="nav-link" :class="{ active: route.path.startsWith('/club') }" @click="topNavOpen = false">社團專區</NuxtLink>
          <NuxtLink v-if="isAdmin" to="/admin" class="nav-link nav-link-admin" @click="topNavOpen = false">管理後台</NuxtLink>
        </nav>

        <div class="navbar-user">
          <template v-if="loading">
            <span class="badge">驗證中...</span>
          </template>
          <template v-else-if="isLoggedIn && user && (user.club || user.isAdmin)">
            <span class="badge badge-blue user-club-badge" :title="user.club ? user.club.club_name : '社務部管理員'">
              {{ user.club ? user.club.club_name : '社務部管理員' }}
            </span>
            <button class="btn btn-outline btn-sm" @click="logout">登出</button>
          </template>
          <button v-else type="button" class="btn btn-sm" @click="openLoginModal">登入</button>
          <button
            type="button"
            class="btn btn-outline btn-sm nav-mobile-toggle"
            aria-label="切換主選單"
            :aria-expanded="topNavOpen"
            @click="toggleTopNav"
          >
            <AppIcon :name="topNavOpen ? 'x' : 'menu'" :size="16" />
          </button>
        </div>
      </div>
    </header>

    <!-- 登入說明彈窗（圖一風格） -->
    <div
      v-if="loginModalOpen && !isLoggedIn"
      class="login-modal-backdrop"
      @click.self="loginModalOpen = false"
    >
      <div class="login-modal" role="dialog" aria-modal="true" aria-labelledby="login-modal-title">
        <div class="login-modal-header">
          <div>
            <div class="login-modal-eyebrow">國立宜蘭大學學生會社務部</div>
            <h2 id="login-modal-title">登入社務部系統</h2>
          </div>
          <button
            type="button"
            class="login-modal-close"
            aria-label="關閉登入視窗"
            @click="loginModalOpen = false"
          >
            <AppIcon name="x" :size="18" />
          </button>
        </div>
        <div class="login-modal-body">
          <p style="margin: 0; font-size: 0.94rem; color: var(--text);">
            請使用已於社務部完成白名單登記的 Google 帳號登入。登入後可使用「社團專區」（補助經費、器材借用與活動管理）或「社務部管理後台」。
          </p>

          <div class="login-modal-gis-wrap">
            <div ref="gisBtnRef"></div>
          </div>

          <div v-if="authError" class="alert alert-error" style="margin-bottom: 14px; font-size: 0.86rem;">
            {{ authError }}
          </div>

          <div class="login-modal-note">
            <AppIcon name="shield" :size="16" style="margin-top: 2px; color: var(--primary);" />
            <div>
              <strong>各身分登入說明：</strong><br />
              • <strong>社團帳號：</strong>請使用經審核綁定之 Google 信箱登入（每社團限 1 組，不限網域），尚未登記請先至
              <NuxtLink to="/accounts" @click="loginModalOpen = false">帳號申請</NuxtLink>。<br />
              • <strong>管理員：</strong>請使用後台授權之社務部管理員帳號登入。<br />
              • <strong>一般同學／籌備中社團：</strong>瀏覽公告、公布欄與提交創社諮詢均無須登入；未登記於白名單的帳號將無法登入。系統僅讀取您的姓名與 Email 以驗證身分，詳見
              <NuxtLink to="/privacy" @click="loginModalOpen = false">隱私權政策</NuxtLink>。
            </div>
          </div>
        </div>
      </div>
    </div>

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
            :aria-label="sidebarCollapsed ? '展開選單' : '收合選單'"
            @click="sidebarCollapsed = !sidebarCollapsed"
          >
            <AppIcon :name="sidebarCollapsed ? 'chevrons-right' : 'chevrons-left'" :size="15" />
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
            <AppIcon :name="item.icon" :size="17" />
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
            <AppIcon :name="item.icon" :size="17" />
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
              style="background: transparent; color: var(--danger); border: 1px solid #fecdca; padding: 3px 6px;"
              aria-label="關閉訊息"
              @click="authError = ''"
            >
              <AppIcon name="x" :size="14" />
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
              style="background: transparent; color: var(--danger); border: 1px solid #fecdca; padding: 3px 6px;"
              aria-label="關閉訊息"
              @click="authError = ''"
            >
              <AppIcon name="x" :size="14" />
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
const loginModalOpen = ref(false)
const sidebarCollapsed = ref(false)
const mobileMenuOpen = ref(false)
const topNavOpen = ref(false)

function toggleTopNav() {
  topNavOpen.value = !topNavOpen.value
  if (topNavOpen.value) mobileMenuOpen.value = false
}

function togglePortalSidebar() {
  mobileMenuOpen.value = !mobileMenuOpen.value
  if (mobileMenuOpen.value) topNavOpen.value = false
}

function openLoginModal() {
  topNavOpen.value = false
  authError.value = ''
  loginModalOpen.value = true
  nextTick(() => renderGoogleButton(gisBtnRef.value))
}

const isAdminSidebar = computed(() => route.path.startsWith('/admin') && isAdmin.value)
const isClubSidebar = computed(() => route.path.startsWith('/club') && isClub.value)
const showSidebar = computed(() => isAdminSidebar.value || isClubSidebar.value)

const clubNavItems = [
  { to: '/club/subsidy', icon: 'coins', label: '補助經費' },
  { to: '/club/equipment', icon: 'box', label: '器材借用' },
  { to: '/club/manage', icon: 'sparkles', label: '社團簡介與活動' }
]

const adminNavItems = [
  { to: '/admin?tab=accounts', tab: 'accounts', icon: 'clock', label: '帳號申請審核' },
  { to: '/admin?tab=subsidies', tab: 'subsidies', icon: 'coins', label: '補助經費管理' },
  { to: '/admin?tab=loans', tab: 'loans', icon: 'box', label: '器材借用與庫存' },
  { to: '/admin?tab=consults', tab: 'consults', icon: 'calendar', label: '諮詢預約與日曆' },
  { to: '/admin?tab=clubs', tab: 'clubs', icon: 'building', label: '社團與活動管理' },
  { to: '/admin?tab=admins', tab: 'admins', icon: 'shield', label: '管理員設定' },
  { to: '/admin?tab=usage', tab: 'usage', icon: 'bar-chart', label: '系統用量與清理' },
  { to: '/admin?tab=publish', tab: 'publish', icon: 'megaphone', label: '文章與公告發布' },
  { to: '/admin?tab=guide', tab: 'guide', icon: 'book-open', label: '系統維護指南' }
]

function isAdminNavActive(tabName: string) {
  const qTab = String(route.query.tab || 'accounts')
  return qTab === tabName
}

onMounted(async () => {
  await verifySession()
})

watch(() => route.fullPath, () => {
  topNavOpen.value = false
  mobileMenuOpen.value = false
})

watch(isLoggedIn, (loggedIn) => {
  if (loggedIn) {
    loginModalOpen.value = false
  } else if (loginModalOpen.value) {
    nextTick(() => renderGoogleButton(gisBtnRef.value))
  }
})
</script>
