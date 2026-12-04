<template>
  <div>
    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 16px;">
      <h1 style="margin: 0;">🛡️ 社務部管理後台 (/admin)</h1>
      <div v-if="isAdmin" style="display: flex; gap: 8px;">
        <button class="btn btn-outline btn-sm" @click="loadDashboard">🔄 重新整理</button>
        <button class="btn btn-success btn-sm" @click="syncNotion" :disabled="syncing">
          {{ syncing ? '同步中...' : '📢 立即同步發布 Notion 公告' }}
        </button>
      </div>
    </div>

    <div v-if="toast" class="alert alert-info">{{ toast }}</div>

    <div v-if="!isAdmin" class="alert alert-error">
      權限不足：本頁面僅限 <code>Admin_Whitelist</code> 中的社務部幹部登入使用。
    </div>

    <template v-else>
      <div class="tabs">
        <button class="tab-btn" :class="{ active: tab === 'accounts' }" @click="tab = 'accounts'">帳號申請 ({{ data.accountRequests.length }})</button>
        <button class="tab-btn" :class="{ active: tab === 'subsidies' }" @click="tab = 'subsidies'">補助經費 ({{ data.subsidies.length }})</button>
        <button class="tab-btn" :class="{ active: tab === 'loans' }" @click="tab = 'loans'">器材借用 ({{ data.loans.length }})</button>
        <button class="tab-btn" :class="{ active: tab === 'consults' }" @click="tab = 'consults'">諮詢預約 ({{ data.consultations.length }})</button>
      </div>

      <!-- 帳號申請審核 -->
      <section v-if="tab === 'accounts'" class="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>申請編號</th>
              <th>社團名稱</th>
              <th>申請綁定 Email</th>
              <th>申請人</th>
              <th>狀態</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in data.accountRequests" :key="r.req_id">
              <td>{{ r.req_id }}</td>
              <td>{{ r.club_name }}</td>
              <td><code>{{ r.email }}</code></td>
              <td>{{ r.applicant }}</td>
              <td><span class="badge badge-blue">{{ r.status }}</span></td>
              <td style="display: flex; gap: 6px;">
                <button v-if="r.status === 'pending'" class="btn btn-success btn-sm" @click="reviewAccount(r.req_id, 'approved')">核准</button>
                <button v-if="r.status === 'pending'" class="btn btn-danger btn-sm" @click="reviewAccount(r.req_id, 'rejected')">駁回</button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- 補助經費管理 -->
      <section v-if="tab === 'subsidies'" class="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>案號 / 社團</th>
              <th>活動 / 金額</th>
              <th>申請審核</th>
              <th>核銷狀態</th>
              <th>結案</th>
              <th>PDF</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in data.subsidies" :key="s.app_id">
              <td><strong>{{ s.club_name }}</strong><br /><small>{{ s.app_id }}</small></td>
              <td>{{ s.title }}<br /><strong>${{ s.total_amount }}</strong></td>
              <td>
                <select :value="s.apply_status" @change="updateSubsidy(s.app_id, { apply_status: ($event.target as HTMLSelectElement).value })">
                  <option>待審核</option><option>補件</option><option>核准</option><option>駁回</option>
                </select>
              </td>
              <td>
                <select :value="s.reimburse_status" @change="updateSubsidy(s.app_id, { reimburse_status: ($event.target as HTMLSelectElement).value })">
                  <option>未核銷</option><option>核銷審查中</option><option>已核銷</option>
                </select>
              </td>
              <td>
                <select :value="s.is_closed" @change="updateSubsidy(s.app_id, { is_closed: ($event.target as HTMLSelectElement).value })">
                  <option>未結案</option><option>已結案</option>
                </select>
              </td>
              <td><a v-if="s.pdf_url" :href="s.pdf_url" target="_blank">檢視</a></td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- 器材借用管理 -->
      <section v-if="tab === 'loans'" class="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>單號 / 社團</th>
              <th>器材 / 數量</th>
              <th>日期區間</th>
              <th>顯示狀態</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="l in data.loans" :key="l.loan_id">
              <td><strong>{{ l.club_name }}</strong><br /><small>{{ l.loan_id }}</small></td>
              <td>{{ l.equip_name }} x {{ l.qty }}</td>
              <td>{{ String(l.borrow_date).slice(0, 10) }} ~ {{ String(l.return_date).slice(0, 10) }}</td>
              <td><span class="badge" :class="l.display_status === '逾期未還' ? 'badge-red' : 'badge-blue'">{{ l.display_status }}</span></td>
              <td style="display: flex; gap: 6px; flex-wrap: wrap;">
                <button v-if="l.status === 'pending'" class="btn btn-success btn-sm" @click="reviewLoan(l.loan_id, 'approved')">核准</button>
                <button v-if="l.status === 'pending'" class="btn btn-danger btn-sm" @click="reviewLoan(l.loan_id, 'rejected')">駁回</button>
                <button v-if="l.status === 'approved'" class="btn btn-sm" @click="reviewLoan(l.loan_id, 'returned')">標記已歸還</button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- 諮詢預約管理（寫入共用日曆） -->
      <section v-if="tab === 'consults'" class="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>序號 / 類型</th>
              <th>申請單位 / 事由</th>
              <th>挑選志願時段並核准（寫入共用日曆）</th>
              <th>狀態</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in data.consultations" :key="c.consult_id">
              <td>#{{ c.queue_no }}<br /><span class="badge">{{ c.type === 'admin' ? '行政諮詢' : '創社諮詢' }}</span></td>
              <td><strong>{{ c.club_or_name }}</strong><br /><small>{{ c.topic }}</small></td>
              <td>
                <div v-if="c.status === '待確認'" style="display: flex; flex-direction: column; gap: 4px;">
                  <button
                    v-for="slot in [c.slot_1, c.slot_2, c.slot_3, c.slot_4, c.slot_5].filter(Boolean)"
                    :key="slot"
                    class="btn btn-outline btn-sm"
                    @click="confirmConsult(c.consult_id, slot)"
                  >
                    核准：{{ slot }}
                  </button>
                </div>
                <div v-else>{{ c.confirmed_slot || '-' }}</div>
              </td>
              <td><span class="badge badge-green">{{ c.status }}</span></td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
const { isAdmin } = useAuth()
const { callGas } = useGasApi()

const tab = ref<'accounts' | 'subsidies' | 'loans' | 'consults'>('accounts')
const toast = ref('')
const syncing = ref(false)
const data = reactive<any>({
  accountRequests: [],
  subsidies: [],
  inventory: [],
  loans: [],
  consultations: []
})

async function loadDashboard() {
  if (!isAdmin.value) return
  const res = await callGas<any>('adminGetDashboard')
  Object.assign(data, res)
}

async function reviewAccount(req_id: string, decision: string) {
  await callGas('adminReviewAccountRequest', { req_id, decision })
  toast.value = `帳號申請 ${req_id} 已更新為 ${decision}`
  await loadDashboard()
}

async function updateSubsidy(app_id: string, patch: Record<string, string>) {
  await callGas('adminUpdateSubsidyStatus', { app_id, ...patch })
  toast.value = `補助案件 ${app_id} 狀態已更新並寄發通知信`
  await loadDashboard()
}

async function reviewLoan(loan_id: string, status: string) {
  await callGas('adminReviewLoan', { loan_id, status })
  toast.value = `器材借用 ${loan_id} 已更新為 ${status}`
  await loadDashboard()
}

async function confirmConsult(consult_id: string, confirmed_slot: string) {
  await callGas('adminConfirmConsultation', { consult_id, confirmed_slot, status: '已確認' })
  toast.value = `諮詢預約 ${consult_id} 已確認（${confirmed_slot}）並寫入共用日曆！`
  await loadDashboard()
}

async function syncNotion() {
  syncing.value = true
  try {
    const res = await callGas<{ ok: boolean; message: string }>('adminTriggerNotionSync')
    toast.value = res.message
  } finally {
    syncing.value = false
  }
}

watch(isAdmin, (v) => { if (v) loadDashboard() }, { immediate: true })
</script>
