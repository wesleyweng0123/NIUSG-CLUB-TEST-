<template>
  <div>
    <h1>📢 系統公告與補助核銷說明</h1>
    <div style="display: flex; gap: 8px; margin-bottom: 16px; flex-wrap: wrap;">
      <button
        v-for="cat in categories"
        :key="cat"
        class="btn btn-sm"
        :class="selectedCategory === cat ? '' : 'btn-outline'"
        @click="selectedCategory = cat"
      >
        {{ cat }}
      </button>
    </div>

    <div v-if="filtered.length === 0" class="card">目前此分類尚無公告。</div>

    <article v-for="item in filtered" :key="item.id" class="card">
      <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px;">
        <span v-if="item.pinned" class="badge badge-red">置頂</span>
        <span class="badge badge-blue">{{ item.category }}</span>
        <span style="font-size: 0.85rem; color: var(--muted);">{{ item.date }}</span>
      </div>
      <h2 style="margin: 0 0 8px; font-size: 1.25rem;">{{ item.title }}</h2>
      <p style="white-space: pre-line; margin: 0; color: var(--text);">{{ item.content || item.summary }}</p>
    </article>
  </div>
</template>

<script setup lang="ts">
const { fetchAnnouncements } = useStaticData()
const items = ref<any[]>([])
const selectedCategory = ref('全部')

const categories = computed(() => {
  const set = new Set<string>(['全部'])
  items.value.forEach((i) => set.add(i.category || '一般公告'))
  return Array.from(set)
})

const filtered = computed(() => {
  const list = selectedCategory.value === '全部'
    ? items.value
    : items.value.filter((i) => (i.category || '一般公告') === selectedCategory.value)
  return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned))
})

onMounted(async () => {
  const data = await fetchAnnouncements()
  items.value = data.items || []
})
</script>
