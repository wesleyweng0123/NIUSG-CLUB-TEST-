<template>
  <div class="notion-blocks">
    <template v-for="b in blocks" :key="b.id">
      <h2 v-if="b.type === 'heading_1'" :id="b.anchorId" class="nb-h1">
        <NotionRichText :spans="b.rich" :fallback="b.text" />
      </h2>

      <h3 v-else-if="b.type === 'heading_2'" :id="b.anchorId" class="nb-h2">
        <NotionRichText :spans="b.rich" :fallback="b.text" />
      </h3>

      <h4 v-else-if="b.type === 'heading_3'" :id="b.anchorId" class="nb-h3">
        <NotionRichText :spans="b.rich" :fallback="b.text" />
      </h4>

      <div v-else-if="b.type === 'bulleted_list_item'" :id="b.anchorId" class="nb-list">
        <span class="nb-bullet">•</span>
        <div class="nb-list-content">
          <NotionRichText :spans="b.rich" :fallback="b.text" />
          <div v-if="Array.isArray(b.children) && b.children.length > 0" class="nb-children">
            <NotionBlockRenderer :blocks="b.children" :article-title="articleTitle" />
          </div>
        </div>
      </div>

      <div v-else-if="b.type === 'numbered_list_item'" :id="b.anchorId" class="nb-list">
        <span class="nb-bullet nb-num">{{ getNumberedIndex(blocks, b) }}.</span>
        <div class="nb-list-content">
          <NotionRichText :spans="b.rich" :fallback="b.text" />
          <div v-if="Array.isArray(b.children) && b.children.length > 0" class="nb-children">
            <NotionBlockRenderer :blocks="b.children" :article-title="articleTitle" />
          </div>
        </div>
      </div>

      <div v-else-if="b.type === 'to_do'" :id="b.anchorId" class="nb-todo">
        <input type="checkbox" :checked="Boolean(b.checked)" disabled aria-label="待辦項目" />
        <div class="nb-list-content">
          <span :style="b.checked ? 'text-decoration: line-through; color: var(--muted);' : ''">
            <NotionRichText :spans="b.rich" :fallback="b.text" />
          </span>
          <div v-if="Array.isArray(b.children) && b.children.length > 0" class="nb-children">
            <NotionBlockRenderer :blocks="b.children" :article-title="articleTitle" />
          </div>
        </div>
      </div>

      <details v-else-if="b.type === 'toggle'" :id="b.anchorId" class="nb-toggle">
        <summary>
          <NotionRichText :spans="b.rich" :fallback="b.text" />
        </summary>
        <div v-if="Array.isArray(b.children) && b.children.length > 0" class="nb-toggle-body">
          <NotionBlockRenderer :blocks="b.children" :article-title="articleTitle" />
        </div>
      </details>

      <div v-else-if="b.type === 'callout'" :id="b.anchorId" class="alert alert-info nb-callout">
        <div v-if="b.icon || b.text" class="nb-callout-head">
          <span v-if="b.icon" style="margin-right: 6px;">{{ b.icon }}</span>
          <NotionRichText :spans="b.rich" :fallback="b.text" />
        </div>
        <div v-if="Array.isArray(b.children) && b.children.length > 0" class="nb-callout-children">
          <NotionBlockRenderer :blocks="b.children" :article-title="articleTitle" />
        </div>
      </div>

      <blockquote v-else-if="b.type === 'quote'" :id="b.anchorId" class="nb-quote">
        <NotionRichText :spans="b.rich" :fallback="b.text" />
        <div v-if="Array.isArray(b.children) && b.children.length > 0" class="nb-children">
          <NotionBlockRenderer :blocks="b.children" :article-title="articleTitle" />
        </div>
      </blockquote>

      <pre v-else-if="b.type === 'code'" :id="b.anchorId" class="nb-code"><code>{{ b.text }}</code></pre>

      <hr v-else-if="b.type === 'divider'" :id="b.anchorId" style="border: 0; border-top: 1px solid var(--border); width: 100%;" />

      <div v-else-if="b.type === 'table' && Array.isArray(b.rows) && b.rows.length > 0" :id="b.anchorId" class="table-wrap nb-table-wrap">
        <table>
          <thead v-if="b.hasColumnHeader">
            <tr>
              <th v-for="(cell, cIdx) in b.rows[0]" :key="cIdx">
                <NotionRichText :spans="cell" />
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, rIdx) in (b.hasColumnHeader ? b.rows.slice(1) : b.rows)" :key="rIdx">
              <component
                :is="b.hasRowHeader && cIdx === 0 ? 'th' : 'td'"
                v-for="(cell, cIdx) in row"
                :key="cIdx"
              >
                <NotionRichText :spans="cell" />
              </component>
            </tr>
          </tbody>
        </table>
      </div>

      <template v-else-if="b.type === 'bookmark' || b.type === 'link_to_page'">
        <NuxtLink
          v-if="b.internalPageId"
          :id="b.anchorId"
          :to="{
            path: '/announcements',
            query: { id: b.internalPageId },
            hash: b.internalBlockId ? `#block-${b.internalBlockId}` : undefined
          }"
          class="nb-bookmark"
        >
          <div style="min-width: 0;">
            <div style="font-weight: 600; color: var(--primary);">
              {{ b.title || b.caption || '站內相關公告' }}
            </div>
            <div style="font-size: 0.8rem; color: var(--muted);">點此前往站內公告內容</div>
          </div>
          <AppIcon name="arrow-right" :size="16" style="color: var(--primary);" />
        </NuxtLink>

        <a
          v-else-if="safeUrl(b.url)"
          :id="b.anchorId"
          :href="safeUrl(b.url)"
          target="_blank"
          rel="noopener noreferrer"
          class="nb-bookmark"
        >
          <div style="min-width: 0;">
            <div style="font-weight: 600; color: var(--primary);">
              {{ b.title || b.caption || safeUrl(b.url) }}
            </div>
            <div style="font-size: 0.8rem; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              {{ safeUrl(b.url) }}
            </div>
          </div>
          <AppIcon name="external-link" :size="16" style="color: var(--primary);" />
        </a>
      </template>

      <figure v-else-if="b.type === 'image'" :id="b.anchorId" style="margin: 6px 0;">
        <img
          :src="resolveImgSrc(b)"
          :alt="b.caption || articleTitle || '公告圖片'"
          style="max-width: 100%; border-radius: 8px; border: 1px solid var(--border);"
        />
        <figcaption v-if="b.caption" style="font-size: 0.85rem; color: var(--muted); margin-top: 4px;">
          {{ b.caption }}
        </figcaption>
      </figure>

      <div v-else :id="b.anchorId">
        <p v-if="b.text" style="margin: 0; white-space: pre-line;">
          <NotionRichText :spans="b.rich" :fallback="b.text" />
        </p>
        <div v-if="Array.isArray(b.children) && b.children.length > 0" class="nb-children">
          <NotionBlockRenderer :blocks="b.children" :article-title="articleTitle" />
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  blocks: any[]
  articleTitle?: string
}>()

const config = useRuntimeConfig()
const base = (config.app.baseURL || '/').replace(/\/$/, '')

function safeUrl(raw?: string) {
  const s = String(raw || '').trim()
  return /^https?:\/\//i.test(s) ? s : ''
}

function resolveImgSrc(block: any) {
  if (!block?.src) return ''
  if (block.external || /^https?:\/\//.test(block.src)) return block.src
  return `${base}/${String(block.src).replace(/^\//, '')}`
}

function getNumberedIndex(list: any[], target: any) {
  const idx = list.indexOf(target)
  let count = 1
  for (let i = idx - 1; i >= 0; i--) {
    if (list[i]?.type === 'numbered_list_item') count++
    else break
  }
  return count
}
</script>

<style scoped>
.notion-blocks {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.nb-h1 {
  margin: 14px 0 4px;
  font-size: 1.25rem;
  scroll-margin-top: 84px;
}
.nb-h2 {
  margin: 12px 0 4px;
  font-size: 1.12rem;
  scroll-margin-top: 84px;
}
.nb-h3 {
  margin: 8px 0 2px;
  font-size: 1rem;
  scroll-margin-top: 84px;
}
.nb-list {
  display: flex;
  gap: 8px;
  padding-left: 12px;
  scroll-margin-top: 84px;
}
.nb-bullet {
  color: var(--primary);
  flex-shrink: 0;
}
.nb-num {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.nb-list-content {
  min-width: 0;
  flex: 1;
}
.nb-children {
  margin-top: 6px;
}
.nb-callout {
  margin: 4px 0;
}
.nb-callout-head {
  font-weight: 500;
}
.nb-callout-children {
  margin-top: 8px;
}
.nb-todo {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding-left: 6px;
  scroll-margin-top: 84px;
}
.nb-todo input {
  width: auto;
  margin-top: 4px;
}
.nb-toggle {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
  padding: 8px 12px;
  scroll-margin-top: 84px;
}
.nb-toggle summary {
  cursor: pointer;
  font-weight: 600;
  color: var(--text);
}
.nb-toggle-body {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
}
.nb-quote {
  margin: 4px 0;
  padding: 8px 14px;
  border-left: 3px solid var(--primary);
  background: var(--bg);
  color: var(--muted);
  scroll-margin-top: 84px;
}
.nb-code {
  margin: 4px 0;
  padding: 12px 14px;
  background: var(--bg-subtle);
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow-x: auto;
  font-size: 0.85rem;
  line-height: 1.55;
  scroll-margin-top: 84px;
}
.nb-table-wrap {
  margin: 4px 0;
  border: 1px solid var(--border);
  border-radius: 8px;
  scroll-margin-top: 84px;
}
.nb-bookmark {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
  text-decoration: none;
  transition: border-color 0.15s ease, background-color 0.15s ease;
  scroll-margin-top: 84px;
}
.nb-bookmark:hover {
  border-color: var(--primary);
  background: var(--primary-light);
  text-decoration: none;
}
</style>
