<template>
  <div class="cal-wrap">
    <div class="cal-header">
      <button type="button" class="btn btn-outline btn-sm" @click="shiftMonth(-1)">◀ 上個月</button>
      <div style="font-weight: 700; font-size: 1.05rem;">
        {{ viewYear }} 年 {{ viewMonth + 1 }} 月
      </div>
      <div style="display: flex; gap: 6px;">
        <button type="button" class="btn btn-outline btn-sm" @click="goToday">本月</button>
        <button type="button" class="btn btn-outline btn-sm" @click="shiftMonth(1)">下個月 ▶</button>
      </div>
    </div>

    <div class="cal-weekdays">
      <div v-for="w in ['日', '一', '二', '三', '四', '五', '六']" :key="w" class="cal-wday">
        {{ w }}
      </div>
    </div>

    <div class="cal-grid">
      <div
        v-for="(cell, idx) in cells"
        :key="idx"
        class="cal-cell"
        :class="{
          'cal-empty': !cell.dateStr,
          'cal-today': cell.dateStr === todayStr,
          'cal-selected': cell.dateStr && cell.dateStr === selectedDate
        }"
        @click="cell.dateStr && (selectedDate = cell.dateStr)"
      >
        <template v-if="cell.dateStr">
          <div class="cal-day-num">{{ cell.day }}</div>
          <div class="cal-events">
            <div
              v-for="(ev, i) in cell.events.slice(0, 3)"
              :key="i"
              class="cal-tag"
              :class="adminMode ? 'cal-tag-admin' : 'cal-tag-busy'"
              :title="`${ev.time} ${ev.label || ''}`"
            >
              {{ ev.time }} {{ ev.label || '已預約' }}
            </div>
            <div v-if="cell.events.length > 3" class="cal-more">
              +{{ cell.events.length - 3 }} 筆
            </div>
          </div>
        </template>
      </div>
    </div>

    <div v-if="selectedDate" class="cal-detail">
      <strong>{{ selectedDate }} {{ adminMode ? '已排定諮詢行程' : '已預約／不開放時段' }}：</strong>
      <div v-if="selectedEvents.length === 0" style="color: var(--muted); font-size: 0.9rem; margin-top: 4px;">
        本日目前尚無已排定之諮詢時段（可自由挑選開放整點預約）。
      </div>
      <ul v-else style="margin: 6px 0 0; padding-left: 18px; font-size: 0.9rem;">
        <li
          v-for="(ev, idx) in selectedEvents"
          :key="ev.id || idx"
          style="display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 3px 0;"
        >
          <span>
            <code>{{ ev.time }}</code> — {{ ev.label || '已預約' }}
          </span>
          <button
            v-if="adminMode && ev.editable && ev.id"
            type="button"
            class="btn btn-danger btn-sm"
            style="padding: 2px 8px; font-size: 0.76rem;"
            :disabled="busy"
            @click="$emit('delete-event', ev.id)"
          >
            刪除
          </button>
        </li>
      </ul>

      <form
        v-if="adminMode"
        class="cal-admin-form"
        @submit.prevent="submitNewEvent"
      >
        <div class="form-group" style="margin: 0;">
          <label style="font-size: 0.8rem;">開始時間</label>
          <select v-model="newEvent.startTime" :disabled="busy">
            <option v-for="h in hourOptions.slice(0, -1)" :key="h" :value="h">{{ h }}</option>
          </select>
        </div>
        <div class="form-group" style="margin: 0;">
          <label style="font-size: 0.8rem;">結束時間</label>
          <select v-model="newEvent.endTime" :disabled="busy">
            <option v-for="h in endHourOptions" :key="h" :value="h">{{ h }}</option>
          </select>
        </div>
        <div class="form-group" style="margin: 0;">
          <label style="font-size: 0.8rem;">行程名稱／不開放原因</label>
          <input
            v-model="newEvent.title"
            type="text"
            required
            placeholder="例如：不開放（社務部例會）"
            :disabled="busy"
          />
        </div>
        <button type="submit" class="btn btn-sm" style="height: 37px;" :disabled="busy">
          {{ busy ? '處理中...' : '＋ 新增至日曆' }}
        </button>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
export interface CalendarSlotItem {
  id?: string
  date: string
  time: string
  label?: string
  type?: string
  editable?: boolean
}

const props = withDefaults(
  defineProps<{
    slots: CalendarSlotItem[]
    adminMode?: boolean
    busy?: boolean
  }>(),
  { adminMode: false, busy: false }
)

const emit = defineEmits<{
  (e: 'add-event', payload: { date: string; startTime: string; endTime: string; title: string }): void
  (e: 'delete-event', eventId: string): void
}>()

const hourOptions = Array.from({ length: 13 }, (_, i) => `${String(10 + i).padStart(2, '0')}:00`)
const newEvent = reactive({
  startTime: '12:00',
  endTime: '13:00',
  title: '不開放（社務部行程）'
})

const endHourOptions = computed(() =>
  hourOptions.filter((h) => h > newEvent.startTime)
)

watch(
  () => newEvent.startTime,
  (val) => {
    if (newEvent.endTime <= val) {
      const next = endHourOptions.value[0]
      if (next) newEvent.endTime = next
    }
  }
)

function submitNewEvent() {
  if (!selectedDate.value || props.busy) return
  emit('add-event', {
    date: selectedDate.value,
    startTime: newEvent.startTime,
    endTime: newEvent.endTime,
    title: newEvent.title.trim() || '不開放（社務部行程）'
  })
}

const now = new Date()
const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
const viewYear = ref(now.getFullYear())
const viewMonth = ref(now.getMonth())
const selectedDate = ref(todayStr)

function shiftMonth(delta: number) {
  const d = new Date(viewYear.value, viewMonth.value + delta, 1)
  viewYear.value = d.getFullYear()
  viewMonth.value = d.getMonth()
}

function goToday() {
  viewYear.value = now.getFullYear()
  viewMonth.value = now.getMonth()
  selectedDate.value = todayStr
}

const slotsByDate = computed(() => {
  const map: Record<string, CalendarSlotItem[]> = {}
  ;(props.slots || []).forEach((s) => {
    if (!s?.date) return
    if (!map[s.date]) map[s.date] = []
    map[s.date].push(s)
  })
  Object.keys(map).forEach((d) => {
    map[d].sort((a, b) => String(a.time).localeCompare(String(b.time)))
  })
  return map
})

const cells = computed(() => {
  const firstDow = new Date(viewYear.value, viewMonth.value, 1).getDay()
  const daysInMonth = new Date(viewYear.value, viewMonth.value + 1, 0).getDate()
  const list: Array<{ day?: number; dateStr?: string; events: CalendarSlotItem[] }> = []

  for (let i = 0; i < firstDow; i++) {
    list.push({ events: [] })
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${viewYear.value}-${String(viewMonth.value + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    list.push({
      day: d,
      dateStr,
      events: slotsByDate.value[dateStr] || []
    })
  }
  while (list.length % 7 !== 0) {
    list.push({ events: [] })
  }
  return list
})

const selectedEvents = computed(() => {
  return selectedDate.value ? (slotsByDate.value[selectedDate.value] || []) : []
})
</script>

<style scoped>
.cal-wrap {
  width: 100%;
}
.cal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
  flex-wrap: wrap;
  gap: 8px;
}
.cal-weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  background: var(--bg-subtle);
  border: 1px solid var(--border);
  border-bottom: none;
  border-radius: 8px 8px 0 0;
}
.cal-wday {
  text-align: center;
  padding: 6px 4px;
  font-weight: 700;
  font-size: 0.85rem;
  color: var(--muted);
}
.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  border-left: 1px solid var(--border);
  border-top: 1px solid var(--border);
}
.cal-cell {
  min-height: 82px;
  padding: 5px;
  border-right: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  background: #fff;
  cursor: pointer;
  transition: background 0.12s;
}
.cal-cell:hover:not(.cal-empty) {
  background: var(--bg);
}
.cal-empty {
  background: var(--bg);
  cursor: default;
}
.cal-today {
  background: var(--primary-light);
}
.cal-selected {
  outline: 2px solid var(--primary);
  outline-offset: -2px;
}
.cal-day-num {
  font-size: 0.82rem;
  font-weight: 700;
  margin-bottom: 4px;
  color: var(--text);
}
.cal-events {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.cal-tag {
  font-size: 0.72rem;
  line-height: 1.25;
  padding: 2px 4px;
  border-radius: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cal-tag-busy {
  background: #fef3f2;
  color: #b42318;
}
.cal-tag-admin {
  background: var(--primary-light);
  color: var(--primary);
}
.cal-more {
  font-size: 0.72rem;
  color: var(--muted);
}
.cal-detail {
  margin-top: 12px;
  padding: 10px 14px;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
}
.cal-admin-form {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed var(--border-strong);
  display: grid;
  grid-template-columns: 0.9fr 0.9fr 1.6fr auto;
  gap: 8px;
  align-items: end;
}
@media (max-width: 640px) {
  .cal-header {
    gap: 8px;
  }
  .cal-cell {
    min-height: 58px;
    padding: 3px;
  }
  .cal-day-num {
    font-size: 0.74rem;
    margin-bottom: 2px;
  }
  .cal-tag {
    font-size: 0.65rem;
    padding: 1px 3px;
  }
  .cal-detail {
    padding: 10px;
  }
  .cal-admin-form {
    grid-template-columns: 1fr 1fr;
  }
  .cal-admin-form > :nth-child(3),
  .cal-admin-form > :nth-child(4) {
    grid-column: 1 / -1;
  }
  .cal-admin-form > :nth-child(4) {
    width: 100%;
  }
}
</style>
