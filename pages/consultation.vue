<template>
  <div>
    <h1>📅 諮詢預約系統（創社諮詢／行政諮詢）</h1>
    <div class="tabs">
      <button class="tab-btn" :class="{ active: mode === 'founding' }" @click="mode = 'founding'">🌱 社團創社諮詢（免登入）</button>
      <button class="tab-btn" :class="{ active: mode === 'admin' }" @click="mode = 'admin'">🏛️ 社團行政／系統諮詢（須社團登入）</button>
    </div>

    <div v-if="mode === 'admin' && !isClub" class="alert alert-info">
      「社團行政／系統使用諮詢」須使用已登記於白名單的社團 Google 帳號登入（請點右上角 Google 登入）。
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
          <label>5 格志願晤談時段（建議填寫 2 個以上；08:00–17:00 整點，不含 12:00）</label>
          <div v-for="(slot, idx) in slots" :key="idx" style="display: grid; grid-template-columns: 1.4fr 1fr 1fr; gap: 8px; margin-bottom: 8px;">
            <input v-model="slot.date" type="date" :required="idx === 0" />
            <select v-model="slot.start" :required="idx === 0">
              <option value="">開始時間</option>
              <option v-for="h in startHours" :key="h" :value="h">{{ h }}</option>
            </select>
            <select v-model="slot.end" :required="idx === 0">
              <option value="">結束時間</option>
              <option v-for="h in endHours" :key="h" :value="h">{{ h }}</option>
            </select>
          </div>
        </div>

        <button class="btn" type="submit" :disabled="submitting">
          {{ submitting ? '送出中...' : '送出諮詢預約' }}
        </button>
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
const { isClub } = useAuth()
const { callGas } = useGasApi()

const mode = ref<'founding' | 'admin'>('founding')
const startHours = ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00']
const endHours = ['09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00', '17:00']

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
      .map((s) => `${s.date} ${s.start}~${s.end}`)
    if (formattedSlots.length === 0) {
      throw new Error('請至少完整填寫 1 個志願時段（日期、開始與結束時間）。')
    }
    const action = mode.value === 'founding' ? 'submitFoundingConsultation' : 'submitAdminConsultation'
    const res = await callGas<{ ok: boolean; consult_id: string; queue_no: number }>(action, {
      ...form,
      slots: formattedSlots
    })
    msg.value = `預約已送出！您的排隊序號為 #${res.queue_no}（編號：${res.consult_id}），待社務部確認時段後將寄發通知信。`
    form.topic = ''
    slots.forEach((s) => { s.date = ''; s.start = ''; s.end = '' })
    await loadMy()
  } catch (e: any) {
    err.value = e.message
  } finally {
    submitting.value = false
  }
}

watch(isClub, (v) => { if (v) loadMy() }, { immediate: true })
</script>
