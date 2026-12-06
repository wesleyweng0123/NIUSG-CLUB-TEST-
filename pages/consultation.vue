<template>
  <div>
    <div class="page-header">
      <h1>諮詢預約系統</h1>
      <p>提供創社籌備諮詢（免登入）與已登記社團之行政／系統使用諮詢。</p>
    </div>

    <section v-if="consultationNotice" class="card" style="border-left: 4px solid var(--primary); background: var(--primary-light);">
      <div style="font-weight: 700; margin-bottom: 6px; color: var(--primary-dark); display: flex; align-items: center; gap: 6px;">
        <AppIcon name="megaphone" :size="16" />
        <span>社務部諮詢預約公告</span>
      </div>
      <div style="white-space: pre-line; font-size: 0.94rem; color: var(--text);">{{ consultationNotice }}</div>
    </section>

    <section class="card">
      <h2 style="margin-top: 0;">社務部諮詢時段預約狀況</h2>
      <p style="font-size: 0.88rem; color: var(--muted); margin-top: 0;">
        日曆中標示為「已預約／已滿」的時段代表已有預約或社務部另有行程，請挑選其他開放空檔填寫下方志願。
      </p>
      <ConsultationCalendar :slots="bookedSlots" />
    </section>

    <div class="tabs">
      <button class="tab-btn" :class="{ active: mode === 'founding' }" @click="mode = 'founding'">
        <AppIcon name="sparkles" :size="16" />
        <span>社團創社諮詢（免登入）</span>
      </button>
      <button class="tab-btn" :class="{ active: mode === 'admin' }" @click="mode = 'admin'">
        <AppIcon name="building" :size="16" />
        <span>社團行政／系統諮詢（須社團登入）</span>
      </button>
    </div>

    <div v-if="mode === 'admin' && !isClub" class="alert alert-info">
      <template v-if="isAdmin">
        您目前以「<strong>社務部管理員</strong>」身分登入，審核並確認社團或創社諮詢預約請前往
        <NuxtLink to="/admin"><strong>管理後台 (/admin)</strong></NuxtLink>。
      </template>
      <template v-else>
        「社團行政／系統使用諮詢」須使用已登記於白名單的社團 Google 帳號登入（請點右上角 Google 登入）。
      </template>
    </div>

    <section v-if="mode === 'founding' || isClub" class="card">
      <h2 style="margin-top: 0;">
        {{ mode === 'founding' ? '創社諮詢預約表單（籌備中同學適用）' : '社團行政／系統諮詢預約' }}
      </h2>
      <div v-if="msg" class="alert alert-success">{{ msg }}</div>
      <div v-if="err" class="alert alert-error">{{ err }}</div>

      <form @submit.prevent="submit">
        <input v-model="form.website_hp" type="text" class="hp-field" tabindex="-1" autocomplete="off" />

        <div v-if="mode === 'founding'" class="grid-2">
          <div class="form-group">
            <label>籌備社團名稱／聯絡人姓名 *</label>
            <input v-model="form.club_or_name" type="text" required placeholder="例如：王小明（創社籌備）" />
          </div>
          <div class="form-group">
            <label>聯絡 Email（24小時限送1次）*</label>
            <input v-model="form.email" type="email" required placeholder="your@ems.niu.edu.tw" />
          </div>
        </div>

        <div class="form-group">
          <label>聯絡電話</label>
          <input v-model="form.phone" type="text" placeholder="選填，方便緊急聯繫" />
        </div>

        <div class="form-group">
          <label>諮詢事由與問題說明 *</label>
          <textarea v-model="form.topic" rows="3" required placeholder="請簡述您想諮詢的創社流程、社團行政或系統使用問題"></textarea>
        </div>

        <div class="form-group">
          <label>5 格志願諮詢時段（平日 10:00–22:00、假日 10:00–17:00；單時段可填寫較寬裕的區間，社務部將從中安排 1 小時進行諮詢。若所填時段人員皆無法配合，恕可能婉拒本次申請，敬請見諒）</label>
          <div
            v-for="(slot, idx) in slots"
            :key="idx"
            style="display: grid; grid-template-columns: 1.4fr 1fr 1fr; gap: 8px; margin-bottom: 8px; align-items: center;"
          >
            <input
              v-model="slot.date"
              type="date"
              :required="idx === 0"
              @change="onDateChange(slot)"
            />
            <select
              v-model="slot.start"
              :required="idx === 0"
              :disabled="!slot.date"
              @change="onStartChange(slot)"
            >
              <option value="">{{ slot.date ? (isWeekendDate(slot.date) ? '開始時間（假日 10:00 起）' : '開始時間（平日 10:00 起）') : '請先選日期' }}</option>
              <option v-for="h in getStartHours(slot.date)" :key="h" :value="h">{{ h }}</option>
            </select>
            <select
              v-model="slot.end"
              :required="idx === 0"
              :disabled="!slot.date || !slot.start"
            >
              <option value="">{{ slot.start ? (isWeekendDate(slot.date) ? '結束時間（最晚 17:00）' : '結束時間（最晚 22:00）') : '請先選開始時間' }}</option>
              <option v-for="h in getEndHours(slot.date, slot.start)" :key="h" :value="h">{{ h }}</option>
            </select>
          </div>
        </div>

        <button class="btn" type="submit" :disabled="submitting">
          {{ submitting ? '送出中，請稍候...' : '送出諮詢預約' }}
        </button>
        <div v-if="submitting" style="font-size: 0.85rem; color: var(--muted); margin-top: 6px;">
          系統寫入資料與寄發通知中（約 3 至 8 秒），請勿重複點擊。
        </div>
      </form>
    </section>

    <section v-if="isClub && myList.length > 0" class="card">
      <h2 style="margin-top: 0;">我的諮詢預約紀錄</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>排隊序號</th>
              <th>編號</th>
              <th>事由</th>
              <th>確認時段</th>
              <th>狀態</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in myList" :key="c.consult_id">
              <td>#{{ c.queue_no }}</td>
              <td>{{ c.consult_id }}</td>
              <td>{{ c.topic }}</td>
              <td>{{ c.confirmed_slot || '待社務部排定' }}</td>
              <td><span class="badge badge-blue">{{ c.status }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
const { isClub, isAdmin } = useAuth()
const { callGas } = useGasApi()
const { fetchSiteData } = useStaticData()

const mode = ref<'founding' | 'admin'>('founding')
const consultationNotice = ref('')
const bookedSlots = ref<any[]>([])

const weekdayNames = ['日', '一', '二', '三', '四', '五', '六']

function parseDateParts(dateStr: string) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) }
}

function getDayOfWeek(dateStr: string): number | null {
  const p = parseDateParts(dateStr)
  if (!p) return null
  return new Date(p.y, p.m - 1, p.d).getDay()
}

function isWeekendDate(dateStr: string): boolean {
  const dow = getDayOfWeek(dateStr)
  return dow === 0 || dow === 6
}

function formatHour(h: number): string {
  return `${String(h).padStart(2, '0')}:00`
}

function getMaxHour(dateStr: string): number {
  return isWeekendDate(dateStr) ? 17 : 22
}

function getStartHours(dateStr: string): string[] {
  if (!dateStr) return []
  const max = getMaxHour(dateStr)
  const list: string[] = []
  for (let h = 10; h < max; h++) {
    list.push(formatHour(h))
  }
  return list
}

function getEndHours(dateStr: string, startStr: string): string[] {
  if (!dateStr || !startStr) return []
  const startH = Number(startStr.slice(0, 2))
  const max = getMaxHour(dateStr)
  const list: string[] = []
  for (let h = startH + 1; h <= max; h++) {
    list.push(formatHour(h))
  }
  return list
}

function onDateChange(slot: { date: string; start: string; end: string }) {
  const validStarts = getStartHours(slot.date)
  if (!validStarts.includes(slot.start)) {
    slot.start = ''
    slot.end = ''
    return
  }
  const validEnds = getEndHours(slot.date, slot.start)
  if (!validEnds.includes(slot.end)) {
    slot.end = ''
  }
}

function onStartChange(slot: { date: string; start: string; end: string }) {
  const validEnds = getEndHours(slot.date, slot.start)
  if (!validEnds.includes(slot.end)) {
    slot.end = ''
  }
}

const form = reactive({
  club_or_name: '',
  email: '',
  phone: '',
  topic: '',
  website_hp: ''
})

const slots = reactive(
  Array.from({ length: 5 }, () => ({ date: '', start: '', end: '' }))
)

const submitting = ref(false)
const msg = ref('')
const err = ref('')
const myList = ref<any[]>([])

async function loadMy() {
  if (!isClub.value) return
  try {
    const res = await callGas<{ ok: boolean; items: any[] }>('listMyConsultations')
    myList.value = res.items || []
  } catch {}
}

async function submit() {
  submitting.value = true
  msg.value = ''
  err.value = ''
  try {
    const formattedSlots = slots
      .filter((s) => s.date && s.start && s.end)
      .map((s) => {
        const dow = getDayOfWeek(s.date)
        const wLabel = dow !== null ? ` (${weekdayNames[dow]})` : ''
        return `${s.date}${wLabel} ${s.start}~${s.end}`
      })
    if (formattedSlots.length === 0) {
      throw new Error('請至少完整填寫 1 個志願諮詢時段（日期、開始與結束時間）。')
    }
    const action = mode.value === 'founding' ? 'submitFoundingConsultation' : 'submitAdminConsultation'
    const res = await callGas<{ ok: boolean; consult_id: string; queue_no: number }>(action, {
      ...form,
      slots: formattedSlots
    })
    msg.value = `預約已送出！您的排隊序號為 #${res.queue_no}（編號：${res.consult_id}），待社務部確認 1 小時諮詢時段後將寄發通知信。`
    form.topic = ''
    slots.forEach((s) => { s.date = ''; s.start = ''; s.end = '' })
    await loadMy()
  } catch (e: any) {
    err.value = e.message
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  try {
    const site = await fetchSiteData()
    if (site.consultationNotice) {
      consultationNotice.value = site.consultationNotice
    }
    if (Array.isArray(site.bookedConsultSlots)) {
      bookedSlots.value = site.bookedConsultSlots
    }
  } catch {}
  try {
    const cfg = await callGas<{ ok: boolean; consultationNotice?: string; bookedConsultSlots?: any[] }>('getPublicConfig')
    if (cfg.consultationNotice !== undefined) {
      consultationNotice.value = cfg.consultationNotice
    }
    if (Array.isArray(cfg.bookedConsultSlots)) {
      bookedSlots.value = cfg.bookedConsultSlots
    }
  } catch {}
})

watch(isClub, (v) => { if (v) loadMy() }, { immediate: true })
</script>
