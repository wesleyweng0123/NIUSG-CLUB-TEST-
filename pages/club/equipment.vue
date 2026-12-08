<template>
  <div>
    <div class="page-header">
      <h1>社團器材借用</h1>
      <p>即時查詢社務部器材庫存區間、預約借用與檢視歷史紀錄。</p>
    </div>

    <div v-if="!isClub" class="alert alert-info">
      <template v-if="isAdmin">
        您目前以「<strong>社務部管理員</strong>」身分登入，審核器材借用或調整庫存請前往管理後台：
        <div style="margin-top: 10px;">
          <NuxtLink to="/admin" class="btn btn-sm">前往 /admin 管理後台 →</NuxtLink>
        </div>
      </template>
      <template v-else>
        請先使用已登記於白名單的社團 Google 帳號登入後使用器材查詢與預約功能。
      </template>
    </div>

    <template v-else>
      <section class="card">
        <h2 style="margin-top: 0;">1. 查詢指定日期區間可借數量</h2>
        <div style="display: flex; gap: 12px; align-items: end; flex-wrap: wrap;">
          <div class="form-group" style="margin: 0; flex: 1 1 160px; min-width: 0;">
            <label>借出日期</label>
            <input v-model="query.startDate" type="date" />
          </div>
          <div class="form-group" style="margin: 0; flex: 1 1 160px; min-width: 0;">
            <label>預計歸還日期</label>
            <input v-model="query.endDate" type="date" />
          </div>
          <button class="btn" @click="checkAvailability" :disabled="checking">
            <AppIcon name="search" :size="15" />
            <span>{{ checking ? '查詢中...' : '即時查詢庫存' }}</span>
          </button>
        </div>

        <div v-if="inventory.length > 0" class="table-wrap" style="margin-top: 16px;">
          <table>
            <thead>
              <tr>
                <th>器材名稱</th>
                <th>總庫存</th>
                <th>已暫扣／借出（含逾期未還）</th>
                <th>剩餘可借</th>
                <th>備註</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="eq in inventory" :key="eq.equip_id">
                <td><strong>{{ eq.name }}</strong></td>
                <td>{{ eq.total_qty }}</td>
                <td>{{ eq.used_qty }} <span v-if="eq.overdue_held_qty > 0" class="badge badge-red">含逾期 {{ eq.overdue_held_qty }}</span></td>
                <td>
                  <span class="badge" :class="eq.available_qty > 0 ? 'badge-green' : 'badge-red'">
                    {{ eq.available_qty }}
                  </span>
                </td>
                <td>{{ eq.note }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <h2 style="margin-top: 0;">2. 提交器材借用預約（送出即暫扣庫存）</h2>
        <div v-if="msg" class="alert alert-success">{{ msg }}</div>
        <div v-if="err" class="alert alert-error">{{ err }}</div>

        <form @submit.prevent="submitLoan">
          <div class="grid-2">
            <div class="form-group">
              <label>選擇器材 *</label>
              <select v-model="loanForm.equip_id" required>
                <option value="">請選擇器材</option>
                <option v-for="eq in inventory" :key="eq.equip_id" :value="eq.equip_id">
                  {{ eq.name }}（剩餘可借：{{ eq.available_qty }}）
                </option>
              </select>
            </div>
            <div class="form-group">
              <label>借用數量 *</label>
              <input v-model.number="loanForm.qty" type="number" min="1" required />
            </div>
          </div>
          <div class="form-group">
            <label>借用用途 *</label>
            <input v-model="loanForm.purpose" type="text" required placeholder="例如：社博攤位使用" />
          </div>
          <button class="btn" type="submit" :disabled="submitting">
            {{ submitting ? '排隊鎖定並送出中...' : '送出借用預約' }}
          </button>
          <div v-if="submitting" style="font-size: 0.85rem; color: var(--muted); margin-top: 6px;">
            系統正在檢查庫存鎖定並寄發通知（約 3 至 8 秒），請勿重複點擊。
          </div>
        </form>
      </section>

      <section class="card">
        <h2 style="margin-top: 0;">3. 本社團借用預約狀態</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>單號</th>
                <th>器材</th>
                <th>數量</th>
                <th>借出 ～ 預計歸還</th>
                <th>狀態</th>
                <th>備註</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="myLoans.length === 0">
                <td colspan="6" style="color: var(--muted);">尚無借用紀錄</td>
              </tr>
              <tr v-for="l in myLoans" :key="l.loan_id">
                <td>{{ l.loan_id }}</td>
                <td>{{ l.equip_name }}</td>
                <td>{{ l.qty }}</td>
                <td>{{ String(l.borrow_date).slice(0, 10) }} ~ {{ String(l.return_date).slice(0, 10) }}</td>
                <td>
                  <span class="badge" :class="l.display_status === '逾期未還' ? 'badge-red' : 'badge-blue'">
                    {{ l.display_status }}
                  </span>
                </td>
                <td>{{ l.admin_note || '-' }}</td>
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

const today = new Date().toISOString().slice(0, 10)
const query = reactive({ startDate: today, endDate: today })
const inventory = ref<any[]>([])
const myLoans = ref<any[]>([])
const checking = ref(false)
const submitting = ref(false)
const msg = ref('')
const err = ref('')

const loanForm = reactive({ equip_id: '', qty: 1, purpose: '' })

async function checkAvailability() {
  checking.value = true
  try {
    const res = await callGas<{ ok: boolean; items: any[] }>('queryEquipmentAvailability', query)
    inventory.value = res.items || []
  } catch (e: any) {
    err.value = e.message
  } finally {
    checking.value = false
  }
}

async function loadLoans() {
  try {
    const res = await callGas<{ ok: boolean; items: any[] }>('listMyLoans')
    myLoans.value = res.items || []
  } catch {}
}

async function submitLoan() {
  submitting.value = true
  msg.value = ''
  err.value = ''
  try {
    const res = await callGas<{ ok: boolean; loan_id: string; message: string }>('submitEquipmentLoan', {
      ...loanForm,
      borrow_date: query.startDate,
      return_date: query.endDate
    })
    msg.value = `${res.message}（單號：${res.loan_id}）`
    loanForm.purpose = ''
    await Promise.all([checkAvailability(), loadLoans()])
  } catch (e: any) {
    err.value = e.message
  } finally {
    submitting.value = false
  }
}

watch(isClub, async (v) => {
  if (v) {
    await Promise.all([checkAvailability(), loadLoans()])
  }
}, { immediate: true })
</script>
