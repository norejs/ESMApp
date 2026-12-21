import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright'
import { listen } from '@norejs/esmapp/node'
import { checkOrders, orderHandler } from './order-navigation.mjs'
import { exec, packedCatalog, repo } from './fixture.mjs'

const fixture = await packedCatalog()
let appServer
let next
try {
  const key = 'local-next-fixture'
  process.env.ESMAPP_DEMO_KEY = key
  const built = await import(pathToFileURL(resolve(fixture.dir, 'dist/app/server/index.mjs')).href)
  const calls = []
  let handler
  appServer = await listen({ fetch(request) {
    calls.push({ method: request.method, url: new URL(request.url) })
    return handler.fetch(request)
  } }, { port: 0 })
  const appBase = `http://127.0.0.1:${appServer.address().port}/services/catalog/`
  handler = built.createHandler({ base: appBase })

  const reserve = await listen({ fetch: () => new Response(null) }, { port: 0 })
  const port = reserve.address().port
  await new Promise(resolve => reserve.close(resolve))
  const origin = `http://127.0.0.1:${port}`
  const cwd = resolve(repo, 'examples/next-host')
  const nextCLI = resolve(repo, 'node_modules/next/dist/bin/next')
  const env = { ...process.env, ESMAPP_CATALOG_BASE: appBase, ESMAPP_HOST_ORIGIN: origin, NEXT_TELEMETRY_DISABLED: '1' }
  await exec(process.execPath, [nextCLI, 'build'], { env, cwd, timeout: 120_000 }).catch(error => {
    process.stderr.write(error.stdout + '\n' + error.stderr)
    throw error
  })
  next = spawn(process.execPath, [nextCLI, 'start', '--hostname', '127.0.0.1', '--port', String(port)], { env, cwd })
  let output = ''
  next.stdout.on('data', chunk => { output += chunk })
  next.stderr.on('data', chunk => { output += chunk })
  for (let attempt = 0; ; attempt++) {
    if (await fetch(origin).then(response => response.ok, () => false)) break
    if (attempt >= 100 || next.exitCode !== null) throw new Error('Next.js failed to start\n' + output)
    await new Promise(resolve => setTimeout(resolve, 100))
  }

  const catalog = handler
  const data = await orderHandler(fixture, 'hydrate', appBase)
  const declarative = await orderHandler(fixture, 'replace', appBase)
  for (const engine of [chromium, webkit]) {
    handler = catalog
    const browser = await engine.launch()
    try {
      const direct = origin + '/catalog/products/1?tag=a&sort=price&tag=b#inventory'
      const raw = await browser.newContext({ javaScriptEnabled: false })
      await raw.addCookies([{ name: 'esmapp_demo', value: 'editor', url: origin }])
      const cold = await raw.newPage()
      await cold.goto(direct)
      await cold.getByRole('heading', { name: 'Everyday travel bag' }).waitFor()
      await raw.close()

      const context = await browser.newContext()
      await context.addCookies([{ name: 'esmapp_demo', value: 'editor', url: origin }])
      await context.addInitScript(() => {
        const observer = new MutationObserver(() => {
          const main = document.querySelector('[data-esmapp-instance] main')
          if (main && !window.firstWorkspace) window.firstWorkspace = main
        })
        observer.observe(document, { childList: true, subtree: true })
      })
      const page = await context.newPage()
      const errors = []
      const rsc = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('console', message => {
        if (message.type() === 'error') errors.push(message.text())
      })
      page.on('request', request => {
        if (request.headers().rsc === '1' || request.url().includes('_rsc=')) rsc.push(request.url())
      })
      const offset = calls.length
      await page.goto(direct)
      await page.locator('[data-esmapp-ready=true]').waitFor({ timeout: 15_000 }).catch(error => {
        throw new Error('Next workspace activation: ' + JSON.stringify(errors) + '\n' + output, { cause: error })
      })
      await page.getByTestId('host-context').getByText('Theme: light').waitFor()
      await page.getByRole('button', { name: 'Toggle theme' }).click()
      await page.getByTestId('host-context').getByText('Theme: dark').waitFor()
      assert.equal(await page.evaluate(() => document.querySelector('[data-esmapp-instance] main') === window.firstWorkspace), true)
      await page.getByRole('button', { name: 'Inventory details' }).click()
      await page.locator('[data-esmapp-overlay-instance="catalog"] dialog').waitFor()
      await page.keyboard.press('Escape')
      assert.equal(await page.evaluate(() => document.querySelector('[data-esmapp-instance] main') === window.firstWorkspace), true)
      assert.equal(calls.slice(offset).filter(call => call.url.pathname.includes('/api/')).length, 0)
      await page.getByRole('link', { name: 'Catalog', exact: true }).click()
      await page.getByRole('heading', { name: 'Product catalog' }).waitFor()
      assert.ok(page.url().endsWith('/catalog/products'))
      assert.ok(calls.slice(offset).filter(call => call.url.pathname.includes('/api/')).length <= 1)
      const rscAfterMenu = rsc.length
      const fragment = calls.slice(offset).find(call => call.url.pathname.endsWith('/fragment'))
      assert.equal(fragment.url.searchParams.get('search'), '?tag=a&sort=price&tag=b')
      const start = calls.length
      await page.getByRole('link', { name: 'Field notebook' }).click()
      await page.getByRole('heading', { name: 'Field notebook' }).waitFor()
      assert.ok(page.url().endsWith('/catalog/products/2?tag=stock&tag=active#inventory'))
      await page.goBack()
      await page.getByRole('heading', { name: 'Product catalog' }).waitFor()
      await page.goForward()
      await page.getByRole('heading', { name: 'Field notebook' }).waitFor()
      assert.equal(calls.slice(start).filter(call => call.url.pathname.endsWith('/fragment')).length, 0)
      const navigationApiCalls = calls.slice(start).filter(call => call.url.pathname.includes('/api/')).map(call => call.url.pathname.split('/api/')[1])
      assert.ok(navigationApiCalls.length === 3 || navigationApiCalls.length === 4)
      assert.deepEqual(navigationApiCalls.slice(-3), ['products/2', 'products', 'products/2'])
      assert.deepEqual(rsc.slice(rscAfterMenu), [])
      await page.getByLabel('Stock quantity').fill('127')
      await page.getByRole('button', { name: 'Save stock' }).click()
      await page.getByRole('status').getByText('Stock saved.').waitFor()
      // The menu may return the same plan as the original SSR list.
      await page.getByRole('link', { name: 'Catalog', exact: true }).click()
      await page.getByRole('heading', { name: 'Product catalog' }).waitFor({ timeout: 6000 })
      await page.getByRole('link', { name: 'Field notebook' }).click()
      await page.getByRole('heading', { name: 'Field notebook' }).waitFor()
      await page.reload()
      await page.locator('[data-esmapp-ready=true]').waitFor()
      assert.equal(await page.getByLabel('Stock quantity').inputValue(), '127')
      await page.getByRole('link', { name: 'Overview' }).click()
      await page.getByRole('heading', { name: 'Overview' }).waitFor()
      assert.equal(await page.locator('[data-esmapp-instance]').count(), 0)
      assert.equal(await page.locator('[data-esmapp-overlay-instance]').count(), 0)
      assert.equal(await page.locator('link[data-esmapp-style]').count(), 0)
      await page.getByRole('link', { name: 'Catalog', exact: true }).click()
      await page.locator('[data-esmapp-ready=true]').waitFor()
      assert.deepEqual(errors, [])
      console.log(`${engine.name()} · Next.js production host passed SSR, retained hydration, single loader, history and save`)
      await context.close()
      handler = declarative
      await checkOrders(browser, origin, calls, 'replace')
      handler = data
      await checkOrders(browser, origin, calls, 'hydrate')
    } finally {
      await browser.close()
    }
  }
} finally {
  if (next && next.exitCode === null && !next.signalCode) {
    const exited = once(next, 'exit')
    next.kill()
    await exited
  }
  if (appServer) await new Promise(resolve => appServer.close(resolve))
  await fixture.cleanup()
}
