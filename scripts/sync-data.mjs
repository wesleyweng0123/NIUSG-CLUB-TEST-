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

async function fetchPageBlocks(pageId) {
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
      if (t === 'paragraph') {
        const text = richTextToPlain(b.paragraph?.rich_text)
        if (text) blocks.push({ id: b.id, type: 'paragraph', text })
      } else if (t === 'heading_1' || t === 'heading_2' || t === 'heading_3') {
        const text = richTextToPlain(b[t]?.rich_text)
        if (text) blocks.push({ id: b.id, type: t, text })
      } else if (t === 'bulleted_list_item' || t === 'numbered_list_item') {
        const text = richTextToPlain(b[t]?.rich_text)
        if (text) blocks.push({ id: b.id, type: t, text })
      } else if (t === 'callout') {
        const text = richTextToPlain(b.callout?.rich_text)
        const icon = b.callout?.icon?.emoji || '💡'
        if (text) blocks.push({ id: b.id, type: 'callout', icon, text })
      } else if (t === 'quote') {
        const text = richTextToPlain(b.quote?.rich_text)
        if (text) blocks.push({ id: b.id, type: 'quote', text })
      } else if (t === 'divider') {
        blocks.push({ id: b.id, type: 'divider' })
      } else if (t === 'image') {
        const imgObj = b.image
        const caption = richTextToPlain(imgObj?.caption)
        if (imgObj?.type === 'file' && imgObj.file?.url) {
          try {
            const localSrc = await downloadNotionImage(b.id, imgObj.file.url)
            blocks.push({ id: b.id, type: 'image', src: localSrc, caption })
          } catch (err) {
            console.warn(`[sync] Image download failed (${b.id}): ${err.message}`)
          }
        } else if (imgObj?.type === 'external' && imgObj.external?.url) {
          blocks.push({ id: b.id, type: 'image', src: imgObj.external.url, caption, external: true })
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
    console.log('[sync] NOTION_TOKEN or NOTION_DATABASE_ID not set; writing default announcements.')
    const sample = {
      generatedAt: new Date().toISOString(),
      source: 'default_fallback',
      syncStatus: 'not_configured',
      syncError: '尚未設定 GitHub Actions Secrets（NOTION_TOKEN 或 NOTION_DATABASE_ID）',
      items: [
        {
          id: 'welcome-1',
          title: '歡迎使用國立宜蘭大學學生會社務部系統（請設定 Notion Secrets 同步真實公告）',
          category: '系統公告',
          pinned: true,
          order: 20,
          date: new Date().toISOString().slice(0, 10),
          summary: '尚未設定 GitHub Actions Secrets（NOTION_TOKEN / NOTION_DATABASE_ID），目前顯示預設範例公告。',
          content: '尚未偵測到 Notion 同步金鑰，請管理員前往 GitHub Repo Settings -> Secrets and variables -> Actions 填入 NOTION_TOKEN 與 NOTION_DATABASE_ID，即可由 Notion「社務部系統公告資料庫」自由管理並同步公告。',
          blocks: []
        },
        {
          id: 'reimburse-guide',
          title: '社團補助經費核銷流程說明（紙本作業）',
          category: '核銷說明',
          pinned: true,
          order: 10,
          date: new Date().toISOString().slice(0, 10),
          summary: '補助經費核銷作業統一採紙本送件，請於活動結束後兩週內檢附發票／收據與成果報告送交社務部。',
          content: '【補助經費核銷流程】\n1. 線上填寫補助申請後，下載系統自動產製的 PDF 申請單列印並完成社團負責人簽章。\n2. 活動結束後，請整理合格憑證（統一發票需打學校統編，收據需有免用統一發票章與負責人私章）及活動成果照片。\n3. 將紙本核銷文件送交學生會社務部審核，您可隨時登入本系統查詢「核銷狀態」與「結案顯示」。',
          blocks: []
        }
      ]
    }
    fs.writeFileSync(target, JSON.stringify(sample, null, 2), 'utf-8')
    return
  }

  try {
    const data = await queryNotionPublishedPages()
    const items = []
    for (const page of data.results || []) {
      const props = page.properties || {}
      const titleProp = Object.values(props).find((p) => p.type === 'title')
      const title = richTextToPlain(titleProp?.title) || '未命名公告'
      const category = props['分類']?.select?.name || '一般公告'
      const pinned = Boolean(props['置頂']?.checkbox)
      const order = typeof props['排序權重']?.number === 'number' ? props['排序權重'].number : 0
      const externalUrl = props['外部連結']?.url || ''
      const date = props['發布日期']?.date?.start || page.created_time.slice(0, 10)
      const explicitSummary = richTextToPlain(props['摘要']?.rich_text).trim()

      const blocks = await fetchPageBlocks(page.id)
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
        order,
        date,
        summary,
        content: plainContent || explicitSummary,
        blocks,
        externalUrl
      })
    }

    items.sort((a, b) => {
      if (Number(b.pinned) !== Number(a.pinned)) return Number(b.pinned) - Number(a.pinned)
      if ((b.order || 0) !== (a.order || 0)) return (b.order || 0) - (a.order || 0)
      return String(b.date).localeCompare(String(a.date))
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
