<template>
  <div>
    <div class="page-header">
      <h1>社團補助經費</h1>
      <p>提交補助經費預算表、自動產製申請單 PDF 與追蹤審核核銷進度。</p>
    </div>

    <div v-if="!isClub" class="alert alert-info">
      <template v-if="isAdmin">
        您目前以「<strong>社務部管理員</strong>」身分登入，審核補助案件與更新核銷狀態請前往管理後台：
        <div style="margin-top: 10px;">
          <NuxtLink to="/admin" class="btn btn-sm">前往 /admin 管理後台 →</NuxtLink>
        </div>
      </template>
      <template v-else>
        請先使用已登記於白名單的社團 Google 帳號登入後使用補助經費申請與查詢功能。
      </template>
    </div>

    <template v-else>
      <section class="card">
        <h2 style="margin-top: 0;">新增補助經費申請（自動產製 PDF 申請單）</h2>
        <div v-if="msg" class="alert alert-success">
          {{ msg }}
          <div v-if="lastPdfUrl" style="margin-top: 8px;">
            <a :href="lastPdfUrl" target="_blank" class="btn btn-sm">
              <AppIcon name="file-text" :size="14" />
              <span>下載／列印補助經費申請單 PDF</span>
            </a>
          </div>
        </div>
        <div v-if="err" class="alert alert-error">{{ err }}</div>

        <form @submit.prevent="submit">
          <div class="grid-2">
            <div class="form-group">
              <label>活動名稱 *</label>
              <input v-model="form.title" type="text" required placeholder="例如：115學年度期末成果發表會" />
            </div>
            <div class="form-group">
              <label>活動日期 *</label>
              <input v-model="form.event_date" type="date" required />
            </div>
          </div>

          <div style="margin-bottom: 12px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <strong>經費預算明細（動態項目）</strong>
              <button type="button" class="btn btn-outline btn-sm" @click="addRow">+ 新增一筆明細</button>
            </div>

            <div v-for="(item, idx) in form.budget_items" :key="idx" style="display: grid; grid-template-columns: 2fr 1fr 0.8fr 1.5fr auto; gap: 8px; margin-bottom: 8px; align-items: center;">
              <input v-model="item.name" type="text" required placeholder="項目名稱（如：場地佈置）" />
              <input v-model.number="item.unit_price" type="number" min="0" required placeholder="單價" />
              <input v-model.number="item.qty" type="number" min="1" required placeholder="數量" />
              <input v-model="item.note" type="text" placeholder="備註" />
              <button v-if="form.budget_items.length > 1" type="button" class="btn btn-danger btn-sm" @click="form.budget_items.splice(idx, 1)">刪</button>
            </div>
            <div style="text-align: right; font-weight: 700; margin-top: 8px;">
              申請補助總計：NT$ {{ totalAmount.toLocaleString() }}
            </div>
          </div>

          <button class="btn" type="submit" :disabled="submitting">
            {{ submitting ? '送出並產製 PDF 中，請稍候...' : '送出補助申請並產製 PDF' }}
          </button>
          <div v-if="submitting" style="font-size: 0.85rem; color: var(--muted); margin-top: 6px;">
            系統正在套印申請單 PDF（約 5 至 10 秒），請稍候勿重複點擊。
          </div>
        </form>
      </section>

      <section class="card">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <h2 style="margin-top: 0;">本社會補助申請進度查詢</h2>
          <NuxtLink to="/announcements" class="btn btn-outline btn-sm">查看紙本核銷流程說明</NuxtLink>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>案號</th>
                <th>活動名稱</th>
                <th>總金額</th>
                <th>申請審核</th>
                <th>核銷狀態</th>
                <th>結案顯示</th>
                <th>申請單 PDF</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="list.length === 0">
                <td colspan="7" style="color: var(--muted);">尚無補助申請紀錄</td>
              </tr>
              <tr v-for="s in list" :key="s.app_id">
                <td>{{ s.app_id }}</td>
                <td>{{ s.title }}</td>
                <td>${{ Number(s.total_amount).toLocaleString() }}</td>
                <td><span class="badge badge-blue">{{ s.apply_status }}</span></td>
                <td><span class="badge badge-yellow">{{ s.reimburse_status }}</span></td>
                <td><span class="badge" :class="s.is_closed === '已結案' ? 'badge-green' : ''">{{ s.is_closed }}</span></td>
                <td>
                  <a v-if="s.pdf_url" :href="s.pdf_url" target="_blank">下載 PDF</a>
                  <span v-else>-</span>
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

const form = reactive({
  title: '',
  event_date: '',
  budget_items: [{ name: '', unit_price: 0, qty: 1, note: '' }]
})

const totalAmount = computed(() =>
  form.budget_items.reduce((sum, i) => sum + Number(i.unit_price || 0) * Number(i.qty || 0), 0)
)

const submitting = ref(false)
const msg = ref('')
const err = ref('')
const lastPdfUrl = ref('')
const list = ref<any[]>([])

function addRow() {
  form.budget_items.push({ name: '', unit_price: 0, qty: 1, note: '' })
}

async function loadList() {
  if (!isClub.value) return
  try {
    const res = await callGas<{ ok: boolean; items: any[] }>('listMySubsidies')
    list.value = res.items || []
  } catch {}
}

async function submit() {
  submitting.value = true
  msg.value = ''
  err.value = ''
  lastPdfUrl.value = ''
  try {
    const res = await callGas<{ ok: boolean; app_id: string; pdf_url: string }>('submitSubsidyApp', form)
    msg.value = `申請已送出（案號：${res.app_id}）！申請單 PDF 保存 180 天，請盡速下載列印。`
    lastPdfUrl.value = res.pdf_url
    form.title = ''
    form.event_date = ''
    form.budget_items = [{ name: '', unit_price: 0, qty: 1, note: '' }]
    await loadList()
  } catch (e: any) {
    err.value = e.message
  } finally {
    submitting.value = false
  }
}

watch(isClub, (v) => { if (v) loadList() }, { immediate: true })
</script>
