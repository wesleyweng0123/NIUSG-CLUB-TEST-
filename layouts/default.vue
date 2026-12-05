<template>
  <div>
    <header class="navbar">
      <div class="container navbar-inner">
        <NuxtLink to="/" class="brand">
          <span>🏛️ 宜大學生會社務部</span>
        </NuxtLink>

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
  </div>
</template>

<script setup lang="ts">
const { user, loading, authError, isLoggedIn, isClub, isAdmin, verifySession, renderGoogleButton, logout } = useAuth()
const gisBtnRef = ref<HTMLElement | null>(null)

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
