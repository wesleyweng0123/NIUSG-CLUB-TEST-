<template>
  <div>
    <div class="page-header">
      <h1>公開文件公布欄</h1>
      <p>法規彙編、會議紀錄與表單範本均存放於社務部公開 Google Drive 資料夾，上傳即同步生效。</p>
    </div>

    <div class="card">
      <div v-if="folderId">
        <iframe
          :src="`https://drive.google.com/embeddedfolderview?id=${folderId}#list`"
          style="width: 100%; height: clamp(420px, 70vh, 640px); border: 0;"
        ></iframe>
      </div>
      <div v-else class="alert alert-info">
        正在載入公布欄資料夾，若長時間未顯示，請確認已完成 Apps Script <code>setupSystem()</code> 初始化並重建網站。
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const { fetchSiteData } = useStaticData()
const { callGas } = useGasApi()
const folderId = ref('')

onMounted(async () => {
  const site = await fetchSiteData()
  if (site.bulletinFolderId) {
    folderId.value = site.bulletinFolderId
    return
  }
  try {
    const res = await callGas<{ ok: boolean; bulletinFolderId: string }>('getPublicConfig')
    folderId.value = res.bulletinFolderId || ''
  } catch {}
})
</script>
