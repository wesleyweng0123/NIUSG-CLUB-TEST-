<template>
  <div>
    <div class="page-header">
      <h1>社務部系統帳號申請與登記名單</h1>
      <p>社團專用帳號綁定申請及已核准社團名單查詢。</p>
    </div>

    <div class="grid-2">
      <section class="card">
        <h2 style="margin-top: 0;">提交社團帳號申請（公開）</h2>
        <p style="font-size: 0.9rem; color: var(--muted);">
          每社團限綁定 <strong>1 個 Google 帳號</strong>（不限網域），須與校內社團管理系統登記之信箱一致。送出後由社務部人工比對核准並寄發通知信。
        </p>

        <div v-if="msg" class="alert alert-success">{{ msg }}</div>
        <div v-if="err" class="alert alert-error">{{ err }}</div>

        <form @submit.prevent="submitForm">
          <input v-model="form.website_hp" type="text" class="hp-field" tabindex="-1" autocomplete="off" />

          <div class="form-group">
            <label>社團名稱 *</label>
            <input v-model="form.club_name" type="text" required placeholder="例如：資訊研究社" />
          </div>
          <div class="form-group">
            <label>欲綁定之 Google Email *</label>
            <input v-model="form.email" type="email" required placeholder="例如：club@ems.niu.edu.tw 或 club@gmail.com" />
          </div>
          <div class="form-group">
            <label>申請人姓名／職稱 *</label>
            <input v-model="form.applicant" type="text" required placeholder="例如：王小明（社長）" />
          </div>
          <div class="form-group">
            <label>聯絡電話</label>
            <input v-model="form.phone" type="text" placeholder="選填" />
          </div>
          <div class="form-group">
            <label>備註（如更換幹部交接說明）</label>
            <textarea v-model="form.note" rows="3"></textarea>
          </div>
          <button class="btn" type="submit" :disabled="submitting">
            {{ submitting ? '送出中，請稍候...' : '提交帳號申請' }}
          </button>
          <div v-if="submitting" style="font-size: 0.85rem; color: var(--muted); margin-top: 6px;">
            系統寫入資料並寄發通知中（約 3 至 8 秒），請勿重複點擊。
          </div>
        </form>
      </section>

      <section class="card">
        <h2 style="margin-top: 0;">已登記社團帳號名單（隱碼公開）</h2>
        <p style="font-size: 0.88rem; color: var(--muted);">
          為保護隱私，Email 已於後端進行部分隱碼處理。
        </p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>社團名稱</th>
                <th>已綁定帳號（隱碼）</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="whitelist.length === 0">
                <td colspan="2" style="color: var(--muted);">目前尚無已登記社團</td>
              </tr>
              <tr v-for="w in whitelist" :key="w.club_id">
                <td>{{ w.club_name }}</td>
                <td><code>{{ w.masked_email }}</code></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
const { callGas } = useGasApi()
const { fetchSiteData } = useStaticData()

const whitelist = ref<any[]>([])
const submitting = ref(false)
const msg = ref('')
const err = ref('')

const form = reactive({
  club_name: '',
  email: '',
  applicant: '',
  phone: '',
  note: '',
  website_hp: ''
})

async function submitForm() {
  submitting.value = true
  msg.value = ''
  err.value = ''
  try {
    const res = await callGas<{ ok: boolean; req_id: string; message: string }>('submitAccountRequest', form)
    msg.value = `${res.message}（申請編號：${res.req_id}）`
    Object.assign(form, { club_name: '', email: '', applicant: '', phone: '', note: '', website_hp: '' })
  } catch (e: any) {
    err.value = e.message
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  const site = await fetchSiteData()
  if (site.whitelist?.length) {
    whitelist.value = site.whitelist
  } else {
    try {
      const res = await callGas<{ ok: boolean; whitelist: any[] }>('getPublicConfig')
      whitelist.value = res.whitelist || []
    } catch {}
  }
})
</script>
