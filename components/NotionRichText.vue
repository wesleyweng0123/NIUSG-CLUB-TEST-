<template>
  <template v-if="Array.isArray(spans) && spans.length > 0">
    <template v-for="(s, idx) in spans" :key="idx">
      <NuxtLink
        v-if="s.internalPageId"
        :to="buildInternalTo(s)"
        :class="spanClasses(s)"
      >
        {{ s.text }}
      </NuxtLink>
      <a
        v-else-if="safeHref(s.href)"
        :href="safeHref(s.href)"
        target="_blank"
        rel="noopener noreferrer"
        :class="spanClasses(s)"
        style="word-break: break-all;"
      >
        {{ s.text }}
      </a>
      <code v-else-if="s.code" class="notion-inline-code">{{ s.text }}</code>
      <span v-else :class="spanClasses(s)">{{ s.text }}</span>
    </template>
  </template>
  <template v-else>{{ fallback || '' }}</template>
</template>

<script setup lang="ts">
export interface NotionSpan {
  text: string
  href?: string
  internalPageId?: string
  internalBlockId?: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strikethrough?: boolean
  code?: boolean
}

defineProps<{
  spans?: NotionSpan[]
  fallback?: string
}>()

function safeHref(raw?: string) {
  const s = String(raw || '').trim()
  return /^https?:\/\//i.test(s) ? s : ''
}

function buildInternalTo(s: NotionSpan) {
  return {
    path: '/announcements',
    query: { id: s.internalPageId },
    hash: s.internalBlockId ? `#block-${s.internalBlockId}` : undefined
  }
}

function spanClasses(s: NotionSpan) {
  return {
    'rt-bold': Boolean(s.bold),
    'rt-italic': Boolean(s.italic),
    'rt-underline': Boolean(s.underline),
    'rt-strike': Boolean(s.strikethrough),
    'notion-inline-code': Boolean(s.code)
  }
}
</script>

<style scoped>
.rt-bold { font-weight: 700; }
.rt-italic { font-style: italic; }
.rt-underline { text-decoration: underline; }
.rt-strike { text-decoration: line-through; }
.notion-inline-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.86em;
  background: var(--bg-subtle);
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid var(--border);
}
</style>
