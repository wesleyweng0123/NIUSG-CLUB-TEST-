<template>
  <div>
    <div class="page-header" style="display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 12px;">
      <div>
        <h1>社團簡介與活動管理</h1>
        <p>編輯公開網站顯示之社團介紹、社徽與近期活動預告。</p>
      </div>
      <button v-if="isClub" class="btn btn-success" @click="triggerDeploy" :disabled="deploying">
        <AppIcon name="upload" :size="15" />
        <span>{{ deploying ? '觸發中...' : '立即更新公開網站' }}</span>
      </button>
    </div>

    <div v-if="deployMsg" class="alert alert-info">{{ deployMsg }}</div>

    <div v-if="!isClub" class="alert alert-info">
      <template v-if="isAdmin">
        您目前以「<strong>社務部管理員</strong>」身分登入。管理全校社團資料與各社團活動，請前往管理後台：
        <div style="margin-top: 10px;">
          <NuxtLink to="/admin" class="btn btn-sm">前往 /admin 管理後台 →</NuxtLink>
        </div>
      </template>
      <template v-else>
        請先使用已登記於白名單的社團 Google 帳號登入後管理社團簡介與活動。
      </template>
    </div>

    <template v-else>
      <div class="grid-2">
        <section class="card">
          <h2 style="margin-top: 0;">編輯本社團基本資料</h2>
          <div v-if="profileMsg" class="alert alert-success">{{ profileMsg }}</div>
          <form @submit.prevent="saveProfile">
            <div class="form-group">
              <label>社團分類</label>
              <select v-model="profile.category">
                <option value="學術性">學術性</option>
                <option value="學藝性">學藝性</option>
                <option value="康樂性">康樂性</option>
                <option value="服務性">服務性</option>
                <option value="體育性">體育性</option>
                <option value="自治性">自治性</option>
                <option value="綜合性">綜合性</option>
              </select>
            </div>
            <div class="form-group">
              <label>社團簡介</label>
              <textarea v-model="profile.intro" rows="4"></textarea>
            </div>
            <div class="form-group">
              <label>上傳／更換社徽（上限 10 MB）</label>
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" @change="onLogoFile" />
            </div>
            <button class="btn" type="submit" :disabled="savingProfile">
              {{ savingProfile ? '儲存中，請稍候...' : '儲存社團簡介' }}
            </button>
            <div v-if="savingProfile" style="font-size: 0.85rem; color: var(--muted); margin-top: 6px;">
              系統處理中，請勿重複點擊。
            </div>
          </form>
        </section>

        <section class="card">
          <h2 style="margin-top: 0;">新增／發布社團活動（滿 6 個月自動清理）</h2>
          <div v-if="eventMsg" class="alert alert-success">{{ eventMsg }}</div>
          <form @submit.prevent="saveEvent">
            <div class="form-group">
              <label>活動名稱 *</label>
              <input v-model="eventForm.title" type="text" required />
            </div>
            <div class="grid-2">
              <div class="form-group">
                <label>活動日期 *</label>
                <input v-model="eventForm.event_date" type="date" required />
              </div>
              <div class="form-group">
                <label>活動地點</label>
                <input v-model="eventForm.location" type="text" />
              </div>
            </div>
            <div class="form-group">
              <label>活動說明</label>
              <textarea v-model="eventForm.desc" rows="3"></textarea>
            </div>
            <div class="form-group">
              <label>活動海報（限 1 張圖片）</label>
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" @change="onEventFile" />
            </div>
            <button class="btn" type="submit" :disabled="savingEvent">
              {{ savingEvent ? '發布中，請稍候...' : '儲存活動' }}
            </button>
            <div v-if="savingEvent" style="font-size: 0.85rem; color: var(--muted); margin-top: 6px;">
              系統處理與圖片上傳中，請勿重複點擊。
            </div>
          </form>
        </section>
      </div>

      <section class="card">
        <h2 style="margin-top: 0;">本社團已發布活動</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>活動名稱</th>
                <th>日期</th>
                <th>地點</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="events.length === 0">
                <td colspan="4" style="color: var(--muted);">尚無活動</td>
              </tr>
              <tr v-for="ev in events" :key="ev.event_id">
                <td>{{ ev.title }}</td>
                <td>{{ ev.event_date }}</td>
                <td>{{ ev.location }}</td>
                <td>
                  <button class="btn btn-danger btn-sm" :disabled="deletingEventId === ev.event_id" @click="deleteEvent(ev.event_id)">
                    {{ deletingEventId === ev.event_id ? '刪除中...' : '刪除' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
const { isClub, isAdmin } = useAuth()
const { callGas } = useGasApi()

const profile = reactive({ category: '學術性', intro: '', logo_base64: '' })
const eventForm = reactive({ title: '', event_date: '', location: '', desc: '', image_base64: '' })
const events = ref<any[]>([])

const savingProfile = ref(false)
const savingEvent = ref(false)
const deletingEventId = ref('')
const deploying = ref(false)
const profileMsg = ref('')
const eventMsg = ref('')
const deployMsg = ref('')

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

async function onLogoFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (f) profile.logo_base64 = await readFileAsBase64(f)
}

async function onEventFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (f) eventForm.image_base64 = await readFileAsBase64(f)
}

async function loadData() {
  if (!isClub.value) return
  const res = await callGas<{ ok: boolean; profile: any; events: any[] }>('getMyClubData')
  profile.category = res.profile?.category || '學術性'
  profile.intro = res.profile?.intro || ''
  events.value = res.events || []
}

async function saveProfile() {
  savingProfile.value = true
  profileMsg.value = ''
  try {
    await callGas('updateMyClubProfile', profile)
    profile.logo_base64 = ''
    profileMsg.value = '社團簡介已儲存！請點擊右上角「立即更新公開網站」同步至前台。'
  } finally {
    savingProfile.value = false
  }
}

async function saveEvent() {
  savingEvent.value = true
  eventMsg.value = ''
  try {
    await callGas('saveMyClubEvent', eventForm)
    Object.assign(eventForm, { title: '', event_date: '', location: '', desc: '', image_base64: '' })
    eventMsg.value = '活動已儲存！請點擊右上角「立即更新公開網站」同步至前台。'
    await loadData()
  } finally {
    savingEvent.value = false
  }
}

async function deleteEvent(id: string) {
  if (deletingEventId.value || !confirm('確定刪除此活動？')) return
  deletingEventId.value = id
  try {
    await callGas('deleteMyClubEvent', { event_id: id })
    await loadData()
  } finally {
    deletingEventId.value = ''
  }
}

async function triggerDeploy() {
  deploying.value = true
  try {
    const res = await callGas<{ ok: boolean; message: string }>('triggerSiteDeploy')
    deployMsg.value = res.message
  } catch (e: any) {
    deployMsg.value = e.message
  } finally {
    deploying.value = false
  }
}

watch(isClub, (v) => { if (v) loadData() }, { immediate: true })
</script>
