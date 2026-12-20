import { defineESMApp } from '@norejs/esmapp-build'

export default defineESMApp({
  appId: 'APP_ID',
  serverEntry: './src/entry.server.jsx',
  clientEntry: './src/entry.client.jsx',
})
