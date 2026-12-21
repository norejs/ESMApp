#!/usr/bin/env node
import { startApp } from '@norejs/esmapp/node'
import { buildApp, checkApp, initApp, loadApp } from './index.js'

const [command, ...args] = process.argv.slice(2)
const usage = 'esmapp init <directory> [--template starter|catalog] [--app-id <id>] [--render-mode hydrate|replace] [--package-manager npm|pnpm|yarn] [--force] | build | check | dev [--port <port>] [--base <url>] | start [--port <port>] [--base <url>]'

function initOptions(args) {
  if (!args.length || args[0].startsWith('--')) throw new Error(usage)
  const options = { directory: args[0], template: 'starter', renderMode: 'hydrate', force: false }
  for (let index = 1; index < args.length; index++) {
    const option = args[index]
    if (option === '--force') {
      options.force = true
      continue
    }
    const value = args[++index]
    if (!value) throw new Error(usage)
    if (option === '--template') options.template = value
    else if (option === '--app-id') options.appId = value
    else if (option === '--render-mode' && ['hydrate', 'replace'].includes(value)) options.renderMode = value
    else if (option === '--package-manager' && ['npm', 'pnpm', 'yarn'].includes(value)) continue
    else throw new Error(usage)
  }
  return options
}

try {
  if (!command || command === '--help' || command === '-h') console.log(usage)
  else if (command === 'init') {
    const options = initOptions(args)
    console.log(await initApp(options.directory, options))
  }
  else if (command === 'build' && args.length === 0) console.log(await buildApp())
  else if (command === 'check' && args.length === 0) console.log(await checkApp())
  else if (command === 'dev' || command === 'start') {
    if (command === 'dev') await buildApp()
    const { createHandler } = await loadApp()
    await startApp(createHandler, args)
  } else throw new Error(usage)
} catch (error) {
  console.error(error)
  process.exitCode = 1
}
