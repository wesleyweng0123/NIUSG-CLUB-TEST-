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

    <article v-for="item in filtered" :id="item.id" :key="item.id" class="card">
      <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px; flex-wrap: wrap;">
        <span v-if="item.pinned" class="badge badge-red">置頂</span>
        <span class="badge badge-blue">{{ item.category }}</span>
        <span style="font-size: 0.85rem; color: var(--muted);">{{ item.date }}</span>
      </div>
      <h2 style="margin: 0 0 10px; font-size: 1.25rem;">{{ item.title }}</h2>

      <div v-if="Array.isArray(item.blocks) && item.blocks.length > 0" style="display: flex; flex-direction: column; gap: 8px;">
        <template v-for="b in item.blocks" :key="b.id">
          <h3 v-if="b.type === 'heading_1'" style="margin: 12px 0 4px; font-size: 1.15rem;">{{ b.text }}</h3>
          <h4 v-else-if="b.type === 'heading_2'" style="margin: 10px 0 4px; font-size: 1.05rem;">{{ b.text }}</h4>
          <h5 v-else-if="b.type === 'heading_3'" style="margin: 8px 0 2px; font-size: 0.98rem;">{{ b.text }}</h5>
          <div v-else-if="b.type === 'bulleted_list_item'" style="padding-left: 16px;">• {{ b.text }}</div>
          <div v-else-if="b.type === 'numbered_list_item'" style="padding-left: 16px;">▪ {{ b.text }}</div>
          <div v-else-if="b.type === 'callout'" class="alert alert-info" style="margin: 4px 0;">
            {{ b.icon || '💡' }} {{ b.text }}
          </div>
          <blockquote
            v-else-if="b.type === 'quote'"
            style="margin: 4px 0; padding: 8px 14px; border-left: 3px solid var(--primary); background: #f8fafc; color: var(--muted);"
          >
            {{ b.text }}
          </blockquote>
          <hr v-else-if="b.type === 'divider'" style="border: 0; border-top: 1px solid var(--border); width: 100%;" />
          <figure v-else-if="b.type === 'image'" style="margin: 6px 0;">
            <img
              :src="resolveImgSrc(b)"
              :alt="b.caption || item.title"
              style="max-width: 100%; border-radius: 8px; border: 1px solid var(--border);"
            />
            <figcaption v-if="b.caption" style="font-size: 0.85rem; color: var(--muted); margin-top: 4px;">
              {{ b.caption }}
            </figcaption>
          </figure>
          <p v-else style="margin: 0; white-space: pre-line;">{{ b.text }}</p>
        </template>
      </div>
      <p v-else style="white-space: pre-line; margin: 0; color: var(--text);">
        {{ item.content || item.summary }}
      </p>

      <div v-if="item.externalUrl" style="margin-top: 12px;">
        <a :href="item.externalUrl" target="_blank" rel="noopener" class="btn btn-outline btn-sm">
          開啟相關連結 ↗
        </a>
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
const config = useRuntimeConfig()
const base = (config.app.baseURL || '/').replace(/\/$/, '')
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
  return [...list].sort((a, b) => {
    if (Number(b.pinned) !== Number(a.pinned)) return Number(b.pinned) - Number(a.pinned)
    return (b.order || 0) - (a.order || 0)
  })
})

function resolveImgSrc(block: any) {
  if (!block?.src) return ''
  if (block.external || /^https?:\/\//.test(block.src)) return block.src
  return `${base}/${String(block.src).replace(/^\//, '')}`
}

onMounted(async () => {
  const data = await fetchAnnouncements()
  items.value = data.items || []
})
</script>
