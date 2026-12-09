import fs from 'node:fs'
import path from 'node:path'

const GAS_API_URL =
  process.env.NUXT_PUBLIC_GAS_API_URL ||
  'https://script.google.com/macros/s/AKfycbxZmDo7-E7Ed4Cwcd9jlRZjRWy3bY_2CtfM2s7IRJkH6MFTwXXAU7gKkjlu9HGcUSXH7A/exec'

function extractNotionId(raw) {
  const s = String(raw || '').trim()
  if (!s) return ''
  // 支援完整 Notion URL（含 ?v=...）或 UUID，擷取前一個 32 碼十六進位 ID
  const clean = s.split('?')[0].split('#')[0]
  const hexMatches = clean.replace(/-/g, '').match(/[0-9a-fA-F]{32}/g)
  return hexMatches && hexMatches.length > 0 ? hexMatches[hexMatches.length - 1] : s
}

const NOTION_TOKEN = String(process.env.NOTION_TOKEN || '').trim()
const NOTION_DATABASE_ID = extractNotionId(process.env.NOTION_DATABASE_ID || '')

const dataDir = path.resolve('public/data')
const notionImgDir = path.resolve('public/images/notion')
fs.mkdirSync(dataDir, { recursive: true })
fs.mkdirSync(notionImgDir, { recursive: true })

async function syncGasPublicData() {
  const target = path.join(dataDir, 'site-data.json')
  try {
    const res = await fetch(`${GAS_API_URL}?action=exportPublicData`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const json = await res.json()
    if (!json.ok) throw new Error(json.error || 'GAS export failed')
    fs.writeFileSync(target, JSON.stringify(json, null, 2), 'utf-8')
    console.log(`[sync] Exported GAS public data -> ${target}`)
  } catch (err) {
    console.warn(`[sync] GAS export skipped/fallback: ${err.message}`)
    if (!fs.existsSync(target)) {
      fs.writeFileSync(
        target,
        JSON.stringify(
          {
            ok: true,
            generatedAt: new Date().toISOString(),
            bulletinFolderId: '',
            consultationNotice: '',
            whitelist: [],
            clubs: [],
            events: []
          },
          null,
          2
        ),
        'utf-8'
      )
    }
  }
}

async function fetchWithBackoff(url, options, retries = 3) {
  for (let i = 0; i <= retries; i++) {
    const res = await fetch(url, options)
    if (res.status !== 429) return res
    const delay = Math.pow(2, i) * 1000
    await new Promise((r) => setTimeout(r, delay))
  }
  throw new Error('Notion API rate limit exceeded')
}

function richTextToPlain(richTextArr) {
  if (!Array.isArray(richTextArr)) return ''
  return richTextArr.map((t) => t?.plain_text || '').join('')
}

function normalizeNotionUuid(raw) {
  const s = String(raw || '').replace(/-/g, '').toLowerCase()
  const m = s.match(/[0-9a-f]{32}/)
  return m ? m[0] : ''
}

function sanitizeSafeUrl(raw) {
  const s = String(raw || '').trim()
  return /^https?:\/\//i.test(s) ? s : ''
}

function resolveNotionInternalLink(rawUrl, publishedPageMap, currentPageIdNorm) {
  const raw = String(rawUrl || '').trim()
  if (!raw) return null
  const isNotionHost =
    /^https?:\/\/((www|app)\.)?notion\.(so|site|com)\//i.test(raw) || raw.startsWith('/')
  if (!isNotionHost) return null

  const [pathPart, hashPart = ''] = raw.split('#')
  const cleanPath = pathPart.split('?')[0].replace(/-/g, '').toLowerCase()
  const hexMatches = cleanPath.match(/[0-9a-f]{32}/g)
  const targetPageNorm = hexMatches && hexMatches.length > 0 ? hexMatches[hexMatches.length - 1] : ''
  const targetBlockNorm = normalizeNotionUuid(hashPart)

  if (targetPageNorm && publishedPageMap?.has(targetPageNorm)) {
    const info = publishedPageMap.get(targetPageNorm)
    return {
      internalPageId: info.id,
      internalBlockId: targetBlockNorm || '',
      title: info.title || ''
    }
  }
  if (!targetPageNorm && targetBlockNorm && currentPageIdNorm && publishedPageMap?.has(currentPageIdNorm)) {
    const info = publishedPageMap.get(currentPageIdNorm)
    return {
      internalPageId: info.id,
      internalBlockId: targetBlockNorm,
      title: info.title || ''
    }
  }
  return null
}

function autoLinkifyPlainSpan(text, baseAttrs) {
  const parts = String(text || '').split(/(https?:\/\/[^\s<>()]+[^\s<>().,;!?'"」』】）])/g)
  const out = []
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i]
    if (!seg) continue
    if (i % 2 === 1 && /^https?:\/\//i.test(seg)) {
      out.push({ ...baseAttrs, text: seg, href: seg })
    } else {
      out.push({ ...baseAttrs, text: seg })
    }
  }
  return out
}

function parseRichText(richTextArr, publishedPageMap, currentPageIdNorm) {
  if (!Array.isArray(richTextArr)) return []
  const spans = []
  for (const t of richTextArr) {
    const text = t?.plain_text || ''
    if (!text) continue
    const ann = t?.annotations || {}
    const baseAttrs = {}
    if (ann.bold) baseAttrs.bold = true
    if (ann.italic) baseAttrs.italic = true
    if (ann.underline) baseAttrs.underline = true
    if (ann.strikethrough) baseAttrs.strikethrough = true
    if (ann.code) baseAttrs.code = true

    let rawHref = t?.href || t?.text?.link?.url || ''
    if (!rawHref && t?.type === 'mention') {
      if (t.mention?.type === 'page' && t.mention.page?.id) {
        const norm = normalizeNotionUuid(t.mention.page.id)
        if (norm && publishedPageMap?.has(norm)) {
          spans.push({ ...baseAttrs, text, internalPageId: publishedPageMap.get(norm).id })
          continue
        }
        rawHref = `https://www.notion.so/${norm}`
      } else if (t.mention?.type === 'link_preview' && t.mention.link_preview?.url) {
        rawHref = t.mention.link_preview.url
      } else if (t.mention?.type === 'link_mention' && t.mention.link_mention?.href) {
        rawHref = t.mention.link_mention.href
      }
    }

    if (rawHref) {
      const internal = resolveNotionInternalLink(rawHref, publishedPageMap, currentPageIdNorm)
      if (internal) {
        const span = { ...baseAttrs, text, internalPageId: internal.internalPageId }
        if (internal.internalBlockId) span.internalBlockId = internal.internalBlockId
        spans.push(span)
      } else {
        const safe = sanitizeSafeUrl(rawHref)
        spans.push(safe ? { ...baseAttrs, text, href: safe } : { ...baseAttrs, text })
      }
    } else if (!baseAttrs.code && /https?:\/\//i.test(text)) {
      spans.push(...autoLinkifyPlainSpan(text, baseAttrs))
    } else {
      spans.push({ ...baseAttrs, text })
    }
  }
  return spans
}

function getExtFromContentType(ct, url) {
  if (ct) {
    if (ct.includes('webp')) return 'webp'
    if (ct.includes('png')) return 'png'
    if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg'
    if (ct.includes('gif')) return 'gif'
    if (ct.includes('svg')) return 'svg'
  }
  try {
    const pathname = new URL(url).pathname
    const ext = path.extname(pathname).replace('.', '').toLowerCase()
    if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) return ext
  } catch {}
  return 'png'
}

async function downloadNotionImage(blockId, rawUrl) {
  // 檢查是否已有快取檔案（避免重複下載）
  const existing = fs.readdirSync(notionImgDir).find((f) => f.startsWith(`${blockId}.`))
  if (existing) {
    return `images/notion/${existing}`
  }
  const res = await fetch(rawUrl)
  if (!res.ok) throw new Error(`Image HTTP ${res.status}`)
  const ct = res.headers.get('content-type') || ''
  const ext = getExtFromContentType(ct, rawUrl)
  const fileName = `${blockId}.${ext}`
  const buf = Buffer.from(await res.arrayBuffer())
  fs.writeFileSync(path.join(notionImgDir, fileName), buf)
  return `images/notion/${fileName}`
}

async function fetchTableRows(tableBlockId, publishedPageMap, currentPageIdNorm) {
  const rows = []
  let cursor = undefined
  const headers = {
    Authorization: `Bearer ${NOTION_TOKEN}`,
    'Notion-Version': '2022-06-28'
  }
  do {
    const qs = cursor ? `?page_size=100&start_cursor=${encodeURIComponent(cursor)}` : '?page_size=100'
    const res = await fetchWithBackoff(`https://api.notion.com/v1/blocks/${tableBlockId}/children${qs}`, { headers })
    if (!res.ok) break
    const data = await res.json()
    for (const r of data.results || []) {
      if (r.type !== 'table_row') continue
      const cells = (r.table_row?.cells || []).map((cellRt) =>
        parseRichText(cellRt, publishedPageMap, currentPageIdNorm)
      )
      rows.push(cells)
    }
    cursor = data.has_more ? data.next_cursor : undefined
  } while (cursor)
  return rows
}

async function fetchPageBlocks(pageId, publishedPageMap, currentPageIdNorm = normalizeNotionUuid(pageId), depth = 0) {
  const blocks = []
  let cursor = undefined
  const headers = {
    Authorization: `Bearer ${NOTION_TOKEN}`,
    'Notion-Version': '2022-06-28'
  }

  do {
    const qs = cursor ? `?page_size=100&start_cursor=${encodeURIComponent(cursor)}` : '?page_size=100'
    const res = await fetchWithBackoff(`https://api.notion.com/v1/blocks/${pageId}/children${qs}`, { headers })
    if (!res.ok) break
    const data = await res.json()
    for (const b of data.results || []) {
      const t = b.type
      const anchorId = `block-${normalizeNotionUuid(b.id)}`
      if (t === 'paragraph') {
        const text = richTextToPlain(b.paragraph?.rich_text)
        const rich = parseRichText(b.paragraph?.rich_text, publishedPageMap, currentPageIdNorm)
        const children = b.has_children && depth < 4
          ? await fetchPageBlocks(b.id, publishedPageMap, currentPageIdNorm, depth + 1)
          : []
        if (text || children.length > 0) {
          blocks.push({ id: b.id, anchorId, type: 'paragraph', text, rich, children })
        }
      } else if (t === 'heading_1' || t === 'heading_2' || t === 'heading_3') {
        const text = richTextToPlain(b[t]?.rich_text)
        const rich = parseRichText(b[t]?.rich_text, publishedPageMap, currentPageIdNorm)
        if (text) blocks.push({ id: b.id, anchorId, type: t, text, rich })
      } else if (t === 'bulleted_list_item' || t === 'numbered_list_item') {
        const text = richTextToPlain(b[t]?.rich_text)
        const rich = parseRichText(b[t]?.rich_text, publishedPageMap, currentPageIdNorm)
        const children = b.has_children && depth < 4
          ? await fetchPageBlocks(b.id, publishedPageMap, currentPageIdNorm, depth + 1)
          : []
        if (text || children.length > 0) {
          blocks.push({ id: b.id, anchorId, type: t, text, rich, children })
        }
      } else if (t === 'to_do') {
        const text = richTextToPlain(b.to_do?.rich_text)
        const rich = parseRichText(b.to_do?.rich_text, publishedPageMap, currentPageIdNorm)
        const children = b.has_children && depth < 4
          ? await fetchPageBlocks(b.id, publishedPageMap, currentPageIdNorm, depth + 1)
          : []
        if (text || children.length > 0) {
          blocks.push({ id: b.id, anchorId, type: 'to_do', checked: Boolean(b.to_do?.checked), text, rich, children })
        }
      } else if (t === 'toggle') {
        const text = richTextToPlain(b.toggle?.rich_text)
        const rich = parseRichText(b.toggle?.rich_text, publishedPageMap, currentPageIdNorm)
        const children = b.has_children && depth < 4
          ? await fetchPageBlocks(b.id, publishedPageMap, currentPageIdNorm, depth + 1)
          : []
        if (text || children.length > 0) {
          blocks.push({ id: b.id, anchorId, type: 'toggle', text, rich, children })
        }
      } else if (t === 'callout') {
        const text = richTextToPlain(b.callout?.rich_text)
        const rich = parseRichText(b.callout?.rich_text, publishedPageMap, currentPageIdNorm)
        const icon = b.callout?.icon?.emoji || ''
        const children = b.has_children && depth < 4
          ? await fetchPageBlocks(b.id, publishedPageMap, currentPageIdNorm, depth + 1)
          : []
        if (text || children.length > 0) {
          blocks.push({ id: b.id, anchorId, type: 'callout', icon, text, rich, children })
        }
      } else if (t === 'quote') {
        const text = richTextToPlain(b.quote?.rich_text)
        const rich = parseRichText(b.quote?.rich_text, publishedPageMap, currentPageIdNorm)
        const children = b.has_children && depth < 4
          ? await fetchPageBlocks(b.id, publishedPageMap, currentPageIdNorm, depth + 1)
          : []
        if (text || children.length > 0) {
          blocks.push({ id: b.id, anchorId, type: 'quote', text, rich, children })
        }
      } else if (t === 'code') {
        const text = richTextToPlain(b.code?.rich_text)
        if (text) blocks.push({ id: b.id, anchorId, type: 'code', language: b.code?.language || '', text })
      } else if (t === 'divider') {
        blocks.push({ id: b.id, anchorId, type: 'divider' })
      } else if (t === 'table') {
        const rows = await fetchTableRows(b.id, publishedPageMap, currentPageIdNorm)
        if (rows.length > 0) {
          blocks.push({
            id: b.id,
            anchorId,
            type: 'table',
            hasColumnHeader: Boolean(b.table?.has_column_header),
            hasRowHeader: Boolean(b.table?.has_row_header),
            rows
          })
        }
      } else if (t === 'bookmark' || t === 'embed' || t === 'link_preview') {
        const rawUrl = String(b[t]?.url || '').trim()
        const caption = richTextToPlain(b[t]?.caption)
        const internal = resolveNotionInternalLink(rawUrl, publishedPageMap, currentPageIdNorm)
        if (internal) {
          blocks.push({
            id: b.id,
            anchorId,
            type: 'bookmark',
            caption: caption || internal.title || '站內公告連結',
            internalPageId: internal.internalPageId,
            internalBlockId: internal.internalBlockId || ''
          })
        } else {
          const url = sanitizeSafeUrl(rawUrl)
          if (url) blocks.push({ id: b.id, anchorId, type: 'bookmark', url, caption })
        }
      } else if (t === 'link_to_page') {
        const targetId = b.link_to_page?.page_id || ''
        const norm = normalizeNotionUuid(targetId)
        if (norm && publishedPageMap?.has(norm)) {
          const info = publishedPageMap.get(norm)
          blocks.push({
            id: b.id,
            anchorId,
            type: 'link_to_page',
            title: info.title || '查看相關公告',
            internalPageId: info.id
          })
        } else if (norm) {
          blocks.push({
            id: b.id,
            anchorId,
            type: 'link_to_page',
            title: '開啟 Notion 連結頁面',
            url: `https://www.notion.so/${norm}`
          })
        }
      } else if (t === 'column_list' || t === 'column' || t === 'synced_block') {
        if (depth < 4) {
          const targetChildId = b.synced_block?.synced_from?.block_id || (b.has_children ? b.id : '')
          if (targetChildId) {
            const nested = await fetchPageBlocks(targetChildId, publishedPageMap, currentPageIdNorm, depth + 1)
            blocks.push(...nested)
          }
        }
      } else if (t === 'image') {
        const imgObj = b.image
        const caption = richTextToPlain(imgObj?.caption)
        if (imgObj?.type === 'file' && imgObj.file?.url) {
          try {
            const localSrc = await downloadNotionImage(b.id, imgObj.file.url)
            blocks.push({ id: b.id, anchorId, type: 'image', src: localSrc, caption })
          } catch (err) {
            console.warn(`[sync] Image download failed (${b.id}): ${err.message}`)
          }
        } else if (imgObj?.type === 'external' && imgObj.external?.url) {
          const safeUrl = sanitizeSafeUrl(imgObj.external.url)
          if (safeUrl) blocks.push({ id: b.id, anchorId, type: 'image', src: safeUrl, caption, external: true })
        }
      }
    }
    cursor = data.has_more ? data.next_cursor : undefined
  } while (cursor)

  return blocks
}

async function readNotionErrText(res) {
  try {
    const j = await res.json()
    return `${res.status} (${j.code || 'error'}: ${j.message || 'unknown'})`
  } catch {
    return String(res.status)
  }
}

async function queryNotionPublishedPages() {
  const queryBody = JSON.stringify({
    filter: { property: '狀態', select: { equals: '已發布' } }
  })
  const errs = []

  // 1. 優先嘗試經典 Database Query (Notion-Version: 2022-06-28)
  const res = await fetchWithBackoff(`https://api.notion.com/v1/databases/${NOTION_DATABASE_ID}/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${NOTION_TOKEN}`,
      'Notion-Version': '2022-06-28',
      'Content-Type': 'application/json'
    },
    body: queryBody
  })
  if (res.ok) {
    return await res.json()
  }
  errs.push(`db-query-2022: ${await readNotionErrText(res)}`)

  // 2. 若遇到新版多資料來源資料庫，改以 2025-09-03 取得 data_source_id 後查詢
  const dbRes = await fetchWithBackoff(`https://api.notion.com/v1/databases/${NOTION_DATABASE_ID}`, {
    headers: {
      Authorization: `Bearer ${NOTION_TOKEN}`,
      'Notion-Version': '2025-09-03'
    }
  })
  if (dbRes.ok) {
    const dbInfo = await dbRes.json()
    const dsId = dbInfo.data_sources?.[0]?.id
    if (dsId) {
      const dsRes = await fetchWithBackoff(`https://api.notion.com/v1/data_sources/${dsId}/query`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${NOTION_TOKEN}`,
          'Notion-Version': '2025-09-03',
          'Content-Type': 'application/json'
        },
        body: queryBody
      })
      if (dsRes.ok) return await dsRes.json()
      errs.push(`ds-query-resolved: ${await readNotionErrText(dsRes)}`)
    }
  } else {
    errs.push(`db-get-2025: ${await readNotionErrText(dbRes)}`)
  }

  // 3. 相容直接將 data_source_id 填入 NOTION_DATABASE_ID 的情況
  const directDsRes = await fetchWithBackoff(`https://api.notion.com/v1/data_sources/${NOTION_DATABASE_ID}/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${NOTION_TOKEN}`,
      'Notion-Version': '2025-09-03',
      'Content-Type': 'application/json'
    },
    body: queryBody
  })
  if (directDsRes.ok) {
    return await directDsRes.json()
  }
  errs.push(`ds-query-direct: ${await readNotionErrText(directDsRes)}`)

  throw new Error(`Notion API 查詢失敗 -> ${errs.join(' | ')}`)
}

async function syncNotionAnnouncements() {
  const target = path.join(dataDir, 'announcements.json')
  if (!NOTION_TOKEN || !NOTION_DATABASE_ID) {
    console.log('[sync] NOTION_TOKEN or NOTION_DATABASE_ID not set; writing empty announcements list.')
    const emptyState = {
      generatedAt: new Date().toISOString(),
      source: 'default_fallback',
      syncStatus: 'not_configured',
      syncError: '尚未設定 GitHub Actions Secrets（NOTION_TOKEN 或 NOTION_DATABASE_ID）',
      items: []
    }
    fs.writeFileSync(target, JSON.stringify(emptyState, null, 2), 'utf-8')
    return
  }

  try {
    const data = await queryNotionPublishedPages()
    const publishedPageMap = new Map()
    for (const page of data.results || []) {
      const props = page.properties || {}
      const titleProp = Object.values(props).find((p) => p.type === 'title')
      const title = richTextToPlain(titleProp?.title) || '未命名公告'
      const norm = normalizeNotionUuid(page.id)
      if (norm) publishedPageMap.set(norm, { id: page.id, title })
    }

    const items = []
    for (const page of data.results || []) {
      const props = page.properties || {}
      const titleProp = Object.values(props).find((p) => p.type === 'title')
      const title = richTextToPlain(titleProp?.title) || '未命名公告'
      const category = props['分類']?.select?.name || '一般公告'
      const pinned = Boolean(props['置頂']?.checkbox)
      const rawExternalUrl = String(props['外部連結']?.url || '').trim()
      const externalUrl = /^https?:\/\//i.test(rawExternalUrl) ? rawExternalUrl : ''
      const date = props['發布日期']?.date?.start || page.created_time.slice(0, 10)
      const createdTime = page.created_time || ''
      const explicitSummary = richTextToPlain(props['摘要']?.rich_text).trim()

      const blocks = await fetchPageBlocks(page.id, publishedPageMap, normalizeNotionUuid(page.id), 0)
      const plainContent = blocks
        .filter((b) => b.text)
        .map((b) => b.text)
        .join('\n')

      const summary = explicitSummary || (plainContent ? plainContent.slice(0, 90) + (plainContent.length > 90 ? '...' : '') : '')
      items.push({
        id: page.id,
        title,
        category,
        pinned,
        date,
        createdTime,
        summary,
        content: plainContent || explicitSummary,
        blocks,
        externalUrl
      })
    }

    items.sort((a, b) => {
      if (Number(b.pinned) !== Number(a.pinned)) return Number(b.pinned) - Number(a.pinned)
      const dateCmp = String(b.date).localeCompare(String(a.date))
      if (dateCmp !== 0) return dateCmp
      return String(b.createdTime || '').localeCompare(String(a.createdTime || ''))
    })

    fs.writeFileSync(
      target,
      JSON.stringify(
        { generatedAt: new Date().toISOString(), source: 'notion', syncStatus: 'ok', syncError: '', items },
        null,
        2
      ),
      'utf-8'
    )
    console.log(`[sync] Synced ${items.length} Notion announcements -> ${target}`)
  } catch (err) {
    console.error(`[sync] Notion sync failed: ${err.message}`)
    let existingItems = []
    try {
      if (fs.existsSync(target)) {
        const prev = JSON.parse(fs.readFileSync(target, 'utf-8'))
        if (Array.isArray(prev.items)) existingItems = prev.items
      }
    } catch {}
    fs.writeFileSync(
      target,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          source: 'notion_error',
          syncStatus: 'error',
          syncError: err.message,
          items: existingItems
        },
        null,
        2
      ),
      'utf-8'
    )
  }
}

await syncGasPublicData()
await syncNotionAnnouncements()
