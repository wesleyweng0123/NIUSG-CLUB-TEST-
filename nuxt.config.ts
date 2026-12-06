export default defineNuxtConfig({
  compatibilityDate: '2025-03-01',
  devtools: { enabled: false },
  ssr: false,
  app: {
    baseURL: process.env.NUXT_APP_BASE_URL || '/NIUSG-CLUB-TEST-/',
    head: {
      title: '國立宜蘭大學學生會社務部系統',
      htmlAttrs: { lang: 'zh-TW' },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: '國立宜蘭大學學生會社務部官方入口：公告、公布欄、社團活動、經費補助、器材借用與諮詢預約。' },
        {
          'http-equiv': 'Content-Security-Policy',
          content: "default-src 'self'; script-src 'self' 'unsafe-inline' https://accounts.google.com; style-src 'self' 'unsafe-inline' https://accounts.google.com https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; connect-src 'self' https://script.google.com https://script.googleusercontent.com https://accounts.google.com; frame-src https://accounts.google.com https://drive.google.com; object-src 'none'; base-uri 'self'"
        }
      ],
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;600;700&family=Noto+Serif+TC:wght@600;700&display=swap' },
        { rel: 'preconnect', href: 'https://script.google.com' },
        { rel: 'preconnect', href: 'https://script.googleusercontent.com' }
      ],
      script: [
        { src: 'https://accounts.google.com/gsi/client', async: true, defer: true }
      ]
    }
  },
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    public: {
      oauthClientId: process.env.NUXT_PUBLIC_OAUTH_CLIENT_ID || '441315557170-9o45a0u61tv4og9oim5vb87ksvlplkog.apps.googleusercontent.com',
      gasApiUrl: process.env.NUXT_PUBLIC_GAS_API_URL || 'https://script.google.com/macros/s/AKfycbxZmDo7-E7Ed4Cwcd9jlRZjRWy3bY_2CtfM2s7IRJkH6MFTwXXAU7gKkjlu9HGcUSXH7A/exec'
    }
  }
})
