<template>
  <div class="membership-page">
    <div class="page-header" style="display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 14px;">
      <div>
        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px; flex-wrap: wrap;">
          <span class="badge badge-blue">{{ membershipTerm }}</span>
          <span style="font-size: 0.78rem; color: var(--muted); letter-spacing: 0.04em;">NIU STUDENT ASSOCIATION</span>
        </div>
        <h1 style="margin: 0;">會費繳納與宜大卡領取狀態查詢</h1>
        <p style="margin: 6px 0 0;">登入學校 Google 帳號，快速查詢本人的會費與宜大卡狀態。</p>
      </div>

      <div class="view-switcher" role="tablist" aria-label="查詢與管理切換">
        <button
          type="button"
          class="switch-btn"
          :class="{ active: activeTab === 'student' }"
          @click="activeTab = 'student'"
        >
          會員資格查詢
        </button>
        <button
          type="button"
          class="switch-btn"
          :class="{ active: activeTab === 'admin' }"
          @click="switchToAdminTab"
        >
          幹部管理後台
        </button>
      </div>
    </div>

    <div v-if="toast" class="alert alert-info" style="margin-bottom: 16px;">{{ toast }}</div>

    <!-- ==================== VIEW 1: 學生本人查詢 ==================== -->
    <section v-show="activeTab === 'student'" style="display: grid; gap: 20px;">
      <div class="card">
        <div style="text-align: center; max-width: 560px; margin: 0 auto;">
          <div class="icon-box" style="margin: 0 auto 12px;">
            <AppIcon name="shield" :size="20" />
          </div>
          <h2 style="margin: 0 0 8px; font-size: 1.15rem;">使用學校 Google 帳號驗證查詢</h2>
          <p style="margin: 0; color: var(--muted); font-size: 0.92rem; line-height: 1.7;">
            Google 登入僅用於驗證您的學校身分（<code>@ems.niu.edu.tw</code>），以查詢您本人的會費繳納與宜大卡領取狀態。系統不會儲存密碼，也無法查看他人的資料。
          </p>
        </div>

        <div class="auth-action-bar">
          <div v-if="studentLoading" style="font-size: 0.92rem; color: var(--muted);">
            正在驗證身分並查詢本人資料...
          </div>
          <template v-else>
            <div ref="studentGoogleBtnRef" class="google-btn-slot"></div>
            <button
              v-if="studentResult || studentError"
              type="button"
              class="btn btn-outline btn-sm"
              @click="resetStudentQuery"
            >
              <AppIcon name="refresh" :size="14" />
              <span>清除並切換帳號重新查詢</span>
            </button>
          </template>
        </div>

        <div v-if="studentError" class="alert alert-error" style="margin: 14px 0 0;">
          {{ studentError }}
        </div>
      </div>

      <!-- 查詢結果卡片 -->
      <div v-if="studentResult" class="card result-card">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px; margin-bottom: 16px;">
          <div>
            <div style="font-size: 0.8rem; color: var(--muted); margin-bottom: 4px;">
              已驗證學校帳號：<code>{{ studentResult.email }}</code>
            </div>
            <h2 style="margin: 0; font-size: 1.25rem;">
              學號：<span class="mono">{{ studentResult.student_id }}</span>
            </h2>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <span v-if="studentResult.found" class="badge badge-green">{{ membershipTerm }}已繳費會員</span>
            <span v-else class="badge badge-yellow">查無繳費紀錄</span>
            <span
              v-if="studentResult.found && studentResult.record?.card_issued === 1"
              class="badge badge-blue"
            >
              已領取宜大卡
            </span>
            <span
              v-else-if="studentResult.found"
              class="badge badge-yellow"
            >
              尚未領取宜大卡
            </span>
          </div>
        </div>

        <template v-if="studentResult.found && studentResult.record">
          <div class="detail-grid">
            <div class="detail-item">
              <div class="detail-label">學號</div>
              <div class="detail-value mono">{{ studentResult.record.student_id }}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">姓名</div>
              <div class="detail-value">{{ studentResult.record.name }}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">系所／年級</div>
              <div class="detail-value">
                {{ [studentResult.record.dept, studentResult.record.grade].filter(Boolean).join(' ') || '—' }}
              </div>
            </div>
            <div class="detail-item">
              <div class="detail-label">宜大卡狀態</div>
              <div class="detail-value">
                {{ studentResult.record.card_issued === 1 ? '已領取宜大卡' : '尚未領取宜大卡' }}
              </div>
            </div>
          </div>

          <div
            class="alert"
            :class="studentResult.record.card_issued === 1 ? 'alert-success' : 'alert-info'"
            style="margin: 16px 0 0;"
          >
            <template v-if="studentResult.record.card_issued === 1">
              您已完成 {{ membershipTerm }}學生會費繳納，並已領取宜大卡。
            </template>
            <template v-else>
              您已具備 {{ membershipTerm }}會員資格，但尚未領取宜大卡。請攜帶<strong>學生證</strong>至學生活動中心學生會辦公室領取。
            </template>
          </div>
        </template>

        <template v-else>
          <div class="alert alert-info" style="margin: 0;">
            目前在 {{ membershipTerm }}學生會已繳費名冊中查無學號 <strong>{{ studentResult.student_id }}</strong> 的紀錄。
            若您已完成繳費，請攜帶<strong>繳費收據或轉帳證明</strong>與<strong>學生證</strong>至學生活動中心學生會辦公室核對補登。
          </div>
        </template>
      </div>

      <!-- 3 欄說明卡片 -->
      <div class="card">
        <div class="guide-grid">
          <div class="guide-col">
            <div class="guide-eyebrow">01 / MEMBERSHIP</div>
            <h3>會費繳納資格確認</h3>
            <p>凡列入 {{ membershipTerm }}學生會已繳費名冊者，皆享有特約商店折扣、活動優先報名及會員專屬權益。</p>
          </div>
          <div class="guide-col">
            <div class="guide-eyebrow">02 / NIU CARD</div>
            <h3>宜大卡領取進度</h3>
            <p>名冊已核發勾選者顯示為「已領取宜大卡」；顯示「尚未領取宜大卡」者請至學生會辦公室出示學生證領取。</p>
          </div>
          <div class="guide-col">
            <div class="guide-eyebrow">03 / VERIFICATION</div>
            <h3>補登與問題洽詢</h3>
            <p>若已完成繳費卻顯示查無紀錄，請攜帶繳費收據或轉帳證明與學生證至學生會辦公室核對。</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== VIEW 2: 幹部管理後台 ==================== -->
    <section v-show="activeTab === 'admin'" style="display: grid; gap: 20px;">
      <div v-if="!isAdmin" class="card" style="text-align: center; padding: 36px 24px;">
        <div class="icon-box" style="margin: 0 auto 12px;">
          <AppIcon name="shield" :size="22" />
        </div>
        <h2 style="margin: 0 0 8px;">學生會幹部管理後台</h2>
        <p style="margin: 0; color: var(--muted); font-size: 0.92rem;">
          本後台與社務部系統共用管理員權限（<code>Admin_Whitelist</code>）。請點擊網站右上角 <strong>「登入」</strong>，使用已授權的管理員 Google 帳號登入後即可管理名冊與發卡核銷。
        </p>
      </div>

      <template v-else>
        <!-- 操作工具列 -->
        <div class="card" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
          <div>
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 4px;">
              <span class="badge badge-blue">{{ membershipTerm }}</span>
              <span style="font-size: 0.82rem; color: var(--muted);" class="tabular">共 {{ adminStats.total }} 筆資料</span>
            </div>
            <h2 style="margin: 0; font-size: 1.1rem;">學生會費與宜大卡發卡核銷後台</h2>
            <div style="display: flex; align-items: center; gap: 6px; margin-top: 8px; flex-wrap: wrap;">
              <label style="font-size: 0.82rem; color: var(--muted);">顯示學期：</label>
              <input
                v-model="termInput"
                type="text"
                maxlength="32"
                placeholder="例如 115學年度 或 115-1"
                style="padding: 5px 10px; border: 1px solid var(--border); border-radius: 6px; font-size: 0.84rem; width: 170px;"
              />
              <button type="button" class="btn btn-outline btn-sm" :disabled="savingTerm" @click="saveMembershipTerm">
                {{ savingTerm ? '儲存中...' : '儲存學期' }}
              </button>
            </div>
          </div>

          <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
            <button type="button" class="btn btn-sm" @click="openAddModal">
              <AppIcon name="plus" :size="14" />
              <span>新增會員</span>
            </button>

            <label class="btn btn-outline btn-sm" style="cursor: pointer; margin: 0;">
              <AppIcon name="upload" :size="14" />
              <span>匯入 CSV</span>
              <input type="file" accept=".csv,text/csv" style="display: none;" @change="handleCsvUpload" />
            </label>

            <button type="button" class="btn btn-outline btn-sm" @click="downloadCsvTemplate">
              <AppIcon name="file-text" :size="14" />
              <span>下載 CSV 範本</span>
            </button>

            <select v-model="importMode" style="width: auto; max-width: 100%; padding: 6px 10px; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); font-size: 0.82rem;">
              <option value="merge">匯入模式：合併更新</option>
              <option value="replace">匯入模式：整批覆蓋</option>
            </select>

            <button type="button" class="btn btn-outline btn-sm" :disabled="adminItems.length === 0" @click="exportMembersCsv">
              <AppIcon name="file-text" :size="14" />
              <span>匯出最新 CSV</span>
            </button>

            <button type="button" class="btn btn-outline btn-sm" :disabled="adminLoading" @click="loadAdminMemberships">
              <AppIcon name="refresh" :size="14" />
              <span>{{ adminLoading ? '載入中...' : '重新整理' }}</span>
            </button>
          </div>
        </div>

        <div v-if="adminError" class="alert alert-error">{{ adminError }}</div>

        <!-- 4 張 KPI 卡片 -->
        <div class="kpi-grid">
          <div class="card kpi-card">
            <div class="kpi-label">已繳費總會員數</div>
            <div class="kpi-value tabular">{{ adminStats.total }} <span>人</span></div>
            <div class="kpi-sub">{{ membershipTerm }}合格已繳費會員</div>
          </div>
          <div class="card kpi-card">
            <div class="kpi-label">已領取宜大卡</div>
            <div class="kpi-value tabular" style="color: #059669;">{{ adminStats.issued }} <span>人</span></div>
            <div class="kpi-sub">已完成核發領取</div>
          </div>
          <div class="card kpi-card">
            <div class="kpi-label">尚未領取</div>
            <div class="kpi-value tabular" style="color: #b45309;">{{ adminStats.pending }} <span>人</span></div>
            <div class="kpi-sub">待攜帶學生證領取</div>
          </div>
          <div class="card kpi-card">
            <div class="kpi-label">發卡完成率</div>
            <div class="kpi-value tabular">{{ issuedRate }}<span>%</span></div>
            <div class="kpi-sub tabular">累計會費：${{ adminStats.totalFee.toLocaleString() }}</div>
          </div>
        </div>

        <!-- 搜尋、篩選與表格 -->
        <div class="card">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 14px;">
            <div style="position: relative; flex: 1 1 220px; min-width: 0; width: 100%; max-width: 420px;">
              <input
                v-model="adminSearch"
                type="text"
                placeholder="搜尋學號、姓名或系所..."
                style="width: 100%; min-width: 0; padding: 8px 12px; border: 1px solid var(--border); border-radius: 6px; font-size: 0.9rem; background: var(--bg); box-sizing: border-box;"
              />
            </div>

            <div style="display: flex; gap: 6px; flex-wrap: wrap;">
              <button
                type="button"
                class="btn btn-sm"
                :class="adminFilter === 'all' ? '' : 'btn-outline'"
                @click="adminFilter = 'all'; adminPage = 1"
              >
                全部 ({{ adminStats.total }})
              </button>
              <button
                type="button"
                class="btn btn-sm"
                :class="adminFilter === 'issued' ? '' : 'btn-outline'"
                @click="adminFilter = 'issued'; adminPage = 1"
              >
                已領取 ({{ adminStats.issued }})
              </button>
              <button
                type="button"
                class="btn btn-sm"
                :class="adminFilter === 'pending' ? '' : 'btn-outline'"
                @click="adminFilter = 'pending'; adminPage = 1"
              >
                尚未領取 ({{ adminStats.pending }})
              </button>
            </div>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>學號</th>
                  <th>姓名</th>
                  <th>系所／年級</th>
                  <th>繳費金額</th>
                  <th>宜大卡狀態</th>
                  <th style="width: 210px; text-align: right;">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="adminLoading && adminItems.length === 0">
                  <td colspan="6" style="text-align: center; color: var(--muted); padding: 28px;">正在載入會員名冊...</td>
                </tr>
                <tr v-else-if="pagedItems.length === 0">
                  <td colspan="6" style="text-align: center; color: var(--muted); padding: 28px;">
                    {{ adminItems.length === 0 ? '目前尚無資料，請點擊上方「匯入 CSV」或「新增會員」。' : '找不到符合篩選條件的會員資料。' }}
                  </td>
                </tr>
                <tr v-for="m in pagedItems" :key="m.student_id">
                  <td class="mono" style="font-weight: 600;">{{ m.student_id }}</td>
                  <td>{{ m.name }}</td>
                  <td style="color: var(--muted);">{{ [m.dept, m.grade].filter(Boolean).join(' ') || '—' }}</td>
                  <td class="tabular">${{ Number(m.fee || 0).toLocaleString() }}</td>
                  <td>
                    <span class="badge" :class="m.card_issued === 1 ? 'badge-green' : 'badge-yellow'">
                      {{ m.card_issued === 1 ? '已領取宜大卡' : '尚未領取' }}
                    </span>
                  </td>
                  <td style="text-align: right; white-space: nowrap;">
                    <div style="display: inline-flex; gap: 6px; flex-wrap: nowrap;">
                      <button
                        type="button"
                        class="btn btn-sm"
                        :class="m.card_issued === 1 ? 'btn-outline' : 'btn-success'"
                        :disabled="!!busyMap[m.student_id]"
                        @click="toggleCard(m)"
                      >
                        {{ m.card_issued === 1 ? '取消領取' : '標記已領' }}
                      </button>
                      <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        title="編輯"
                        @click="openEditModal(m)"
                      >
                        <AppIcon name="edit" :size="13" />
                      </button>
                      <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        style="color: #b91c1c;"
                        title="移除"
                        @click="openRemoveModal(m)"
                      >
                        <AppIcon name="trash" :size="13" />
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- 分頁控制 -->
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-top: 14px; font-size: 0.85rem; color: var(--muted);">
            <div class="tabular">
              顯示第 {{ pageStart }} - {{ pageEnd }} 筆，共 {{ filteredItems.length }} 筆
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <button type="button" class="btn btn-outline btn-sm" :disabled="adminPage <= 1" @click="adminPage--">
                上一頁
              </button>
              <span class="tabular">第</span>
              <input
                v-model.number="pageJumpInput"
                type="number"
                :min="1"
                :max="totalPages"
                style="width: 58px; padding: 4px 6px; border: 1px solid var(--border); border-radius: 6px; text-align: center;"
                @change="jumpToPage"
              />
              <span class="tabular">/ {{ totalPages }} 頁</span>
              <button type="button" class="btn btn-outline btn-sm" :disabled="adminPage >= totalPages" @click="adminPage++">
                下一頁
              </button>
            </div>
          </div>
        </div>
      </template>
    </section>

    <!-- 新增 / 編輯會員 Modal -->
    <div v-if="showMemberModal" class="modal-backdrop" @click.self="showMemberModal = false">
      <div class="modal-box">
        <div class="modal-head">
          <h3>{{ isEditing ? '編輯會員資料' : '新增／更新已繳費會員' }}</h3>
          <button type="button" class="btn-icon" @click="showMemberModal = false">
            <AppIcon name="x" :size="16" />
          </button>
        </div>
        <form class="modal-body" @submit.prevent="submitMemberForm">
          <div class="form-row-2">
            <div class="form-group">
              <label>學號 *</label>
              <input v-model="memberForm.student_id" required :disabled="isEditing" placeholder="例如 B1541099" class="mono" style="text-transform: uppercase;" />
            </div>
            <div class="form-group">
              <label>姓名 *</label>
              <input v-model="memberForm.name" required placeholder="例如 王小明" />
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label>系所</label>
              <input v-model="memberForm.dept" placeholder="例如 電機工程學系" />
            </div>
            <div class="form-group">
              <label>年級</label>
              <select v-model="memberForm.grade">
                <option value="一年級">一年級</option>
                <option value="二年級">二年級</option>
                <option value="三年級">三年級</option>
                <option value="四年級">四年級</option>
                <option value="">未分級</option>
              </select>
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label>繳費金額（僅後台可見）</label>
              <select v-model="feePreset" @change="onFeePresetChange">
                <option value="750">$750</option>
                <option value="375">$375</option>
                <option value="custom">自訂金額</option>
              </select>
              <input v-if="feePreset === 'custom'" v-model.number="memberForm.fee" type="number" min="0" placeholder="輸入金額" style="margin-top: 6px;" />
            </div>
            <div class="form-group">
              <label>宜大卡領取狀態</label>
              <select v-model.number="memberForm.card_issued">
                <option :value="0">尚未領取</option>
                <option :value="1">已領取宜大卡</option>
              </select>
            </div>
          </div>
          <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px;">
            <button type="button" class="btn btn-outline btn-sm" @click="showMemberModal = false">取消</button>
            <button type="submit" class="btn btn-sm" :disabled="savingMember">
              {{ savingMember ? '儲存中...' : '儲存資料' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- 移除確認 Modal -->
    <div v-if="pendingRemove" class="modal-backdrop" @click.self="pendingRemove = null">
      <div class="modal-box" style="max-width: 420px;">
        <div class="modal-head">
          <h3>確認移除會員資格？</h3>
          <button type="button" class="btn-icon" @click="pendingRemove = null">
            <AppIcon name="x" :size="16" />
          </button>
        </div>
        <div class="modal-body">
          <p style="margin: 0 0 16px; color: var(--muted); font-size: 0.92rem; line-height: 1.6;">
            確定要移除 <strong class="mono">{{ pendingRemove.student_id }}</strong>（{{ pendingRemove.name }}）嗎？
            移除後學生查詢將顯示「查無繳費紀錄」。
          </p>
          <div style="display: flex; justify-content: flex-end; gap: 8px;">
            <button type="button" class="btn btn-outline btn-sm" @click="pendingRemove = null">取消</button>
            <button type="button" class="btn btn-sm" style="background: #b91c1c;" :disabled="removing" @click="confirmRemove">
              {{ removing ? '移除中...' : '確認移除' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface MembershipRecord {
  student_id: string
  name: string
  dept: string
  grade: string
  fee?: number
  card_issued: number
  updated_at?: string
}

interface StudentQueryResult {
  ok: boolean
  email: string
  student_id: string
  found: boolean
  record: MembershipRecord | null
}

const config = useRuntimeConfig()
const { callGas } = useGasApi()
const { fetchSiteData } = useStaticData()
const { isAdmin } = useAuth()

const activeTab = ref<'student' | 'admin'>('student')
const toast = ref('')
const membershipTerm = ref('115學年度')
const termInput = ref('115學年度')
const savingTerm = ref(false)

// ==================== 學生查詢狀態（獨立 Google Sign-In） ====================
const studentGoogleBtnRef = ref<HTMLElement | null>(null)
const studentLoading = ref(false)
const studentError = ref('')
const studentResult = ref<StudentQueryResult | null>(null)

function renderStudentGoogleButton() {
  if (!import.meta.client || !studentGoogleBtnRef.value) return
  const tryRender = () => {
    const g = (window as any).google
    if (!g?.accounts?.id) {
      setTimeout(tryRender, 250)
      return
    }
    if (!studentGoogleBtnRef.value) return
    g.accounts.id.initialize({
      client_id: config.public.oauthClientId,
      callback: async (response: { credential: string }) => {
        if (response?.credential) {
          await runStudentQuery(response.credential)
        }
      },
      auto_select: false
    })
    studentGoogleBtnRef.value.innerHTML = ''
    g.accounts.id.renderButton(studentGoogleBtnRef.value, {
      theme: 'outline',
      size: 'large',
      text: 'signin_with',
      shape: 'rectangular',
      locale: 'zh-TW'
    })
  }
  tryRender()
}

async function runStudentQuery(idToken: string) {
  studentLoading.value = true
  studentError.value = ''
  studentResult.value = null
  try {
    const res = await callGas<StudentQueryResult>('queryMyMembershipFee', {}, idToken)
    studentResult.value = res
  } catch (err: any) {
    studentError.value = err?.message || '查詢失敗，請確認您使用 @ems.niu.edu.tw 學校信箱登入。'
  } finally {
    studentLoading.value = false
    nextTick(() => renderStudentGoogleButton())
  }
}

function resetStudentQuery() {
  studentResult.value = null
  studentError.value = ''
  if (import.meta.client) {
    ;(window as any).google?.accounts?.id?.disableAutoSelect?.()
  }
  nextTick(() => renderStudentGoogleButton())
}

// ==================== 幹部管理後台狀態 ====================
const adminItems = ref<MembershipRecord[]>([])
const adminStats = reactive({ total: 0, issued: 0, pending: 0, totalFee: 0 })
const adminLoading = ref(false)
const adminError = ref('')
const adminSearch = ref('')
const adminFilter = ref<'all' | 'issued' | 'pending'>('all')
const adminPage = ref(1)
const pageJumpInput = ref(1)
const PAGE_SIZE = 20
const busyMap = reactive<Record<string, boolean>>({})
const importMode = ref<'merge' | 'replace'>('merge')

const issuedRate = computed(() => {
  if (!adminStats.total) return '0.0'
  return ((adminStats.issued / adminStats.total) * 100).toFixed(1)
})

const filteredItems = computed(() => {
  const q = adminSearch.value.trim().toUpperCase()
  return adminItems.value.filter((m) => {
    if (adminFilter.value === 'issued' && m.card_issued !== 1) return false
    if (adminFilter.value === 'pending' && m.card_issued === 1) return false
    if (!q) return true
    return (
      m.student_id.toUpperCase().includes(q) ||
      m.name.toUpperCase().includes(q) ||
      m.dept.toUpperCase().includes(q)
    )
  })
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredItems.value.length / PAGE_SIZE)))
const pagedItems = computed(() => {
  const start = (adminPage.value - 1) * PAGE_SIZE
  return filteredItems.value.slice(start, start + PAGE_SIZE)
})
const pageStart = computed(() => (filteredItems.value.length === 0 ? 0 : (adminPage.value - 1) * PAGE_SIZE + 1))
const pageEnd = computed(() => Math.min(filteredItems.value.length, adminPage.value * PAGE_SIZE))

watch(adminSearch, () => { adminPage.value = 1 })
watch(adminPage, (v) => { pageJumpInput.value = v })

function jumpToPage() {
  const n = Math.min(totalPages.value, Math.max(1, Number(pageJumpInput.value) || 1))
  adminPage.value = n
  pageJumpInput.value = n
}

function recomputeStats() {
  let issued = 0
  let totalFee = 0
  for (const m of adminItems.value) {
    if (m.card_issued === 1) issued++
    totalFee += Number(m.fee || 0)
  }
  adminStats.total = adminItems.value.length
  adminStats.issued = issued
  adminStats.pending = adminItems.value.length - issued
  adminStats.totalFee = totalFee
}

function showToast(msg: string) {
  toast.value = msg
  setTimeout(() => {
    if (toast.value === msg) toast.value = ''
  }, 4000)
}

async function switchToAdminTab() {
  activeTab.value = 'admin'
  if (isAdmin.value && adminItems.value.length === 0) {
    await loadAdminMemberships()
  }
}

watch(isAdmin, async (val) => {
  if (val && activeTab.value === 'admin') {
    await loadAdminMemberships()
  }
})

async function loadAdminMemberships() {
  if (!isAdmin.value) return
  adminLoading.value = true
  adminError.value = ''
  try {
    const res = await callGas<{ ok: boolean; items: MembershipRecord[]; stats: typeof adminStats; membershipTerm?: string }>('adminListMemberships')
    adminItems.value = Array.isArray(res.items) ? res.items : []
    if (res.membershipTerm) {
      membershipTerm.value = res.membershipTerm
      termInput.value = res.membershipTerm
    }
    recomputeStats()
    if (adminPage.value > totalPages.value) adminPage.value = totalPages.value
  } catch (err: any) {
    adminError.value = err?.message || '無法載入會員名冊。'
  } finally {
    adminLoading.value = false
  }
}

async function saveMembershipTerm() {
  const next = termInput.value.trim()
  if (!next) {
    adminError.value = '請輸入要顯示的學年度／學期。'
    return
  }
  savingTerm.value = true
  adminError.value = ''
  try {
    const res = await callGas<{ ok: boolean; membershipTerm: string; message: string }>('adminUpdateMembershipTerm', {
      membershipTerm: next
    })
    membershipTerm.value = res.membershipTerm
    termInput.value = res.membershipTerm
    showToast(res.message || `已更新顯示學期為「${res.membershipTerm}」`)
  } catch (err: any) {
    adminError.value = err?.message || '更新顯示學期失敗。'
  } finally {
    savingTerm.value = false
  }
}

async function toggleCard(m: MembershipRecord) {
  busyMap[m.student_id] = true
  try {
    const next = m.card_issued === 1 ? 0 : 1
    const res = await callGas<{ ok: boolean; card_issued: number }>('adminToggleMembershipCard', {
      student_id: m.student_id,
      card_issued: next
    })
    m.card_issued = res.card_issued
    recomputeStats()
    showToast(`已將 ${m.student_id} ${m.name} 更新為「${res.card_issued === 1 ? '已領取宜大卡' : '尚未領取'}」`)
  } catch (err: any) {
    adminError.value = err?.message || '更新發卡狀態失敗。'
  } finally {
    delete busyMap[m.student_id]
  }
}

// ==================== 新增 / 編輯 Modal ====================
const showMemberModal = ref(false)
const isEditing = ref(false)
const savingMember = ref(false)
const feePreset = ref<'750' | '375' | 'custom'>('750')
const memberForm = reactive({
  student_id: '',
  name: '',
  dept: '',
  grade: '一年級',
  fee: 750,
  card_issued: 0
})

function openAddModal() {
  isEditing.value = false
  Object.assign(memberForm, { student_id: '', name: '', dept: '', grade: '一年級', fee: 750, card_issued: 0 })
  feePreset.value = '750'
  showMemberModal.value = true
}

function openEditModal(m: MembershipRecord) {
  isEditing.value = true
  const feeVal = Number(m.fee || 0)
  Object.assign(memberForm, {
    student_id: m.student_id,
    name: m.name,
    dept: m.dept,
    grade: m.grade,
    fee: feeVal,
    card_issued: m.card_issued === 1 ? 1 : 0
  })
  feePreset.value = feeVal === 750 ? '750' : feeVal === 375 ? '375' : 'custom'
  showMemberModal.value = true
}

function onFeePresetChange() {
  if (feePreset.value === '750') memberForm.fee = 750
  else if (feePreset.value === '375') memberForm.fee = 375
}

async function submitMemberForm() {
  savingMember.value = true
  adminError.value = ''
  try {
    const res = await callGas<{ ok: boolean; message: string }>('adminUpsertMembership', {
      student_id: memberForm.student_id.trim().toUpperCase(),
      name: memberForm.name.trim(),
      dept: memberForm.dept.trim(),
      grade: memberForm.grade,
      fee: Number(memberForm.fee) || 0,
      card_issued: Number(memberForm.card_issued) === 1 ? 1 : 0
    })
    showMemberModal.value = false
    showToast(res.message || '已儲存會員資料')
    await loadAdminMemberships()
  } catch (err: any) {
    adminError.value = err?.message || '儲存失敗。'
  } finally {
    savingMember.value = false
  }
}

// ==================== 移除 Modal ====================
const pendingRemove = ref<MembershipRecord | null>(null)
const removing = ref(false)

function openRemoveModal(m: MembershipRecord) {
  pendingRemove.value = m
}

async function confirmRemove() {
  if (!pendingRemove.value) return
  removing.value = true
  adminError.value = ''
  try {
    const target = pendingRemove.value
    const res = await callGas<{ ok: boolean; message: string }>('adminRemoveMembership', {
      student_id: target.student_id
    })
    pendingRemove.value = null
    showToast(res.message || `已移除 ${target.student_id}`)
    await loadAdminMemberships()
  } catch (err: any) {
    adminError.value = err?.message || '移除失敗。'
  } finally {
    removing.value = false
  }
}

// ==================== CSV 匯入 / 匯出 ====================
function parseCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur.trim())
  return out
}

async function handleCsvUpload(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  const modeLabel = importMode.value === 'replace' ? '整批覆蓋現有所有名冊' : '合併更新至現有名冊'
  if (!confirm(`確定要以「${modeLabel}」方式匯入 ${file.name} 嗎？`)) {
    input.value = ''
    return
  }

  adminLoading.value = true
  adminError.value = ''
  try {
    const text = (await file.text()).replace(/^\uFEFF/, '')
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
    if (lines.length < 2) throw new Error('CSV 內容不足，至少需包含標題列與 1 筆資料。')

    const header = parseCsvLine(lines[0]).map(h => h.toLowerCase())
    const idxOf = (keys: string[]) => header.findIndex(h => keys.includes(h))

    const iId = idxOf(['student_id', '學號', 'id'])
    const iName = idxOf(['name', '姓名'])
    const iDept = idxOf(['dept', 'department', '系所'])
    const iGrade = idxOf(['grade', '年級'])
    const iFee = idxOf(['fee', 'feepaid', '繳費金額', '金額'])
    const iCard = idxOf(['card_issued', 'cardissued', '宜大卡發放', '宜大卡狀態', '發卡'])

    const rows = []
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i])
      const student_id = (cols[iId >= 0 ? iId : 0] || '').trim().toUpperCase()
      const name = (cols[iName >= 0 ? iName : 1] || '').trim()
      if (!student_id || !name) continue
      const rawCard = String(cols[iCard >= 0 ? iCard : 5] || '').trim()
      rows.push({
        student_id,
        name,
        dept: cols[iDept >= 0 ? iDept : 2] || '',
        grade: cols[iGrade >= 0 ? iGrade : 3] || '',
        fee: Number(String(cols[iFee >= 0 ? iFee : 4] || '0').replace(/[^\d.]/g, '')) || 0,
        card_issued: rawCard === '1' || rawCard === '已領取' || rawCard === 'true' ? 1 : 0
      })
    }

    if (rows.length === 0) throw new Error('CSV 未解析出有效資料，請確認欄位包含 student_id / 學號 與 name / 姓名。')

    const res = await callGas<{ ok: boolean; message: string }>('adminImportMemberships', {
      rows,
      mode: importMode.value
    })
    showToast(res.message)
    await loadAdminMemberships()
  } catch (err: any) {
    adminError.value = err?.message || 'CSV 匯入失敗。'
  } finally {
    adminLoading.value = false
    input.value = ''
  }
}

function downloadCsvTemplate() {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const headers = ['student_id', 'name', 'dept', 'grade', 'fee', 'card_issued']
  const sampleRows = [
    [esc('B1541001'), esc('範例小明'), esc('電機工程學系'), esc('一年級'), 750, 0].join(','),
    [esc('R1541002'), esc('範例小華'), esc('資訊工程學系'), esc('二年級'), 750, 1].join(',')
  ]
  const csv = '\uFEFF' + [headers.join(','), ...sampleRows].join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${membershipTerm.value}學生會會員名冊_匯入範本.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
  showToast('已下載 CSV 匯入範本（card_issued：0=尚未領取，1=已領取）')
}

function exportMembersCsv() {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const headers = ['student_id', 'name', 'dept', 'grade', 'fee', 'card_issued']
  const rows = adminItems.value.map(m => [
    esc(m.student_id),
    esc(m.name),
    esc(m.dept),
    esc(m.grade),
    Number(m.fee || 0),
    m.card_issued === 1 ? 1 : 0
  ].join(','))
  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${membershipTerm.value}學生會會員名單_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
  showToast(`已匯出最新 CSV 名單（共 ${adminItems.value.length} 筆）`)
}

async function loadMembershipTerm() {
  try {
    const site = await fetchSiteData()
    if ((site as any)?.membershipTerm) {
      membershipTerm.value = (site as any).membershipTerm
      termInput.value = (site as any).membershipTerm
    }
  } catch {}
  try {
    const cfg = await callGas<{ ok: boolean; membershipTerm?: string }>('getPublicConfig')
    if (cfg.membershipTerm) {
      membershipTerm.value = cfg.membershipTerm
      termInput.value = cfg.membershipTerm
    }
  } catch {}
}

onMounted(() => {
  renderStudentGoogleButton()
  loadMembershipTerm()
})
</script>

<style scoped>
.membership-page {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  overflow-x: hidden;
  box-sizing: border-box;
}
.membership-page section,
.membership-page .card,
.membership-page .kpi-card {
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}
.membership-page .table-wrap {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}
.membership-page .table-wrap th,
.membership-page .table-wrap td {
  white-space: nowrap;
}
.view-switcher {
  display: inline-flex;
  padding: 4px;
  border-radius: 10px;
  background: var(--bg);
  border: 1px solid var(--border);
  gap: 4px;
}
.switch-btn {
  border: 0;
  background: transparent;
  padding: 7px 14px;
  border-radius: 7px;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--muted);
  cursor: pointer;
  transition: all 0.15s ease;
}
.switch-btn.active {
  background: var(--primary);
  color: #fff;
}
.icon-box {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: rgba(27, 54, 93, 0.08);
  color: var(--primary);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.auth-action-bar {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding-top: 18px;
}
.google-btn-slot {
  min-height: 42px;
  display: flex;
  justify-content: center;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
.detail-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}
.detail-item {
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
}
.detail-label {
  font-size: 0.78rem;
  color: var(--muted);
  margin-bottom: 4px;
}
.detail-value {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text);
}
.guide-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
}
.guide-col h3 {
  margin: 4px 0 8px;
  font-size: 1rem;
  color: var(--primary);
}
.guide-col p {
  margin: 0;
  font-size: 0.88rem;
  color: var(--muted);
  line-height: 1.65;
}
.guide-eyebrow {
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--accent);
}
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}
.kpi-card {
  margin: 0;
  padding: 16px;
}
.kpi-label {
  font-size: 0.8rem;
  color: var(--muted);
  font-weight: 600;
}
.kpi-value {
  font-size: 1.6rem;
  font-weight: 700;
  color: var(--primary);
  margin: 6px 0 4px;
}
.kpi-value span {
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--muted);
}
.kpi-sub {
  font-size: 0.76rem;
  color: var(--muted);
}
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.modal-box {
  width: 100%;
  max-width: 520px;
  background: #fff;
  border-radius: 12px;
  border: 1px solid var(--border);
  overflow: hidden;
}
.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 18px;
  border-bottom: 1px solid var(--border);
}
.modal-head h3 {
  margin: 0;
  font-size: 1.05rem;
}
.modal-body {
  padding: 18px;
}
.form-row-2 {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}
.btn-icon {
  border: 0;
  background: transparent;
  cursor: pointer;
  color: var(--muted);
  padding: 4px;
}
@media (max-width: 900px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .guide-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 640px) {
  .form-row-2 {
    grid-template-columns: 1fr;
  }
  .kpi-card {
    padding: 12px;
  }
  .kpi-value {
    font-size: 1.35rem;
  }
}
</style>
