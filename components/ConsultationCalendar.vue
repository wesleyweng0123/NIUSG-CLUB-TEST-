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
        <li v-for="(ev, idx) in selectedEvents" :key="idx">
          <code>{{ ev.time }}</code> — {{ ev.label || '已預約' }}
        </li>
      </ul>
    </div>
  </div>
</template>

<script setup lang="ts">
export interface CalendarSlotItem {
  date: string
  time: string
  label?: string
  type?: string
}

const props = withDefaults(
  defineProps<{
    slots: CalendarSlotItem[]
    adminMode?: boolean
  }>(),
  { adminMode: false }
)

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
</style>
