<template>
  <div>
    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 16px;">
      <h1 style="margin: 0;">🛡️ 社務部管理後台 (/admin)</h1>
      <div v-if="isAdmin" style="display: flex; gap: 8px; flex-wrap: wrap;">
        <button class="btn btn-outline btn-sm" @click="loadDashboard">🔄 重新整理</button>
        <button class="btn btn-outline btn-sm" @click="tab = 'guide'">📖 內容與 Notion 修改說明</button>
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
        <button class="tab-btn" :class="{ active: tab === 'clubs' }" @click="tab = 'clubs'">社團與活動管理 ({{ data.clubs.length }}/{{ data.clubEvents.length }})</button>
        <button class="tab-btn" :class="{ active: tab === 'guide' }" @click="tab = 'guide'">📖 Notion 與內容維護指南</button>
      </div>

      <!-- 1. 帳號申請審核 -->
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
            <tr v-if="data.accountRequests.length === 0">
              <td colspan="6" style="color: var(--muted);">尚無帳號申請紀錄</td>
            </tr>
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

      <!-- 2. 補助經費管理 -->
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
            <tr v-if="data.subsidies.length === 0">
              <td colspan="6" style="color: var(--muted);">尚無補助申請案件</td>
            </tr>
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

      <!-- 3. 器材借用與庫存管理 -->
      <div v-if="tab === 'loans'">
        <section class="card table-wrap">
          <h2 style="margin-top: 0;">器材借用預約審核</h2>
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
              <tr v-if="data.loans.length === 0">
                <td colspan="5" style="color: var(--muted);">尚無借用申請</td>
              </tr>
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

        <section class="card">
          <h2 style="margin-top: 0;">器材總庫存管理</h2>
          <div class="table-wrap" style="margin-bottom: 16px;">
            <table>
              <thead>
                <tr>
                  <th>編號</th>
                  <th>器材名稱</th>
                  <th>總數量</th>
                  <th>備註</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="eq in data.inventory" :key="eq.equip_id">
                  <td>{{ eq.equip_id }}</td>
                  <td><input v-model="eq.name" type="text" /></td>
                  <td style="width: 110px;"><input v-model.number="eq.total_qty" type="number" min="0" /></td>
                  <td><input v-model="eq.note" type="text" /></td>
                  <td><button class="btn btn-sm" @click="saveEquipment(eq)">儲存</button></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div style="border-top: 1px solid var(--border); padding-top: 14px;">
            <strong>新增器材項目</strong>
            <div style="display: grid; grid-template-columns: 1.5fr 0.8fr 1.5fr auto; gap: 8px; margin-top: 8px;">
              <input v-model="newEquip.name" type="text" placeholder="器材名稱（例如：折疊椅）" />
              <input v-model.number="newEquip.total_qty" type="number" min="1" placeholder="數量" />
              <input v-model="newEquip.note" type="text" placeholder="備註" />
              <button class="btn btn-success btn-sm" @click="addEquipment">+ 新增器材</button>
            </div>
          </div>
        </section>
      </div>

      <!-- 4. 諮詢預約與公告管理 -->
      <div v-if="tab === 'consults'">
        <section class="card">
          <h2 style="margin-top: 0;">📢 諮詢預約頁面公告管理</h2>
          <p style="font-size: 0.88rem; color: var(--muted); margin-top: 0;">
            此處文字會即時顯示於「諮詢預約系統（/consultation）」頁面頂部（留空則不顯示公告框）。
          </p>
          <div class="form-group">
            <textarea v-model="noticeDraft" rows="3" placeholder="例如：本週三社務部值班調整為 14:00 起開放諮詢，請大家留意預約時段。"></textarea>
          </div>
          <button class="btn btn-sm" @click="saveConsultationNotice" :disabled="savingNotice">
            {{ savingNotice ? '儲存中...' : '儲存諮詢頁公告' }}
          </button>
        </section>

        <section class="card table-wrap">
          <h2 style="margin-top: 0;">預約申請處理（實際排定為 1 小時／次）</h2>
          <table>
            <thead>
              <tr>
                <th>序號 / 類型</th>
                <th>申請單位 / 事由</th>
                <th>志願時段（拆分為 1 小時供核准並寫入共用日曆）</th>
                <th>狀態</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="data.consultations.length === 0">
                <td colspan="4" style="color: var(--muted);">尚無諮詢預約</td>
              </tr>
              <tr v-for="c in data.consultations" :key="c.consult_id">
                <td>#{{ c.queue_no }}<br /><span class="badge">{{ c.type === 'admin' ? '行政諮詢' : '創社諮詢' }}</span></td>
                <td>
                  <strong>{{ c.club_or_name }}</strong><br />
                  <small>{{ c.topic }}</small><br />
                  <small style="color: var(--muted);">Email: {{ c.email }}</small>
                </td>
                <td>
                  <div v-if="c.status === '待確認'" style="display: flex; flex-direction: column; gap: 8px;">
                    <div style="font-size: 0.82rem; color: var(--muted);">
                      原始志願：{{ [c.slot_1, c.slot_2, c.slot_3, c.slot_4, c.slot_5].filter(Boolean).join(' ｜ ') }}
                    </div>
                    <div style="display: flex; gap: 6px; flex-wrap: wrap; align-items: center;">
                      <select v-model="selectedOneHourSlot[c.consult_id]" style="max-width: 280px;">
                        <option value="">請挑選實際 1 小時諮詢時段</option>
                        <option v-for="opt in expandHourlyOptions(c)" :key="opt" :value="opt">{{ opt }}</option>
                      </select>
                      <button
                        class="btn btn-success btn-sm"
                        :disabled="!selectedOneHourSlot[c.consult_id]"
                        @click="confirmConsult(c.consult_id, selectedOneHourSlot[c.consult_id])"
                      >
                        核准並寫入日曆
                      </button>
                      <button class="btn btn-danger btn-sm" @click="rejectConsult(c.consult_id)">婉拒</button>
                    </div>
                  </div>
                  <div v-else>{{ c.confirmed_slot || '-' }}</div>
                </td>
                <td><span class="badge badge-green">{{ c.status }}</span></td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      <!-- 5. 社團與活動管理（管理員專用：管理而非新增） -->
      <div v-if="tab === 'clubs'">
        <section class="card">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
            <div>
              <h2 style="margin: 0;">全校社團資料與白名單管理</h2>
              <p style="margin: 4px 0 0; font-size: 0.88rem; color: var(--muted);">
                管理員可協助修正社團簡介、分類或停用違規／交接中之社團帳號；修改後請點擊右側按鈕更新公開網站。
              </p>
            </div>
            <button class="btn btn-success btn-sm" @click="deployClubChanges">🚀 更新公開網站（社團／活動）</button>
          </div>

          <div class="table-wrap" style="margin-top: 14px;">
            <table>
              <thead>
                <tr>
                  <th>社團編號 / 名稱</th>
                  <th>分類</th>
                  <th>綁定帳號（狀態）</th>
                  <th>社團簡介</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="data.clubs.length === 0">
                  <td colspan="5" style="color: var(--muted);">尚無已建檔社團（核准帳號申請後會自動建檔）</td>
                </tr>
                <tr v-for="cl in data.clubs" :key="cl.club_id">
                  <td><strong>{{ cl.club_id }}</strong><br /><input v-model="cl.club_name" type="text" /></td>
                  <td style="width: 120px;">
                    <select v-model="cl.category">
                      <option value="未分類">未分類</option>
                      <option value="學術性">學術性</option>
                      <option value="康樂性">康樂性</option>
                      <option value="服務性">服務性</option>
                      <option value="體育性">體育性</option>
                      <option value="自治性">自治性</option>
                      <option value="綜合性">綜合性</option>
                    </select>
                  </td>
                  <td>
                    <small>{{ getClubWhitelistInfo(cl.club_id).masked_email || '未綁定' }}</small><br />
                    <select v-model="clubWhitelistStatus[cl.club_id]" style="margin-top: 4px;">
                      <option value="active">active（啟用）</option>
                      <option value="inactive">inactive（停用）</option>
                    </select>
                  </td>
                  <td><textarea v-model="cl.intro" rows="2"></textarea></td>
                  <td><button class="btn btn-sm" @click="saveClubAdmin(cl)">儲存</button></td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="card table-wrap">
          <h2 style="margin-top: 0;">全校社團活動管理（編輯／下架）</h2>
          <table>
            <thead>
              <tr>
                <th>社團 / 活動編號</th>
                <th>活動標題</th>
                <th>日期 / 地點</th>
                <th>活動說明</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="data.clubEvents.length === 0">
                <td colspan="5" style="color: var(--muted);">目前尚無社團發布活動</td>
              </tr>
              <tr v-for="ev in data.clubEvents" :key="ev.event_id">
                <td><strong>{{ ev.club_name }}</strong><br /><small>{{ ev.event_id }}</small></td>
                <td><input v-model="ev.title" type="text" /></td>
                <td>
                  <input v-model="ev.event_date" type="date" style="margin-bottom: 4px;" />
                  <input v-model="ev.location" type="text" placeholder="地點" />
                </td>
                <td><textarea v-model="ev.desc" rows="2"></textarea></td>
                <td style="display: flex; flex-direction: column; gap: 6px;">
                  <button class="btn btn-sm" @click="saveClubEventAdmin(ev)">儲存修改</button>
                  <button class="btn btn-danger btn-sm" @click="deleteClubEventAdmin(ev.event_id)">刪除活動</button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      <!-- 6. Notion 與內容維護指南 -->
      <section v-if="tab === 'guide'" class="card">
        <h2 style="margin-top: 0;">📖 網站內容維護與 Notion 操作指南</h2>
        <p style="color: var(--muted);">
          為兼顧系統效能（避開 Apps Script 30 並發與試算表儲存限制）與換屆交接便利性，全站不同區塊的資料維護位置如下：
        </p>

        <div class="table-wrap" style="margin-bottom: 20px;">
          <table>
            <thead>
              <tr>
                <th>網站區塊 / 資料項目</th>
                <th>在哪裡修改</th>
                <th>修改方式與生效時間</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>首頁最新系統公告<br />公告與核銷頁面（/announcements）<br />補助經費核銷流程說明</strong></td>
                <td><span class="badge badge-blue">Notion 資料庫</span></td>
                <td>
                  至 Notion「社務部系統公告資料庫」新增或編輯文章，將「狀態」設為 <strong>已發布</strong> 後，回本後台點擊右上角 <strong>「📢 立即同步發布 Notion 公告」</strong>（約 1～2 分鐘後更新上線；系統每 2 小時亦會自動同步一次）。
                </td>
              </tr>
              <tr>
                <td><strong>公開文件公布欄（/bulletin）</strong></td>
                <td><span class="badge badge-green">Google Drive</span></td>
                <td>直接將法規 PDF、會議紀錄或範本上傳至「<code>01_公布欄公開資料夾</code>」，<strong>上傳即自動生效</strong>，免重建網站。</td>
              </tr>
              <tr>
                <td><strong>諮詢預約頁面公告（/consultation）</strong></td>
                <td><span class="badge">本後台「諮詢預約」分頁</span></td>
                <td>於上方「諮詢預約頁面公告管理」編輯儲存後，<strong>即時生效</strong>。</td>
              </tr>
              <tr>
                <td><strong>社團資料與活動下架／修正<br />器材總庫存增減</strong></td>
                <td><span class="badge">本後台對應分頁</span></td>
                <td>直接於「社團與活動管理」或「器材借用」分頁修改。社團／活動修改後按「更新公開網站」即同步至前台。</td>
              </tr>
              <tr>
                <td><strong>社務部管理員名單</strong></td>
                <td><span class="badge">Google 試算表</span></td>
                <td>打開資料庫試算表中的 <code>Admin_Whitelist</code> 分頁，新增或刪除幹部 Email 即可生效。</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="alert alert-info">
          <strong>🔗 快速開啟維護入口：</strong>
          <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-top: 10px;">
            <a
              href="https://www.notion.so/42c39d98e883812b824ee2f88e9a9fd5"
              target="_blank"
              rel="noopener"
              class="btn btn-sm"
            >
              開啟 Notion 社務部系統公告資料庫 ↗
            </a>
            <a
              v-if="data.bulletinFolderId"
              :href="`https://drive.google.com/drive/folders/${data.bulletinFolderId}`"
              target="_blank"
              rel="noopener"
              class="btn btn-outline btn-sm"
            >
              開啟 Google Drive 公開公布欄資料夾 ↗
            </a>
          </div>
        </div>

        <h3>Notion 公告撰寫欄位說明</h3>
        <ul>
          <li><strong>標題</strong>：公告主旨（顯示於首頁與公告頁）。</li>
          <li><strong>分類</strong>：可選「<code>系統公告</code>」、「<code>核銷說明</code>」、「<code>活動資訊</code>」、「<code>器材規範</code>」、「<code>一般公告</code>」。</li>
          <li><strong>狀態</strong>：須設為「<code>已發布</code>」才會同步上線；設為「<code>草稿</code>」或「<code>已封存</code>」則會從前台隱藏。</li>
          <li><strong>置頂 / 排序權重</strong>：勾選「置頂」會排在最前面；「排序權重」數字越大越靠前。</li>
          <li><strong>發布日期 / 摘要 / 外部連結</strong>：摘要若留空，系統會自動擷取內文前 90 字；頁面內文支援標題、條列、重點框（Callout）與直接貼圖（會自動轉存為站內圖片，永不破圖）。</li>
        </ul>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
const { isAdmin } = useAuth()
const { callGas } = useGasApi()

const tab = ref<'accounts' | 'subsidies' | 'loans' | 'consults' | 'clubs' | 'guide'>('accounts')
const toast = ref('')
const syncing = ref(false)
const savingNotice = ref(false)
const noticeDraft = ref('')
const selectedOneHourSlot = reactive<Record<string, string>>({})
const clubWhitelistStatus = reactive<Record<string, string>>({})
const newEquip = reactive({ name: '', total_qty: 1, note: '' })

const data = reactive<any>({
  accountRequests: [],
  subsidies: [],
  inventory: [],
  loans: [],
  consultations: [],
  whitelist: [],
  clubs: [],
  clubEvents: [],
  consultationNotice: '',
  bulletinFolderId: ''
})

async function loadDashboard() {
  if (!isAdmin.value) return
  const res = await callGas<any>('adminGetDashboard')
  Object.assign(data, res)
  noticeDraft.value = res.consultationNotice || ''
  ;(res.clubs || []).forEach((cl: any) => {
    const wl = (res.whitelist || []).find((w: any) => w.club_id === cl.club_id && String(w.status).toLowerCase() === 'active')
    clubWhitelistStatus[cl.club_id] = wl ? 'active' : 'inactive'
  })
}

function getClubWhitelistInfo(clubId: string) {
  const rows = (data.whitelist || []).filter((w: any) => w.club_id === clubId)
  return rows.find((w: any) => String(w.status).toLowerCase() === 'active') || rows[rows.length - 1] || {}
}

function expandHourlyOptions(consult: any): string[] {
  const rawSlots = [consult.slot_1, consult.slot_2, consult.slot_3, consult.slot_4, consult.slot_5].filter(Boolean)
  const options: string[] = []
  rawSlots.forEach((slotStr: string) => {
    const m = String(slotStr).match(/(\d{4}-\d{2}-\d{2}(?:\s*\([^)]+\))?)\s*(\d{2}):00\s*[~-]\s*(\d{2}):00/)
    if (!m) {
      options.push(slotStr)
      return
    }
    const prefix = m[1].trim()
    const startH = Number(m[2])
    const endH = Number(m[3])
    if (endH <= startH) {
      options.push(slotStr)
      return
    }
    for (let h = startH; h < endH; h++) {
      const s = `${String(h).padStart(2, '0')}:00`
      const e = `${String(h + 1).padStart(2, '0')}:00`
      const item = `${prefix} ${s}~${e}`
      if (!options.includes(item)) options.push(item)
    }
  })
  return options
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

async function saveEquipment(eq: any) {
  await callGas('adminSaveEquipment', eq)
  toast.value = `器材「${eq.name}」庫存已更新`
  await loadDashboard()
}

async function addEquipment() {
  if (!newEquip.name) return
  await callGas('adminSaveEquipment', newEquip)
  toast.value = `已新增器材「${newEquip.name}」`
  Object.assign(newEquip, { name: '', total_qty: 1, note: '' })
  await loadDashboard()
}

async function saveConsultationNotice() {
  savingNotice.value = true
  try {
    await callGas('adminUpdateSettings', { consultation_notice: noticeDraft.value })
    toast.value = '諮詢預約頁面公告已更新並即時生效！'
  } finally {
    savingNotice.value = false
  }
}

async function confirmConsult(consult_id: string, confirmed_slot: string) {
  await callGas('adminConfirmConsultation', { consult_id, confirmed_slot, status: '已確認' })
  toast.value = `諮詢預約 ${consult_id} 已確認為「${confirmed_slot}」並寫入共用日曆！`
  await loadDashboard()
}

async function rejectConsult(consult_id: string) {
  if (!confirm('確定婉拒此諮詢預約？')) return
  await callGas('adminConfirmConsultation', { consult_id, confirmed_slot: '', status: '已婉拒' })
  toast.value = `諮詢預約 ${consult_id} 已更新為「已婉拒」並寄發通知信`
  await loadDashboard()
}

async function saveClubAdmin(cl: any) {
  await callGas('adminUpdateClub', {
    club_id: cl.club_id,
    club_name: cl.club_name,
    category: cl.category,
    intro: cl.intro,
    whitelist_status: clubWhitelistStatus[cl.club_id]
  })
  toast.value = `社團「${cl.club_name}」資料已更新`
  await loadDashboard()
}

async function saveClubEventAdmin(ev: any) {
  await callGas('adminUpdateClubEvent', {
    event_id: ev.event_id,
    title: ev.title,
    event_date: ev.event_date,
    location: ev.location,
    desc: ev.desc
  })
  toast.value = `活動「${ev.title}」已更新`
  await loadDashboard()
}

async function deleteClubEventAdmin(event_id: string) {
  if (!confirm('確定刪除／下架此社團活動？')) return
  await callGas('adminDeleteClubEvent', { event_id })
  toast.value = `活動 ${event_id} 已刪除`
  await loadDashboard()
}

async function deployClubChanges() {
  const res = await callGas<{ ok: boolean; message: string }>('adminTriggerSiteDeploy')
  toast.value = res.message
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
