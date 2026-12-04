import fs from 'node:fs'
import path from 'node:path'

const GAS_API_URL =
  process.env.NUXT_PUBLIC_GAS_API_URL ||
  'https://script.google.com/macros/s/AKfycbxZmDo7-E7Ed4Cwcd9jlRZjRWy3bY_2CtfM2s7IRJkH6MFTwXXAU7gKkjlu9HGcUSXH7A/exec'

const NOTION_TOKEN = process.env.NOTION_TOKEN || ''
const NOTION_DATABASE_ID = process.env.NOTION_DATABASE_ID || ''

const dataDir = path.resolve('public/data')
fs.mkdirSync(dataDir, { recursive: true })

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
        JSON.stringify({ ok: true, generatedAt: new Date().toISOString(), bulletinFolderId: '', whitelist: [], clubs: [], events: [] }, null, 2),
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

async function syncNotionAnnouncements() {
  const target = path.join(dataDir, 'announcements.json')
  if (!NOTION_TOKEN || !NOTION_DATABASE_ID) {
    console.log('[sync] NOTION_TOKEN or NOTION_DATABASE_ID not set; writing default announcements.')
    if (!fs.existsSync(target)) {
      const sample = {
        generatedAt: new Date().toISOString(),
        items: [
          {
            id: 'welcome-1',
            title: '歡迎使用國立宜蘭大學學生會社務部系統',
            category: '系統公告',
            pinned: true,
            date: new Date().toISOString().slice(0, 10),
            summary: '本系統整合社團經費補助、器材借用、社團簡介活動管理與諮詢預約。請各社團先至「帳號申請」登記社團專用 Google 帳號。',
            content: '歡迎來到全新上線的宜大學生會社務部系統！\n\n1. 一般訪客可免登入瀏覽公告、公開公布欄、全校社團活動與創社諮詢預約。\n2. 各社團請先提交「社務部系統帳號申請」，待幹部比對校內社團管理系統核准後，即可登入使用補助經費申請、器材借用與社團活動發布功能。'
          },
          {
            id: 'reimburse-guide',
            title: '社團補助經費核銷流程說明（紙本作業）',
            category: '核銷說明',
            pinned: true,
            date: new Date().toISOString().slice(0, 10),
            summary: '補助經費核銷作業統一採紙本送件，請於活動結束後兩週內檢附發票／收據與成果報告送交社務部。',
            content: '【補助經費核銷流程】\n1. 線上填寫補助申請後，下載系統自動產製的 PDF 申請單列印並完成社團負責人簽章。\n2. 活動結束後，請整理合格憑證（統一發票需打學校統編，收據需有免用統一發票章與負責人私章）及活動成果照片。\n3. 將紙本核銷文件送交學生會社務部審核，您可隨時登入本系統查詢「核銷狀態」與「結案顯示」。'
          }
        ]
      }
      fs.writeFileSync(target, JSON.stringify(sample, null, 2), 'utf-8')
    }
    return
  }

  try {
    const res = await fetchWithBackoff(`https://api.notion.com/v1/databases/${NOTION_DATABASE_ID}/query`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${NOTION_TOKEN}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        filter: { property: '狀態', select: { equals: '已發布' } }
      })
    })
    if (!res.ok) throw new Error(`Notion HTTP ${res.status}`)
    const data = await res.json()
    const items = (data.results || []).map((page) => {
      const props = page.properties || {}
      const titleProp = Object.values(props).find((p) => p.type === 'title')
      const title = titleProp?.title?.map((t) => t.plain_text).join('') || '未命名公告'
      const category = props['分類']?.select?.name || '一般公告'
      const pinned = Boolean(props['置頂']?.checkbox)
      const date = props['發布日期']?.date?.start || page.created_time.slice(0, 10)
      const summary = props['摘要']?.rich_text?.map((t) => t.plain_text).join('') || ''
      return { id: page.id, title, category, pinned, date, summary, content: summary, url: page.url }
    })
    fs.writeFileSync(target, JSON.stringify({ generatedAt: new Date().toISOString(), items }, null, 2), 'utf-8')
    console.log(`[sync] Synced ${items.length} Notion announcements -> ${target}`)
  } catch (err) {
    console.warn(`[sync] Notion sync failed: ${err.message}`)
  }
}

await syncGasPublicData()
await syncNotionAnnouncements()
