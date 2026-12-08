<template>
  <div>
    <!-- 單篇公告詳情頁（仿圖四） -->
    <template v-if="activeItem">
      <div
        style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; background: var(--bg-subtle); padding: 10px 16px; border-radius: 8px; margin-bottom: 18px; font-size: 0.9rem; border: 1px solid var(--border);"
      >
        <div style="color: var(--muted);">
          <NuxtLink to="/">首頁</NuxtLink>
          <span style="margin: 0 6px;">/</span>
          <NuxtLink to="/announcements">公告與核銷</NuxtLink>
          <span style="margin: 0 6px;">/</span>
          <span>{{ activeItem.category }}</span>
        </div>
        <NuxtLink to="/announcements" class="btn btn-outline btn-sm">← 返回公告列表</NuxtLink>
      </div>

      <article class="card">
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 10px;">
          <span v-if="activeItem.pinned" class="badge badge-accent">置頂</span>
          <span class="badge badge-blue">{{ activeItem.category }}</span>
        </div>
        <h1 style="margin: 0 0 12px; font-size: 1.45rem; line-height: 1.45;">
          {{ activeItem.date }} 【{{ activeItem.category }}】 {{ activeItem.title }}
        </h1>
        <hr style="border: 0; border-top: 1px solid var(--border); margin: 0 0 18px;" />

        <div v-if="Array.isArray(activeItem.blocks) && activeItem.blocks.length > 0" style="display: flex; flex-direction: column; gap: 10px;">
          <template v-for="b in activeItem.blocks" :key="b.id">
            <h2 v-if="b.type === 'heading_1'" style="margin: 14px 0 4px; font-size: 1.25rem;">{{ b.text }}</h2>
            <h3 v-else-if="b.type === 'heading_2'" style="margin: 12px 0 4px; font-size: 1.12rem;">{{ b.text }}</h3>
            <h4 v-else-if="b.type === 'heading_3'" style="margin: 8px 0 2px; font-size: 1rem;">{{ b.text }}</h4>
            <div v-else-if="b.type === 'bulleted_list_item'" style="padding-left: 18px;">• {{ b.text }}</div>
            <div v-else-if="b.type === 'numbered_list_item'" style="padding-left: 18px;">▪ {{ b.text }}</div>
            <div v-else-if="b.type === 'callout'" class="alert alert-info" style="margin: 4px 0;">
              {{ b.icon || '💡' }} {{ b.text }}
            </div>
            <blockquote
              v-else-if="b.type === 'quote'"
              style="margin: 4px 0; padding: 8px 14px; border-left: 3px solid var(--primary); background: var(--bg); color: var(--muted);"
            >
              {{ b.text }}
            </blockquote>
            <hr v-else-if="b.type === 'divider'" style="border: 0; border-top: 1px solid var(--border); width: 100%;" />
            <figure v-else-if="b.type === 'image'" style="margin: 6px 0;">
              <img
                :src="resolveImgSrc(b)"
                :alt="b.caption || activeItem.title"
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
          {{ activeItem.content || activeItem.summary || '（無內文）' }}
        </p>

        <div v-if="safeExternalUrl" style="margin-top: 18px;">
          <a :href="safeExternalUrl" target="_blank" rel="noopener noreferrer" class="btn btn-sm">
            <span>開啟相關連結</span>
            <AppIcon name="external-link" :size="14" />
          </a>
        </div>
      </article>
    </template>

    <!-- 公告條列清單 -->
    <template v-else>
      <div class="page-header">
        <h1>系統公告與補助核銷說明</h1>
        <p>社務部官方公告、經費補助辦法與各類重要行事通知。</p>
      </div>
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

      <div class="card" style="padding: 8px 20px;">
        <div v-if="filtered.length === 0" style="padding: 18px 0; color: var(--muted);">
          目前此分類尚無公告。
        </div>
        <NuxtLink
          v-for="item in filtered"
          :key="item.id"
          :to="{ path: '/announcements', query: { id: item.id } }"
          class="ann-row"
        >
          <span v-if="item.pinned" class="badge badge-accent" style="flex-shrink: 0;">置頂</span>
          <span class="ann-date tabular">{{ item.date }}</span>
          <span class="ann-title"><span style="color: var(--primary); font-weight: 600;">[{{ item.category }}]</span> {{ item.title }}</span>
        </NuxtLink>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
const route = useRoute()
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

const sortedItems = computed(() => {
  return [...items.value].sort((a, b) => {
    if (Number(b.pinned) !== Number(a.pinned)) return Number(b.pinned) - Number(a.pinned)
    const dateCmp = String(b.date || '').localeCompare(String(a.date || ''))
    if (dateCmp !== 0) return dateCmp
    return String(b.createdTime || '').localeCompare(String(a.createdTime || ''))
  })
})

const filtered = computed(() => {
  return selectedCategory.value === '全部'
    ? sortedItems.value
    : sortedItems.value.filter((i) => (i.category || '一般公告') === selectedCategory.value)
})

const activeItem = computed(() => {
  const qId = String(route.query.id || '')
  if (!qId) return null
  return items.value.find((i) => i.id === qId) || null
})

const safeExternalUrl = computed(() => {
  const raw = String(activeItem.value?.externalUrl || '').trim()
  return /^https?:\/\//i.test(raw) ? raw : ''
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

<style scoped>
.ann-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 6px;
  border-bottom: 1px solid var(--border);
  color: var(--text);
  text-decoration: none;
  transition: background 0.12s;
}
.ann-row:last-child {
  border-bottom: none;
}
.ann-row:hover {
  background: var(--bg);
  color: var(--primary);
  text-decoration: none;
}
.ann-date {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.9rem;
  color: var(--muted);
  flex-shrink: 0;
}
.ann-title {
  font-weight: 500;
  line-height: 1.5;
  min-width: 0;
}
@media (max-width: 640px) {
  .ann-row {
    flex-wrap: wrap;
    row-gap: 4px;
  }
  .ann-title {
    flex: 1 1 100%;
  }
}
</style>
