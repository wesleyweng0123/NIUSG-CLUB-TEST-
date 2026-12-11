<template>
  <div>
    <div class="page-header" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
      <div>
        <h1 style="margin: 0;">社務部管理後台</h1>
      </div>
      <div v-if="isAdmin" class="admin-header-actions">
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <button class="btn btn-outline btn-sm" :disabled="!!busyMap['refresh']" @click="loadDashboard">
            <AppIcon name="refresh" :size="14" />
            <span>{{ busyMap['refresh'] ? '載入中...' : '重新整理' }}</span>
          </button>
          <button
            class="btn btn-outline btn-sm"
            :disabled="!!busyMap['deploy']"
            title="觸發 GitHub Actions 重建公開網站（每 6 分鐘冷卻鎖定一次，冷卻期間會自動排入待補發佇列）"
            @click="deployClubChanges"
          >
            <AppIcon name="upload" :size="14" />
            <span>{{ busyMap['deploy'] ? '同步社團中...' : '立即同步社團資訊' }}</span>
          </button>
          <button
            class="btn btn-success btn-sm"
            :disabled="syncing || !!busyMap['notion']"
            title="觸發 GitHub Actions 同步 Notion 最新公告（與社團資訊共用 6 分鐘建置冷卻鎖定）"
            @click="syncNotion"
          >
            <AppIcon name="megaphone" :size="14" />
            <span>{{ syncing ? '觸發同步中...' : '立即同步 Notion 公告' }}</span>
          </button>
        </div>
        <small style="font-size: 0.76rem; color: var(--muted);">
          ※ 「立即同步社團資訊」與「立即同步 Notion 公告」共用 GitHub Actions 6 分鐘冷卻鎖定，冷卻期間將自動排入佇列補發。
        </small>
      </div>
    </div>

    <div
      v-if="busyMessage"
      class="alert alert-info"
      style="position: sticky; top: 72px; z-index: 40; font-weight: 600;"
    >
      {{ busyMessage }}
    </div>
    <div v-if="toast" class="alert alert-info">{{ toast }}</div>

    <div v-if="notionSyncError && notionDiag" class="alert alert-error">
      <div style="font-weight: 700; margin-bottom: 6px; display: flex; align-items: center; gap: 6px;">
        <AppIcon name="alert" :size="16" />
        <span>Notion 公告同步異常：{{ notionDiag.title }}</span>
      </div>
      <div style="font-size: 0.9rem; margin-bottom: 8px;">{{ notionDiag.summary }}</div>
      <ul style="margin: 0 0 10px; padding-left: 20px; font-size: 0.88rem;">
        <li v-for="(step, idx) in notionDiag.steps" :key="idx">{{ step }}</li>
      </ul>
      <details style="font-size: 0.84rem;">
        <summary style="cursor: pointer; font-weight: 600;">查看 Notion 原始錯誤內容</summary>
        <pre style="margin: 8px 0 0; padding: 10px; background: rgba(15, 23, 42, 0.08); border-radius: 6px; white-space: pre-wrap; word-break: break-all; font-family: monospace; font-size: 0.8rem;">{{ notionDiag.rawFormatted }}</pre>
      </details>
    </div>

    <div v-if="!isAdmin" class="alert alert-error">
      權限不足：本頁面僅限 <code>Admin_Whitelist</code> 中的社務部幹部登入使用。
    </div>

    <template v-else>
      <!-- 分頁已整合至左側選單 -->

      <!-- 1. 帳號申請（拆分為待審核清單 & 申請紀錄查詢） -->
      <div v-if="tab === 'accounts'">
        <div style="display: flex; gap: 8px; margin-bottom: 14px; flex-wrap: wrap;">
          <button
            class="btn btn-sm"
            :class="accountSubTab === 'pending' ? '' : 'btn-outline'"
            @click="accountSubTab = 'pending'"
          >
            待審核清單 ({{ pendingAccountRequests.length }})
          </button>
          <button
            class="btn btn-sm"
            :class="accountSubTab === 'history' ? '' : 'btn-outline'"
            @click="accountSubTab = 'history'"
          >
            申請紀錄查詢 ({{ historyAccountRequests.length }})
          </button>
        </div>

        <section v-if="accountSubTab === 'pending'" class="card table-wrap">
          <h2 style="margin-top: 0;">待審核帳號申請</h2>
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
              <tr v-if="pendingAccountRequests.length === 0">
                <td colspan="6" style="color: var(--muted);">目前沒有待審核的帳號申請</td>
              </tr>
              <tr v-for="r in pendingAccountRequests" :key="r.req_id">
                <td>{{ r.req_id }}</td>
                <td>{{ r.club_name }}</td>
                <td><code>{{ r.email }}</code></td>
                <td>{{ r.applicant }}</td>
                <td><span class="badge badge-yellow">pending</span></td>
                <td style="display: flex; gap: 6px;">
                  <button
                    class="btn btn-success btn-sm"
                    :disabled="!!busyMap['acc:' + r.req_id]"
                    @click="reviewAccount(r.req_id, 'approved')"
                  >
                    {{ busyMap['acc:' + r.req_id] ? '處理中...' : '核准' }}
                  </button>
                  <button
                    class="btn btn-danger btn-sm"
                    :disabled="!!busyMap['acc:' + r.req_id]"
                    @click="reviewAccount(r.req_id, 'rejected')"
                  >
                    {{ busyMap['acc:' + r.req_id] ? '處理中...' : '駁回' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section v-else class="card">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;">
            <h2 style="margin: 0;">歷史申請紀錄查詢</h2>
            <div style="display: flex; gap: 8px; flex-wrap: wrap; flex: 1 1 260px; justify-content: flex-end;">
              <input
                v-model="accountSearch"
                type="text"
                placeholder="搜尋社團、Email、申請人或單號..."
                class="toolbar-input"
              />
              <select v-model="accountStatusFilter" class="toolbar-select">
                <option value="all">全部狀態</option>
                <option value="approved">已核准 (approved)</option>
                <option value="rejected">已駁回 (rejected)</option>
              </select>
            </div>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>申請編號</th>
                  <th>社團名稱</th>
                  <th>申請綁定 Email</th>
                  <th>申請人</th>
                  <th>審核結果</th>
                  <th>審核時間</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="filteredAccountHistory.length === 0">
                  <td colspan="6" style="color: var(--muted);">查無符合條件的申請紀錄</td>
                </tr>
                <tr v-for="r in filteredAccountHistory" :key="r.req_id">
                  <td>{{ r.req_id }}</td>
                  <td>{{ r.club_name }}</td>
                  <td><code>{{ r.email }}</code></td>
                  <td>{{ r.applicant }}</td>
                  <td>
                    <span class="badge" :class="r.status === 'approved' ? 'badge-green' : 'badge-red'">
                      {{ r.status }}
                    </span>
                  </td>
                  <td><small>{{ r.reviewed_at ? new Date(r.reviewed_at).toLocaleString('zh-TW') : '-' }}</small></td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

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
                <select :disabled="!!busyMap['sub:' + s.app_id]" :value="s.apply_status" @change="updateSubsidy(s.app_id, { apply_status: ($event.target as HTMLSelectElement).value })">
                  <option>待審核</option><option>補件</option><option>核准</option><option>駁回</option>
                </select>
              </td>
              <td>
                <select :disabled="!!busyMap['sub:' + s.app_id]" :value="s.reimburse_status" @change="updateSubsidy(s.app_id, { reimburse_status: ($event.target as HTMLSelectElement).value })">
                  <option>未核銷</option><option>核銷審查中</option><option>已核銷</option>
                </select>
              </td>
              <td>
                <select :disabled="!!busyMap['sub:' + s.app_id]" :value="s.is_closed" @change="updateSubsidy(s.app_id, { is_closed: ($event.target as HTMLSelectElement).value })">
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
                  <button v-if="l.status === 'pending'" class="btn btn-success btn-sm" :disabled="!!busyMap['loan:' + l.loan_id]" @click="reviewLoan(l.loan_id, 'approved')">
                    {{ busyMap['loan:' + l.loan_id] ? '處理中...' : '核准' }}
                  </button>
                  <button v-if="l.status === 'pending'" class="btn btn-danger btn-sm" :disabled="!!busyMap['loan:' + l.loan_id]" @click="reviewLoan(l.loan_id, 'rejected')">
                    {{ busyMap['loan:' + l.loan_id] ? '處理中...' : '駁回' }}
                  </button>
                  <button v-if="l.status === 'approved'" class="btn btn-sm" :disabled="!!busyMap['loan:' + l.loan_id]" @click="reviewLoan(l.loan_id, 'returned')">
                    {{ busyMap['loan:' + l.loan_id] ? '處理中...' : '標記已歸還' }}
                  </button>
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
                  <td>
                    <button class="btn btn-sm" :disabled="!!busyMap['eq:' + eq.equip_id]" @click="saveEquipment(eq)">
                      {{ busyMap['eq:' + eq.equip_id] ? '儲存中...' : '儲存' }}
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div style="border-top: 1px solid var(--border); padding-top: 14px;">
            <strong>新增器材項目</strong>
            <div class="admin-inline-form" style="margin-top: 8px;">
              <input v-model="newEquip.name" type="text" placeholder="器材名稱（例如：折疊椅）" />
              <input v-model.number="newEquip.total_qty" type="number" min="1" placeholder="數量" />
              <input v-model="newEquip.note" type="text" placeholder="備註" />
              <button class="btn btn-success btn-sm" :disabled="!!busyMap['eq:new']" @click="addEquipment">
                {{ busyMap['eq:new'] ? '新增中...' : '+ 新增器材' }}
              </button>
            </div>
          </div>
        </section>
      </div>

      <!-- 4. 諮詢預約、公告管理與預約日曆 -->
      <div v-if="tab === 'consults'">
        <section class="card">
          <h2 style="margin-top: 0;">諮詢預約頁面公告管理</h2>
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

        <section class="card">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;">
            <h2 style="margin: 0;">諮詢預約日曆檢視（已確認行程）</h2>
            <a
              v-if="data.calendarId"
              :href="`https://calendar.google.com/calendar/u/0/r?cid=${encodeURIComponent(data.calendarId)}`"
              target="_blank"
              rel="noopener"
              class="btn btn-outline btn-sm"
            >
              <span>開啟共用 Google 日曆</span>
              <AppIcon name="external-link" :size="14" />
            </a>
          </div>
          <ConsultationCalendar
            :slots="adminCalendarSlots"
            :admin-mode="true"
            :busy="!!busyMap['cal']"
            @add-event="addCalendarEvent"
            @add-batch-events="addCalendarEventsBatch"
            @delete-event="deleteCalendarEvent"
          />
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
                      <select v-model="selectedOneHourSlot[c.consult_id]" :disabled="!!busyMap['con:' + c.consult_id]" style="max-width: 280px;">
                        <option value="">請挑選實際 1 小時諮詢時段</option>
                        <option v-for="opt in expandHourlyOptions(c)" :key="opt" :value="opt">{{ opt }}</option>
                      </select>
                      <button
                        class="btn btn-success btn-sm"
                        :disabled="!selectedOneHourSlot[c.consult_id] || !!busyMap['con:' + c.consult_id]"
                        @click="confirmConsult(c.consult_id, selectedOneHourSlot[c.consult_id])"
                      >
                        {{ busyMap['con:' + c.consult_id] ? '處理中...' : '核准並寫入日曆' }}
                      </button>
                      <button class="btn btn-danger btn-sm" :disabled="!!busyMap['con:' + c.consult_id]" @click="rejectConsult(c.consult_id)">
                        {{ busyMap['con:' + c.consult_id] ? '處理中...' : '婉拒' }}
                      </button>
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

      <!-- 5. 社團與活動管理（仿圖六校內社團系統風格） -->
      <div v-if="tab === 'clubs'">
        <section class="card">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 14px;">
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
              <button class="btn btn-outline btn-sm" @click="openClubModal(null)">
                <AppIcon name="plus" :size="14" />
                <span>新增</span>
              </button>
              <select v-model="clubCategoryFilter" class="toolbar-select">
                <option value="all">分類檢視：全部</option>
                <option v-for="cat in clubCategories" :key="cat" :value="cat">{{ cat }}</option>
              </select>
              <button class="btn btn-outline btn-sm" @click="resetClubFilters">
                <AppIcon name="refresh" :size="14" />
                <span>清除過濾條件</span>
              </button>
            </div>
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; flex: 1 1 240px; justify-content: flex-end;">
              <input
                v-model="clubSearch"
                type="text"
                placeholder="搜尋社團名稱"
                class="toolbar-input"
                style="border-radius: 999px;"
              />
              <button class="btn btn-success btn-sm" :disabled="!!busyMap['deploy']" @click="deployClubChanges">
                <AppIcon name="upload" :size="14" />
                <span>{{ busyMap['deploy'] ? '觸發中...' : '更新公開網站' }}</span>
              </button>
            </div>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style="background: var(--primary); color: #fff; cursor: pointer;" @click="toggleClubSort('club_name')">
                    社團中文名稱 ↕
                  </th>
                  <th style="background: var(--primary); color: #fff; cursor: pointer;" @click="toggleClubSort('category')">
                    社團性質 ↕
                  </th>
                  <th style="background: var(--primary); color: #fff; cursor: pointer;" @click="toggleClubSort('status')">
                    社團狀態 ↕
                  </th>
                  <th style="background: var(--primary); color: #fff; width: 110px;">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="filteredClubs.length === 0">
                  <td colspan="4" style="color: var(--muted);">查無符合條件的社團資料</td>
                </tr>
                <tr v-for="cl in filteredClubs" :key="cl.club_id">
                  <td>
                    <a href="javascript:void(0)" style="font-weight: 600;" @click="viewClubTarget = cl">
                      {{ cl.club_name }}
                    </a>
                  </td>
                  <td>{{ cl.category || '未分類' }}</td>
                  <td>
                    <span class="badge" :class="getClubStatus(cl.club_id) === 'active' ? 'badge-green' : 'badge-red'">
                      {{ getClubStatus(cl.club_id) === 'active' ? '運作中' : '停用中' }}
                    </span>
                  </td>
                  <td>
                    <div style="display: inline-flex; border: 1px solid var(--border-strong); border-radius: 6px; overflow: hidden;">
                      <button
                        type="button"
                        title="編輯社團"
                        style="background: #fff; color: var(--text); border: none; border-right: 1px solid var(--border-strong); padding: 5px 10px; cursor: pointer; display: inline-flex; align-items: center;"
                        @click="openClubModal(cl)"
                      >
                        <AppIcon name="edit" :size="14" />
                      </button>
                      <button
                        type="button"
                        title="檢視詳情"
                        style="background: #fff; color: var(--text); border: none; padding: 5px 10px; cursor: pointer; display: inline-flex; align-items: center;"
                        @click="viewClubTarget = cl"
                      >
                        <AppIcon name="search" :size="14" />
                      </button>
                    </div>
                  </td>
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
                  <button class="btn btn-sm" :disabled="!!busyMap['evt:' + ev.event_id]" @click="saveClubEventAdmin(ev)">
                    {{ busyMap['evt:' + ev.event_id] ? '儲存中...' : '儲存修改' }}
                  </button>
                  <button class="btn btn-danger btn-sm" :disabled="!!busyMap['evt:' + ev.event_id]" @click="deleteClubEventAdmin(ev.event_id)">
                    {{ busyMap['evt:' + ev.event_id] ? '刪除中...' : '刪除活動' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <!-- 新增／編輯社團彈窗 -->
        <div v-if="clubModalOpen" class="modal-backdrop" @click.self="clubModalOpen = false">
          <div class="modal-card">
            <h2 style="margin-top: 0;">{{ clubForm.club_id ? `編輯社團（${clubForm.club_id}）` : '＋ 新增社團' }}</h2>
            <form @submit.prevent="submitClubModal">
              <div class="form-group">
                <label>社團中文名稱 *</label>
                <input v-model="clubForm.club_name" type="text" required placeholder="例如：鐵道暨交通研究社" />
              </div>
              <div class="grid-2">
                <div class="form-group">
                  <label>社團性質</label>
                  <select v-model="clubForm.category">
                    <option v-for="cat in clubCategories" :key="cat" :value="cat">{{ cat }}</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>社團狀態</label>
                  <select v-model="clubForm.whitelist_status">
                    <option value="active">運作中 (active)</option>
                    <option value="inactive">停用中 (inactive)</option>
                  </select>
                </div>
              </div>
              <div class="form-group">
                <label>綁定登入 Google Email（選填，變更將同步更新白名單）</label>
                <input v-model="clubForm.email" type="email" placeholder="例如：club@ems.niu.edu.tw" />
              </div>
              <div class="form-group">
                <label>社團簡介</label>
                <textarea v-model="clubForm.intro" rows="4"></textarea>
              </div>
              <div style="display: flex; justify-content: flex-end; gap: 8px;">
                <button type="button" class="btn btn-outline btn-sm" @click="clubModalOpen = false">取消</button>
                <button type="submit" class="btn btn-sm" :disabled="!!busyMap['clubModal']">
                  {{ busyMap['clubModal'] ? '儲存中...' : '儲存社團資料' }}
                </button>
              </div>
            </form>
          </div>
        </div>

        <!-- 檢視社團詳情彈窗 -->
        <div v-if="viewClubTarget" class="modal-backdrop" @click.self="viewClubTarget = null">
          <div class="modal-card">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
              <h2 style="margin: 0;">{{ viewClubTarget.club_name }}</h2>
              <button type="button" class="btn btn-outline btn-sm" @click="viewClubTarget = null">關閉</button>
            </div>
            <p><strong>社團編號：</strong><code>{{ viewClubTarget.club_id }}</code></p>
            <p><strong>社團性質：</strong>{{ viewClubTarget.category || '未分類' }}</p>
            <p>
              <strong>社團狀態：</strong>
              <span class="badge" :class="getClubStatus(viewClubTarget.club_id) === 'active' ? 'badge-green' : 'badge-red'">
                {{ getClubStatus(viewClubTarget.club_id) === 'active' ? '運作中' : '停用中' }}
              </span>
            </p>
            <p><strong>綁定信箱：</strong><code>{{ getClubWhitelistInfo(viewClubTarget.club_id).email || getClubWhitelistInfo(viewClubTarget.club_id).masked_email || '未綁定' }}</code></p>
            <p><strong>社團簡介：</strong></p>
            <div style="background: #f8fafc; border: 1px solid var(--border); border-radius: 8px; padding: 10px; white-space: pre-line; margin-bottom: 12px;">
              {{ viewClubTarget.intro || '尚未填寫簡介' }}
            </div>
            <p><strong>近期活動：</strong></p>
            <ul v-if="getClubEvents(viewClubTarget.club_id).length > 0" style="padding-left: 18px;">
              <li v-for="ev in getClubEvents(viewClubTarget.club_id)" :key="ev.event_id">
                {{ ev.event_date }} — {{ ev.title }}
              </li>
            </ul>
            <p v-else style="color: var(--muted);">目前尚無發布活動</p>
          </div>
        </div>
      </div>

      <!-- 6. 管理員設定（直接在後台新增／移除） -->
      <div v-if="tab === 'admins'">
        <section class="card">
          <h2 style="margin-top: 0;">新增社務部管理員帳號</h2>
          <p style="font-size: 0.88rem; color: var(--muted); margin-top: 0;">
            新增後該 Google 帳號即可直接登入本系統並存取 <code>/admin</code> 管理後台（無須手動編輯試算表）。
          </p>
          <form @submit.prevent="addAdmin" class="admin-inline-form-4">
            <div class="form-group" style="margin: 0;">
              <label>Google Email *</label>
              <input v-model="newAdmin.email" type="email" required placeholder="例如：cadre@ems.niu.edu.tw" />
            </div>
            <div class="form-group" style="margin: 0;">
              <label>姓名／職稱 *</label>
              <input v-model="newAdmin.name" type="text" required placeholder="例如：林同學（社務部部長）" />
            </div>
            <div class="form-group" style="margin: 0;">
              <label>權限角色</label>
              <select v-model="newAdmin.role">
                <option value="admin">admin（幹部）</option>
                <option value="super_admin">super_admin（主管理員）</option>
              </select>
            </div>
            <button type="submit" class="btn btn-success btn-sm" style="height: 38px;" :disabled="!!busyMap['admin:add']">
              {{ busyMap['admin:add'] ? '新增中...' : '+ 新增管理員' }}
            </button>
          </form>
        </section>

        <section class="card table-wrap">
          <h2 style="margin-top: 0;">目前管理員名單</h2>
          <table>
            <thead>
              <tr>
                <th>Google Email</th>
                <th>姓名／職稱</th>
                <th>角色</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="ad in data.admins" :key="ad.email">
                <td><code>{{ ad.email }}</code></td>
                <td>{{ ad.name }}</td>
                <td><span class="badge badge-blue">{{ ad.role }}</span></td>
                <td>
                  <span v-if="String(ad.email).toLowerCase() === String(user?.email || '').toLowerCase()" class="badge badge-green">
                    本人登入中
                  </span>
                  <button
                    v-else
                    class="btn btn-danger btn-sm"
                    :disabled="!!busyMap['admin:rm:' + ad.email]"
                    @click="removeAdmin(ad.email)"
                  >
                    {{ busyMap['admin:rm:' + ad.email] ? '移除中...' : '移除' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      <!-- 7. 系統用量與額度監控 + 資料庫手動清理 -->
      <div v-if="tab === 'usage'">
        <section class="card" style="background: var(--accent-light); border-color: #ebd9be;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px;">
            <div>
              <h2 style="margin: 0 0 6px; color: var(--warning); display: flex; align-items: center; gap: 6px;">
                <AppIcon name="alert" :size="18" />
                <span>請勿頻繁重複點擊查詢（點擊後才讀取，不做背景輪詢）</span>
              </h2>
              <p style="margin: 0 0 8px; font-size: 0.9rem; color: #7c521e;">
                為節省免費額度，系統不會在進入後台時自動查詢用量；<strong>建議每日巡檢或發現異常時查詢 1 至 2 次即可</strong>，點擊後按鈕將鎖定 10 秒防止連按。
              </p>
              <div style="font-size: 0.86rem; color: #7c521e;">
                <strong>每次點擊「查詢最新系統用量」消耗額度：</strong>
                <ul style="margin: 4px 0 0; padding-left: 18px;">
                  <li>Apps Script 外部請求（<code>UrlFetch</code>）：約 <strong>3 次</strong>（每日免費上限 20,000 次，佔 0.015%）</li>
                  <li>GitHub API 請求：<strong>2 次</strong>（已設 <code>GITHUB_PAT</code> 上限 5,000 次／小時；未設定僅 60 次／小時）</li>
                  <li>Apps Script 執行時間：約 <strong>0.5 秒</strong>（上限 6 分鐘）</li>
                  <li>Gmail 每日寄信額度 &amp; Google Drive 容量：<strong>0 消耗</strong></li>
                </ul>
              </div>
            </div>
            <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 6px;">
              <button
                class="btn"
                :disabled="usageLoading || usageCooldown > 0"
                @click="fetchSystemUsage"
              >
                <AppIcon name="search" :size="14" />
                <span>{{ usageLoading ? '讀取中...' : (usageCooldown > 0 ? `請稍候 (${usageCooldown}s)` : '查詢最新系統用量') }}</span>
              </button>
              <small v-if="usageData?.checkedAt" style="color: #7c521e;">
                上次查詢：{{ new Date(usageData.checkedAt).toLocaleString('zh-TW') }}
              </small>
            </div>
          </div>
        </section>

        <div v-if="usageError" class="alert alert-error">{{ usageError }}</div>

        <template v-if="usageData">
          <div class="grid-3">
            <section class="card">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <h3 style="margin: 0;">Gmail 每日寄信額度</h3>
                <span class="badge badge-blue">剩餘 {{ usageData.email.remaining }} 封</span>
              </div>
              <p style="margin: 8px 0 6px; font-size: 0.9rem; color: var(--muted);">
                今日已用 <strong>{{ usageData.email.used }}</strong> / {{ usageData.email.limit }} 封（每日重設）
              </p>
              <div style="height: 10px; background: #e2e8f0; border-radius: 999px; overflow: hidden;">
                <div :style="{ width: usagePercent(usageData.email.used, usageData.email.limit) + '%', height: '100%', background: usageColor(usagePercent(usageData.email.used, usageData.email.limit)) }"></div>
              </div>
            </section>

            <section class="card">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <h3 style="margin: 0;">Google Drive 總空間</h3>
                <span class="badge badge-blue">剩餘 {{ usageData.drive.remainingGB }} GB</span>
              </div>
              <p style="margin: 8px 0 6px; font-size: 0.9rem; color: var(--muted);">
                已用 <strong>{{ usageData.drive.usedMB }} MB</strong> / {{ usageData.drive.limitGB }} GB（{{ usageData.drive.percent }}%，含 Gmail；PDF 與活動圖 180 天自動清理）
              </p>
              <div style="height: 10px; background: #e2e8f0; border-radius: 999px; overflow: hidden;">
                <div :style="{ width: usageData.drive.percent + '%', height: '100%', background: usageColor(usageData.drive.percent) }"></div>
              </div>
            </section>

            <section class="card">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <h3 style="margin: 0;">Google Sheets 儲存格</h3>
                <span class="badge badge-green">總資料 {{ usageData.sheets.totalRecords }} 筆</span>
              </div>
              <p style="margin: 8px 0 6px; font-size: 0.9rem; color: var(--muted);">
                已配置 <strong>{{ usageData.sheets.allocatedCells.toLocaleString() }}</strong> / 10,000,000 格（{{ usagePercent(usageData.sheets.allocatedCells, usageData.sheets.cellsLimit) }}%）
              </p>
              <div style="height: 10px; background: #e2e8f0; border-radius: 999px; overflow: hidden;">
                <div :style="{ width: Math.max(1, usagePercent(usageData.sheets.allocatedCells, usageData.sheets.cellsLimit)) + '%', height: '100%', background: usageColor(usagePercent(usageData.sheets.allocatedCells, usageData.sheets.cellsLimit)) }"></div>
              </div>
              <details style="margin-top: 10px; font-size: 0.85rem;">
                <summary style="cursor: pointer; color: var(--primary);">檢視各資料表筆數明細</summary>
                <div class="table-wrap" style="margin-top: 8px;">
                  <table>
                    <thead><tr><th>分頁名稱</th><th>資料筆數</th><th>配置格數</th></tr></thead>
                    <tbody>
                      <tr v-for="b in usageData.sheets.breakdown" :key="b.name">
                        <td><code>{{ b.name }}</code></td>
                        <td>{{ b.records }}</td>
                        <td>{{ b.cells.toLocaleString() }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </details>
            </section>

          </div>

          <section class="card">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
              <h3 style="margin: 0;">GitHub Repo、Actions 與 Pages 建置</h3>
              <span class="badge" :class="usageData.github.ok ? 'badge-green' : 'badge-yellow'">
                {{ usageData.github.ok ? (usageData.github.hasPat ? '已設 PAT' : '未設 PAT') : '查詢受限' }}
              </span>
            </div>

            <div class="grid-2" style="gap: 24px; align-items: start;">
              <div>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-bottom: 14px;">
                  <div style="padding: 9px 11px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg);">
                    <div style="font-size: 0.76rem; color: var(--muted); margin-bottom: 4px;">網站佇列狀態</div>
                    <span class="badge" :class="usageData.appsScript.pendingDeploy ? 'badge-yellow' : 'badge-green'">
                      {{ usageData.appsScript.pendingDeploy ? '尚有待補發網站更新' : '網站佇列已同步' }}
                    </span>
                  </div>
                  <div style="padding: 9px 11px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg);">
                    <div style="font-size: 0.76rem; color: var(--muted); margin-bottom: 4px;">部署冷卻狀態（6 分鐘鎖定）</div>
                    <span v-if="deployCooldownRemain > 0" class="badge badge-yellow">
                      剩餘 {{ deployCooldownRemain }} 秒（{{ deployCooldownEndTime }} 結束）
                    </span>
                    <span v-else class="badge badge-green">
                      冷卻已結束（可立即同步）
                    </span>
                  </div>
                </div>

                <template v-if="usageData.github.ok">
                  <p style="margin: 0 0 6px; font-size: 0.9rem; color: var(--muted);">
                    Repo 體積：<strong>{{ usageData.github.repoSizeMB }} MB</strong> / 1,024 MB（建議 ≤ 1 GB，硬上限 5 GB）
                  </p>
                  <div style="height: 10px; background: #e2e8f0; border-radius: 999px; overflow: hidden; margin-bottom: 12px;">
                    <div :style="{ width: Math.max(1, usagePercent(usageData.github.repoSizeMB, usageData.github.repoSoftLimitMB)) + '%', height: '100%', background: usageColor(usagePercent(usageData.github.repoSizeMB, usageData.github.repoSoftLimitMB)) }"></div>
                  </div>
                  <p style="margin: 0 0 6px; font-size: 0.9rem; color: var(--muted);">
                    過去 1 小時建置：<strong>{{ usageData.github.buildsLastHour }}</strong> / {{ usageData.github.hourlyBuildLimit }} 次（軟上限）
                  </p>
                  <div style="height: 10px; background: #e2e8f0; border-radius: 999px; overflow: hidden;">
                    <div :style="{ width: usagePercent(usageData.github.buildsLastHour, usageData.github.hourlyBuildLimit) + '%', height: '100%', background: usageColor(usagePercent(usageData.github.buildsLastHour, usageData.github.hourlyBuildLimit)) }"></div>
                  </div>
                  <div v-if="usageData.github.latestRun" style="margin-top: 10px; font-size: 0.84rem; color: var(--muted);">
                    最近部署：<strong>{{ usageData.github.latestRun.conclusion || usageData.github.latestRun.status }}</strong>
                    （{{ new Date(usageData.github.latestRun.created_at).toLocaleString('zh-TW') }}）
                    <a :href="usageData.github.latestRun.html_url" target="_blank" rel="noopener">查看紀錄 ↗</a>
                  </div>
                </template>
                <div v-else class="alert alert-error" style="margin: 0;">
                  {{ usageData.github.error || '無法讀取 GitHub API' }}
                </div>
              </div>

              <div style="padding: 12px 14px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg); font-size: 0.85rem; color: var(--muted);">
                <div style="font-weight: 700; color: var(--text); margin-bottom: 6px;">GitHub 相關免費額度與同步限制</div>
                <ul style="margin: 0 0 10px; padding-left: 18px; line-height: 1.7;">
                  <li><strong>Actions 執行時間：</strong>公開 Repo 免費無上限（單一 Job 最長 6 小時）。</li>
                  <li><strong>Pages 部署頻率：</strong>軟上限 <strong>10 次／小時</strong>（社團資訊與 Notion 公告共用 6 分鐘冷卻，建置時一併下載 Notion 圖片防過期）。</li>
                  <li><strong>Pages 每月流量：</strong>軟上限 <strong>100 GB／月</strong>（GitHub 官方未提供流量儀表板或 API 查詢，超標時會以 Email 通知）。</li>
                  <li><strong>Repo 訪客數（間接參考）：</strong>進入專案 GitHub 頁面 → 上方 <code>Insights</code> → 左側 <code>Traffic</code>，可查看專案頁瀏覽與下載趨勢（非網站前端實際 GB 流量）。</li>
                </ul>
                <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                  <a href="https://github.com/wesleyweng0123/NIUSG-CLUB-TEST-/actions" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">
                    Actions 紀錄 ↗
                  </a>
                  <a href="https://github.com/wesleyweng0123/NIUSG-CLUB-TEST-/settings/pages" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">
                    Pages 設定 ↗
                  </a>
                  <a href="https://github.com/wesleyweng0123/NIUSG-CLUB-TEST-/graphs/traffic" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">
                    Repo Traffic ↗
                  </a>
                  <a href="https://github.com/settings/billing" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">
                    GitHub Billing ↗
                  </a>
                </div>
              </div>
            </div>
          </section>

          <section class="card">
            <h3 style="margin: 0 0 14px;">Apps Script 配額與其他平台說明</h3>

            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; margin-bottom: 18px;">
              <div style="padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg);">
                <div style="font-size: 0.78rem; color: var(--muted); margin-bottom: 2px;">排程觸發器</div>
                <div class="tabular" style="font-weight: 700; font-size: 1rem;">{{ usageData.appsScript.triggersCount }} / {{ usageData.appsScript.triggersLimit }} 個</div>
                <div style="font-size: 0.76rem; color: var(--muted);">總執行上限 90 分鐘／天</div>
              </div>
              <div style="padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg);">
                <div style="font-size: 0.78rem; color: var(--muted); margin-bottom: 2px;">今日 UrlFetch 對外請求</div>
                <div class="tabular" style="font-weight: 700; font-size: 1rem;">{{ usageData.appsScript.urlFetchToday }} / {{ usageData.appsScript.urlFetchLimit.toLocaleString() }}</div>
                <div style="font-size: 0.76rem; color: var(--muted);">單次最長 6 分鐘 · 30 並發</div>
              </div>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>平台／項目</th>
                    <th>免費額度上限</th>
                    <th>運作說明與查看方式</th>
                    <th style="width: 170px;">前往查看</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Google Apps Script</strong></td>
                    <td>6 分鐘／次<br />90 分鐘／天<br />30 人同時並發</td>
                    <td style="font-size: 0.85rem; color: var(--muted);">
                      單次 API 最長執行 6 分鐘；免費帳號排程觸發器每日加總上限 90 分鐘。
                    </td>
                    <td style="font-size: 0.82rem; color: var(--muted);">已於上方即時監控</td>
                  </tr>
                  <tr>
                    <td><strong>Notion 工作區空間</strong></td>
                    <td>10 GB</td>
                    <td style="font-size: 0.85rem; color: var(--muted);">
                      無開放 API 讀取，登入後至左側選單「Settings → Billing / Plan」查看。
                    </td>
                    <td>
                      <a href="https://www.notion.so/" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">
                        開啟 Notion ↗
                      </a>
                    </td>
                  </tr>
                  <tr>
                    <td><strong>Google OAuth 權杖</strong></td>
                    <td>10,000 次／日<br />（每日重設）</td>
                    <td style="font-size: 0.85rem; color: var(--muted);">
                      至 Google Cloud Console →「Google Auth Platform → 總覽」查看授權流量。
                    </td>
                    <td>
                      <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">
                        Auth 總覽 ↗
                      </a>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </template>

        <!-- 資料庫定期手動清理與空列壓縮 -->
        <section class="card">
          <h2 style="margin-top: 0;">Google Sheets 定期手動清理與空白列壓縮</h2>
          <p style="font-size: 0.9rem; color: var(--muted);">
            後端已實作空白列自動略過與真實列號定位，<strong>即使您手動在試算表按 Delete 清空內容留下空白列，也完全不會影響系統運作</strong>。定期執行此工具可安全清除歷史已結案舊資料並裁切多餘空白儲存格，維持試算表高速讀寫。
          </p>

          <div class="form-group" style="max-width: 340px;">
            <label>資料保留期限（早於此期限的已結案資料才會被刪除）</label>
            <select v-model.number="cleanupForm.retentionDays">
              <option :value="180">保留最近 180 天（6 個月，推薦）</option>
              <option :value="90">保留最近 90 天（3 個月）</option>
              <option :value="30">保留最近 30 天（1 個月）</option>
              <option :value="365">保留最近 365 天（1 年）</option>
              <option :value="0">不限天數（清除所有已結案／已寄出紀錄）</option>
            </select>
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 8px; margin-bottom: 16px; font-size: 0.9rem;">
            <label><input type="checkbox" v-model="cleanupForm.targets.compactBlankRows" /> 壓縮所有分頁中間空白列與多餘空儲存格（安全無損）</label>
            <label><input type="checkbox" v-model="cleanupForm.targets.cleanEmailQueue" /> 清理已寄出信件紀錄（<code>Email_Queue</code>）</label>
            <label><input type="checkbox" v-model="cleanupForm.targets.cleanClosedLoans" /> 清理已歸還／駁回器材紀錄（保留借出中與待審核）</label>
            <label><input type="checkbox" v-model="cleanupForm.targets.cleanClosedSubsidies" /> 清理已結案／駁回補助紀錄（同步移出 PDF 至垃圾桶）</label>
            <label><input type="checkbox" v-model="cleanupForm.targets.cleanPastConsultations" /> 清理已處理諮詢紀錄（保留待確認）</label>
            <label><input type="checkbox" v-model="cleanupForm.targets.cleanAccountHistory" /> 清理已審核帳號申請與停用白名單紀錄</label>
          </div>

          <button class="btn btn-danger btn-sm" :disabled="!!busyMap['cleanup']" @click="runSheetsCleanup">
            <AppIcon name="trash" :size="14" />
            <span>{{ busyMap['cleanup'] ? '清理壓縮中...' : '執行資料庫清理與壓縮' }}</span>
          </button>
        </section>
      </div>

      <!-- 8. 文章與公告發布（引導至 Notion 編輯） -->
      <section v-if="tab === 'publish'" class="card">
        <h2 style="margin-top: 0;">文章與公告發布（Notion 內容管理）</h2>
        <p style="color: var(--muted); margin-top: 0;">
          本系統之首頁「最新系統公告」、「公告與核銷（/announcements）」及「補助經費核銷流程說明」皆統一透過 Notion 資料庫撰寫與排版，確保圖片、標題、引言與重點框能完整呈現。
        </p>

        <div class="alert alert-info" style="margin-bottom: 18px;">
          <strong>發布與編輯步驟：</strong>
          <ol style="margin: 8px 0 0; padding-left: 20px; line-height: 1.75;">
            <li>點擊下方「前往 Notion 編輯公告」開啟社務部系統公告資料庫。</li>
            <li>新增或修改頁面後，請確認「<strong>狀態</strong>」欄位選為 <strong>已發布</strong>（草稿或下架不會同步至公開網站）。</li>
            <li>依需求填寫「<strong>分類</strong>」、「<strong>日期</strong>」、「<strong>置頂</strong>」與「<strong>外部連結</strong>」，內文可直接插入圖片、標題或清單。</li>
            <li>系統每 2 小時會自動同步更新；若為急件，編輯完成後可直接點擊下方或右上角的「<strong>立即同步 Notion 公告</strong>」（受 GitHub Actions 6 分鐘冷卻鎖定保護，約 1 至 2 分鐘生效）。</li>
          </ol>
        </div>

        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
          <a
            href="https://www.notion.so/42c39d98e883812b824ee2f88e9a9fd5"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-sm"
          >
            <AppIcon name="external-link" :size="14" />
            <span>前往 Notion 編輯公告</span>
          </a>
          <button
            class="btn btn-success btn-sm"
            :disabled="syncing || !!busyMap['notion']"
            @click="syncNotion"
          >
            <AppIcon name="megaphone" :size="14" />
            <span>{{ syncing ? '觸發同步中...' : '立即同步 Notion 公告' }}</span>
          </button>
          <NuxtLink to="/announcements" class="btn btn-outline btn-sm">
            <span>檢視前台公告與核銷頁</span>
            <AppIcon name="arrow-right" :size="14" />
          </NuxtLink>
        </div>
      </section>

      <!-- 9. 系統維護指南 -->
      <section v-if="tab === 'guide'" class="card">
        <h2 style="margin-top: 0;">系統維護與操作指南</h2>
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
                  至左側選單「文章與公告發布」開啟 Notion 資料庫編輯，將狀態設為 <strong>已發布</strong> 後每 2 小時自動同步；急件可點右上角 <strong>「立即同步 Notion 公告」</strong>。
                </td>
              </tr>
              <tr>
                <td><strong>公開文件公布欄（/bulletin）</strong></td>
                <td><span class="badge badge-green">Google Drive</span></td>
                <td>直接將法規 PDF、會議紀錄或範本上傳至「<code>01_公布欄公開資料夾</code>」，<strong>上傳即自動生效</strong>，免重建網站。</td>
              </tr>
              <tr>
                <td><strong>諮詢預約頁面公告（/consultation）<br />全校社團／活動／器材庫存<br />社務部管理員帳號名單</strong></td>
                <td><span class="badge">本後台對應分頁</span></td>
                <td>直接於本後台「諮詢預約」、「社團與活動管理」、「器材借用」或「管理員設定」分頁修改，修改社團資訊後可點右上角 <strong>「立即同步社團資訊」</strong> 重建靜態資料。</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="alert alert-info">
          <strong>快速開啟維護入口：</strong>
          <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-top: 10px;">
            <button type="button" class="btn btn-sm" @click="setTab('publish')">
              前往文章與公告發布頁面
            </button>
            <a
              v-if="data.bulletinFolderId"
              :href="`https://drive.google.com/drive/folders/${data.bulletinFolderId}`"
              target="_blank"
              rel="noopener noreferrer"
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
          <li><strong>置頂 / 發布日期</strong>：勾選「置頂」會排在最前面；同是否置頂下依「發布日期」由新到舊排列。</li>
          <li><strong>摘要 / 外部連結</strong>：摘要若留空，系統會自動擷取內文前 90 字；頁面內文支援標題、條列、重點框（Callout）與直接貼圖（會自動轉存為站內圖片，永不破圖）。</li>
        </ul>

        <h3>💬 已預留 Discord（DC）Webhook 即時通知功能</h3>
        <div class="alert alert-info" style="margin-bottom: 0;">
          後端已內建 Discord Webhook 推播（<strong>不消耗每日 100 封寄信額度</strong>）。若有新帳號申請、補助申請、器材借用、諮詢預約或負庫存緊急預警時，系統可同步推播至指定 Discord 頻道。
          <div style="margin-top: 6px; font-size: 0.88rem;">
            <strong>啟用方式</strong>：於 Discord 頻道建立 Webhook 並複製網址 → 至 Apps Script「<strong>專案設定 → 指令碼屬性</strong>」新增屬性 <code>DISCORD_WEBHOOK_URL</code> 貼上網址儲存即可生效。
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
type AdminTab = 'accounts' | 'subsidies' | 'loans' | 'consults' | 'clubs' | 'admins' | 'usage' | 'publish' | 'guide'
const validTabs: AdminTab[] = ['accounts', 'subsidies', 'loans', 'consults', 'clubs', 'admins', 'usage', 'publish', 'guide']

const route = useRoute()
const router = useRouter()
const { isAdmin, user } = useAuth()
const { callGas } = useGasApi()
const { fetchAnnouncements } = useStaticData()

const initialTab = validTabs.includes(String(route.query.tab) as AdminTab)
  ? (String(route.query.tab) as AdminTab)
  : 'accounts'
const tab = ref<AdminTab>(initialTab)

function setTab(t: AdminTab) {
  tab.value = t
  router.replace({ query: { ...route.query, tab: t } })
}

watch(
  () => route.query.tab,
  (q) => {
    const val = String(q || '') as AdminTab
    if (validTabs.includes(val) && tab.value !== val) {
      tab.value = val
    }
  }
)
const toast = ref('')
const busyMessage = ref('')
const busyMap = reactive<Record<string, boolean>>({})
const notionSyncError = ref('')

const accountSubTab = ref<'pending' | 'history'>('pending')
const accountSearch = ref('')
const accountStatusFilter = ref<'all' | 'approved' | 'rejected'>('all')

const clubCategories = ['學術性', '學藝性', '康樂性', '服務性', '體育性', '自治性', '綜合性', '未分類']
const clubCategoryFilter = ref('all')
const clubSearch = ref('')
const clubSortField = ref<'club_name' | 'category' | 'status'>('club_name')
const clubSortAsc = ref(true)
const clubModalOpen = ref(false)
const viewClubTarget = ref<any>(null)
const clubForm = reactive({
  club_id: '',
  club_name: '',
  category: '學術性',
  whitelist_status: 'active',
  email: '',
  intro: ''
})

const newAdmin = reactive({ email: '', name: '', role: 'admin' })

const cleanupForm = reactive({
  retentionDays: 180,
  targets: {
    compactBlankRows: true,
    cleanEmailQueue: true,
    cleanClosedLoans: true,
    cleanClosedSubsidies: false,
    cleanPastConsultations: true,
    cleanAccountHistory: true
  }
})

const notionDiag = computed(() => {
  const raw = notionSyncError.value
  if (!raw) return null
  const rawFormatted = raw.replace(/\s*\|\s*/g, '\n')
  const lower = raw.toLowerCase()

  if (lower.includes('404') || lower.includes('object_not_found')) {
    return {
      title: '找不到指定的 Notion 資料庫或尚未授權連接（HTTP 404）',
      summary: 'Notion Integration 目前無權限讀取該資料庫，或資料庫 ID 不存在。',
      steps: [
        '打開 Notion「社務部系統公告資料庫」，點右上角「••• → 連接（Connections）」，確認已搜尋並加入您的 Integration。',
        '若已確認連接，請檢查 GitHub Repo → Settings → Secrets → Actions 中的 NOTION_DATABASE_ID 是否為 42c39d98e883812b824ee2f88e9a9fd5。',
        '授權或更新 Secret 後，點擊右上角「📢 立即同步發布 Notion 公告」重新同步。'
      ],
      rawFormatted
    }
  }
  if (lower.includes('401') || lower.includes('unauthorized')) {
    return {
      title: 'Notion API 金鑰驗證失敗（HTTP 401）',
      summary: 'GitHub Secrets 中的 NOTION_TOKEN 無效、過期或格式有誤（如多出空白）。',
      steps: [
        '至 Notion Developers（開發人員連接）複製最新的 Internal Integration Secret（ntn_...）。',
        '更新 GitHub Repo → Settings → Secrets → Actions 的 NOTION_TOKEN 後，再點「立即同步發布 Notion 公告」。'
      ],
      rawFormatted
    }
  }
  if (lower.includes('400') || lower.includes('validation_error')) {
    return {
      title: 'Notion 資料庫欄位名稱或篩選條件不符（HTTP 400）',
      summary: '資料庫缺少腳本預期的欄位（如「狀態」選擇屬性或「已發布」選項）。',
      steps: [
        '確認 Notion 資料庫內包含「狀態」欄位，且至少有「已發布」選項。',
        '請參考下方展開之原始錯誤訊息核對欄位名稱。'
      ],
      rawFormatted
    }
  }
  if (lower.includes('429') || lower.includes('rate_limit')) {
    return {
      title: 'Notion API 請求頻率過高（HTTP 429）',
      summary: '短時間內呼叫 Notion API 次數超過每分鐘 180 次上限，請稍候 1 分鐘再按一次同步即可。',
      steps: ['靜候 1～2 分鐘後再次點擊「📢 立即同步發布 Notion 公告」。'],
      rawFormatted
    }
  }
  return {
    title: '同步時發生未預期錯誤',
    summary: '請展開下方 Notion 原始錯誤內容進行排查，或檢查 GitHub Actions 建置紀錄。',
    steps: [
      '確認 NOTION_TOKEN 與 NOTION_DATABASE_ID 皆已正確設定於 GitHub Secrets。',
      '確認 Notion 資料庫已連接對應的 Integration。'
    ],
    rawFormatted
  }
})

const syncing = ref(false)
const savingNotice = ref(false)
const usageLoading = ref(false)
const usageCooldown = ref(0)
const usageError = ref('')
const usageData = ref<any>(null)
let usageTimer: any = null
const deployCooldownRemain = ref(0)
const deployCooldownEndAt = ref(0)
let deployCooldownTimer: any = null
const deployCooldownEndTime = computed(() =>
  deployCooldownEndAt.value > 0
    ? new Date(deployCooldownEndAt.value).toLocaleTimeString('zh-TW', { hour12: false })
    : ''
)
const noticeDraft = ref('')
const selectedOneHourSlot = reactive<Record<string, string>>({})
const newEquip = reactive({ name: '', total_qty: 1, note: '' })

const data = reactive<any>({
  accountRequests: [],
  subsidies: [],
  inventory: [],
  loans: [],
  consultations: [],
  calendarEvents: [],
  whitelist: [],
  admins: [],
  clubs: [],
  clubEvents: [],
  consultationNotice: '',
  bulletinFolderId: '',
  calendarId: ''
})

const pendingAccountRequests = computed(() =>
  (data.accountRequests || []).filter((r: any) => String(r.status || '').toLowerCase() === 'pending')
)

const historyAccountRequests = computed(() =>
  (data.accountRequests || []).filter((r: any) => String(r.status || '').toLowerCase() !== 'pending')
)

const filteredAccountHistory = computed(() => {
  const kw = accountSearch.value.trim().toLowerCase()
  return historyAccountRequests.value.filter((r: any) => {
    if (accountStatusFilter.value !== 'all' && r.status !== accountStatusFilter.value) return false
    if (!kw) return true
    return [r.req_id, r.club_name, r.email, r.applicant].some((v) =>
      String(v || '').toLowerCase().includes(kw)
    )
  })
})

const adminCalendarSlots = computed(() => {
  const result: any[] = []
  const seen = new Set<string>()
  ;(data.calendarEvents || []).forEach((ev: any) => {
    if (!ev?.date || !ev?.time) return
    seen.add(`${ev.date}_${ev.time}`)
    result.push({
      id: ev.id,
      date: ev.date,
      time: ev.time,
      label: ev.label || '不開放（社務部行程）',
      editable: true
    })
  })
  ;(data.consultations || [])
    .filter((c: any) => c.status === '已確認' && c.confirmed_slot)
    .forEach((c: any) => {
      const m = String(c.confirmed_slot).match(/(\d{4}-\d{2}-\d{2}).*?(\d{2}:\d{2}\s*[~-]\s*\d{2}:\d{2})/)
      if (!m) return
      const time = m[2].replace(/\s+/g, '')
      const key = `${m[1]}_${time}`
      if (seen.has(key)) return
      const prefix = c.type === 'admin' ? '[行政]' : '[創社]'
      result.push({
        date: m[1],
        time,
        label: `${prefix} ${c.club_or_name}`,
        type: c.type,
        editable: false
      })
    })
  return result
})

function getClubWhitelistInfo(clubId: string) {
  const rows = (data.whitelist || []).filter((w: any) => w.club_id === clubId)
  return rows.find((w: any) => String(w.status).toLowerCase() === 'active') || rows[rows.length - 1] || {}
}

function getClubStatus(clubId: string): 'active' | 'inactive' {
  const wl = (data.whitelist || []).find(
    (w: any) => w.club_id === clubId && String(w.status).toLowerCase() === 'active'
  )
  return wl ? 'active' : 'inactive'
}

function getClubEvents(clubId: string) {
  return (data.clubEvents || []).filter((e: any) => e.club_id === clubId)
}

const filteredClubs = computed(() => {
  const kw = clubSearch.value.trim().toLowerCase()
  const list = (data.clubs || []).filter((cl: any) => {
    if (clubCategoryFilter.value !== 'all' && (cl.category || '未分類') !== clubCategoryFilter.value) {
      return false
    }
    if (kw && !String(cl.club_name || '').toLowerCase().includes(kw)) return false
    return true
  })
  return [...list].sort((a: any, b: any) => {
    let va = ''
    let vb = ''
    if (clubSortField.value === 'status') {
      va = getClubStatus(a.club_id)
      vb = getClubStatus(b.club_id)
    } else if (clubSortField.value === 'category') {
      va = a.category || ''
      vb = b.category || ''
    } else {
      va = a.club_name || ''
      vb = b.club_name || ''
    }
    const cmp = String(va).localeCompare(String(vb), 'zh-Hant')
    return clubSortAsc.value ? cmp : -cmp
  })
})

function toggleClubSort(field: 'club_name' | 'category' | 'status') {
  if (clubSortField.value === field) {
    clubSortAsc.value = !clubSortAsc.value
  } else {
    clubSortField.value = field
    clubSortAsc.value = true
  }
}

function resetClubFilters() {
  clubCategoryFilter.value = 'all'
  clubSearch.value = ''
}

function openClubModal(cl: any | null) {
  if (cl) {
    const wl = getClubWhitelistInfo(cl.club_id)
    Object.assign(clubForm, {
      club_id: cl.club_id,
      club_name: cl.club_name,
      category: cl.category || '未分類',
      whitelist_status: getClubStatus(cl.club_id),
      email: wl.email || '',
      intro: cl.intro || ''
    })
  } else {
    Object.assign(clubForm, {
      club_id: '',
      club_name: '',
      category: '學術性',
      whitelist_status: 'active',
      email: '',
      intro: ''
    })
  }
  clubModalOpen.value = true
}

async function runAdminAction(key: string, label: string, fn: () => Promise<void>) {
  if (busyMap[key]) return
  busyMap[key] = true
  busyMessage.value = `${label}（請勿重複點擊或關閉視窗）...`
  try {
    await fn()
  } catch (e: any) {
    toast.value = `操作失敗：${e?.message || '請稍後再試'}`
  } finally {
    busyMap[key] = false
    busyMessage.value = ''
  }
}

async function loadDashboard() {
  if (!isAdmin.value) return
  await runAdminAction('refresh', '正在從 Google Sheets 載入最新資料', async () => {
    const [res, ann] = await Promise.all([
      callGas<any>('adminGetDashboard'),
      fetchAnnouncements().catch(() => null)
    ])
    if (ann?.syncStatus === 'error' && ann?.syncError) {
      notionSyncError.value = ann.syncError
    } else {
      notionSyncError.value = ''
    }
    Object.assign(data, res)
    noticeDraft.value = res.consultationNotice || ''
  })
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
  await runAdminAction('acc:' + req_id, '正在審核帳號申請並寄發通知信', async () => {
    await callGas('adminReviewAccountRequest', { req_id, decision })
    toast.value = `帳號申請 ${req_id} 已更新為 ${decision}`
    await loadDashboard()
  })
}

async function updateSubsidy(app_id: string, patch: Record<string, string>) {
  await runAdminAction('sub:' + app_id, '正在更新補助案件狀態並寄發通知信', async () => {
    await callGas('adminUpdateSubsidyStatus', { app_id, ...patch })
    toast.value = `補助案件 ${app_id} 狀態已更新並寄發通知信`
    await loadDashboard()
  })
}

async function reviewLoan(loan_id: string, status: string) {
  await runAdminAction('loan:' + loan_id, '正在更新器材借用狀態並寄發通知信', async () => {
    await callGas('adminReviewLoan', { loan_id, status })
    toast.value = `器材借用 ${loan_id} 已更新為 ${status}`
    await loadDashboard()
  })
}

async function saveEquipment(eq: any) {
  await runAdminAction('eq:' + eq.equip_id, '正在儲存器材庫存', async () => {
    await callGas('adminSaveEquipment', eq)
    toast.value = `器材「${eq.name}」庫存已更新`
    await loadDashboard()
  })
}

async function addEquipment() {
  if (!newEquip.name) return
  await runAdminAction('eq:new', '正在新增器材項目', async () => {
    await callGas('adminSaveEquipment', newEquip)
    toast.value = `已新增器材「${newEquip.name}」`
    Object.assign(newEquip, { name: '', total_qty: 1, note: '' })
    await loadDashboard()
  })
}

async function saveConsultationNotice() {
  if (savingNotice.value) return
  savingNotice.value = true
  await runAdminAction('notice', '正在儲存諮詢預約頁面公告', async () => {
    try {
      await callGas('adminUpdateSettings', { consultation_notice: noticeDraft.value })
      toast.value = '諮詢預約頁面公告已更新並即時生效！'
    } finally {
      savingNotice.value = false
    }
  })
}

async function confirmConsult(consult_id: string, confirmed_slot: string) {
  await runAdminAction('con:' + consult_id, '正在核准預約、寫入共用日曆並寄發通知信', async () => {
    await callGas('adminConfirmConsultation', { consult_id, confirmed_slot, status: '已確認' })
    toast.value = `諮詢預約 ${consult_id} 已確認為「${confirmed_slot}」並寫入共用日曆！`
    await loadDashboard()
  })
}

async function rejectConsult(consult_id: string) {
  if (!confirm('確定婉拒此諮詢預約？')) return
  await runAdminAction('con:' + consult_id, '正在更新預約為婉拒並寄發通知信', async () => {
    await callGas('adminConfirmConsultation', { consult_id, confirmed_slot: '', status: '已婉拒' })
    toast.value = `諮詢預約 ${consult_id} 已更新為「已婉拒」並寄發通知信`
    await loadDashboard()
  })
}

async function submitClubModal() {
  await runAdminAction('clubModal', '正在儲存社團資料', async () => {
    await callGas('adminUpdateClub', { ...clubForm })
    clubModalOpen.value = false
    toast.value = `社團「${clubForm.club_name}」資料已儲存（請點擊「更新公開網站」同步前台）`
    await loadDashboard()
  })
}

async function saveClubEventAdmin(ev: any) {
  await runAdminAction('evt:' + ev.event_id, '正在更新活動資料', async () => {
    await callGas('adminUpdateClubEvent', {
      event_id: ev.event_id,
      title: ev.title,
      event_date: ev.event_date,
      location: ev.location,
      desc: ev.desc
    })
    toast.value = `活動「${ev.title}」已更新`
    await loadDashboard()
  })
}

async function deleteClubEventAdmin(event_id: string) {
  if (!confirm('確定刪除／下架此社團活動？')) return
  await runAdminAction('evt:' + event_id, '正在刪除活動與圖片', async () => {
    await callGas('adminDeleteClubEvent', { event_id })
    toast.value = `活動 ${event_id} 已刪除`
    await loadDashboard()
  })
}

async function addCalendarEvent(payload: { date: string; startTime: string; endTime: string; title: string }) {
  await runAdminAction('cal', '正在新增日曆行程並覆核最新日曆', async () => {
    const res = await callGas<{ ok: boolean; calendarEvents?: any[] }>('adminAddCalendarEvent', payload)
    if (Array.isArray(res?.calendarEvents)) {
      data.calendarEvents = res.calendarEvents
    } else {
      await loadDashboard()
    }
    toast.value = `已新增 ${payload.date} ${payload.startTime}~${payload.endTime} 行事曆行程`
  })
}

async function addCalendarEventsBatch(payload: {
  startDate: string
  endDate: string
  weekdays: number[]
  startTime: string
  endTime: string
  title: string
}) {
  await runAdminAction('cal', '正在批次新增日曆行程並覆核最新日曆', async () => {
    const res = await callGas<{ ok: boolean; count: number; calendarEvents?: any[] }>('adminAddCalendarEventsBatch', payload)
    if (Array.isArray(res?.calendarEvents)) {
      data.calendarEvents = res.calendarEvents
    } else {
      await loadDashboard()
    }
    toast.value = `已一次建立 ${res?.count || 0} 筆不開放／行事曆行程（${payload.startTime}~${payload.endTime}）`
  })
}

async function deleteCalendarEvent(eventId: string) {
  if (!confirm('確定從共用 Google 日曆刪除此筆行程？')) return
  await runAdminAction('cal', '正在刪除日曆行程並覆核最新日曆', async () => {
    const res = await callGas<{ ok: boolean; calendarEvents?: any[] }>('adminDeleteCalendarEvent', { eventId })
    if (Array.isArray(res?.calendarEvents)) {
      data.calendarEvents = res.calendarEvents
    } else {
      await loadDashboard()
    }
    toast.value = '已從共用 Google 日曆刪除該行程'
  })
}

async function deployClubChanges() {
  await runAdminAction('deploy', '正在觸發 GitHub Actions 重建公開網站', async () => {
    const res = await callGas<{ ok: boolean; message: string }>('adminTriggerSiteDeploy')
    toast.value = res.message
  })
}

async function addAdmin() {
  await runAdminAction('admin:add', '正在新增社務部管理員', async () => {
    await callGas('adminAddAdmin', newAdmin)
    toast.value = `已新增管理員 ${newAdmin.email}`
    Object.assign(newAdmin, { email: '', name: '', role: 'admin' })
    await loadDashboard()
  })
}

async function removeAdmin(email: string) {
  if (!confirm(`確定移除管理員 ${email}？`)) return
  await runAdminAction('admin:rm:' + email, '正在移除管理員權限', async () => {
    await callGas('adminRemoveAdmin', { email })
    toast.value = `已移除管理員 ${email}`
    await loadDashboard()
  })
}

async function runSheetsCleanup() {
  if (!confirm('確定依所選條件清理歷史資料並壓縮空白列？（待審核、借出中、未結案資料均不會被刪除）')) return
  await runAdminAction('cleanup', '正在清理歷史資料並壓縮試算表空白列', async () => {
    const res = await callGas<{ ok: boolean; message: string }>('adminCleanupSheets', cleanupForm)
    toast.value = res.message
    await loadDashboard()
  })
}

async function syncNotion() {
  if (syncing.value) return
  syncing.value = true
  await runAdminAction('notion', '正在觸發 Notion 公告同步重建', async () => {
    try {
      const res = await callGas<{ ok: boolean; message: string }>('adminTriggerNotionSync')
      toast.value = res.message
    } finally {
      syncing.value = false
    }
  })
}

function usagePercent(used: number, limit: number): number {
  if (!limit || limit <= 0) return 0
  return Math.min(100, Math.round((Number(used || 0) / limit) * 1000) / 10)
}

function usageColor(pct: number): string {
  if (pct >= 80) return '#dc2626'
  if (pct >= 60) return '#d97706'
  return '#059669'
}

async function fetchSystemUsage() {
  if (usageLoading.value || usageCooldown.value > 0) return
  usageLoading.value = true
  usageError.value = ''
  try {
    const res = await callGas<any>('adminGetSystemUsage')
    usageData.value = res
    if (deployCooldownTimer) clearInterval(deployCooldownTimer)
    const remain = Number(res?.appsScript?.cooldownRemainSec || 0)
    if (remain > 0) {
      deployCooldownEndAt.value = Date.now() + remain * 1000
      deployCooldownRemain.value = remain
      deployCooldownTimer = setInterval(() => {
        const left = Math.max(0, Math.ceil((deployCooldownEndAt.value - Date.now()) / 1000))
        deployCooldownRemain.value = left
        if (left <= 0) {
          clearInterval(deployCooldownTimer)
          deployCooldownTimer = null
        }
      }, 1000)
    } else {
      deployCooldownEndAt.value = 0
      deployCooldownRemain.value = 0
    }
    usageCooldown.value = 10
    if (usageTimer) clearInterval(usageTimer)
    usageTimer = setInterval(() => {
      usageCooldown.value -= 1
      if (usageCooldown.value <= 0) {
        usageCooldown.value = 0
        clearInterval(usageTimer)
        usageTimer = null
      }
    }, 1000)
  } catch (e: any) {
    usageError.value = e.message || '無法取得系統用量（請確認已更新部署最新版 Apps Script）'
  } finally {
    usageLoading.value = false
  }
}

onBeforeUnmount(() => {
  if (usageTimer) clearInterval(usageTimer)
  if (deployCooldownTimer) clearInterval(deployCooldownTimer)
})

watch(isAdmin, (v) => { if (v) loadDashboard() }, { immediate: true })
</script>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.52);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 16px;
}
.modal-card {
  background: #fff;
  border-radius: 12px;
  padding: 22px;
  width: 100%;
  max-width: 560px;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: 0 20px 45px rgba(15, 23, 42, 0.25);
}
</style>
