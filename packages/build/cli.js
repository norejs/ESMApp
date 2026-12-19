#!/usr/bin/env node
import { startApp } from '@norejs/esmapp/node'
import { buildApp, checkApp, initApp, loadApp } from './index.js'

const [command, ...args] = process.argv.slice(2)
const usage = 'esmapp init <directory> | build | check | dev [--port <port>] [--base <url>] | start [--port <port>] [--base <url>]'

try {
  if (!command || command === '--help' || command === '-h') console.log(usage)
  else if (command === 'init' && args.length === 1) console.log(await initApp(args[0]))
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
