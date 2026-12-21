import { defineESMApp } from '@norejs/esmapp-build'

export default defineESMApp({
  appId: 'APP_ID',
  renderMode: 'hydrate',
  serverEntry: './src/entry.server.jsx',
  clientEntry: './src/entry.client.jsx',
})
