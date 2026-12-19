import { defineApp } from '@norejs/esmapp-build'

export default defineApp({
  appId: 'APP_ID',
  serverEntry: './src/entry.server.jsx',
  clientEntry: './src/entry.client.jsx',
})
